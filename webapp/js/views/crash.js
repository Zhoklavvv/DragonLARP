/* Crash: общий раунд, живой график, ставки комнаты. */

import { api, fmt, haptic, onMe, openCrashSocket, store } from "../api.js?v=20261217h";
import { BetControl } from "../components.js?v=20261217h";
import { play } from "../sound.js?v=20261217h";
import { avatarHtml, escapeHtml, icon, showGameResult, toast, winKicker } from "../ui.js?v=20261217h";

export async function render(root) {
  let snap = await api.get("/crash/state");
  let offset = snap.server_time - Date.now() / 1000;
  let disposed = false;
  let ws = null;
  let reconnectTimer = null;
  let raf = null;
  let busy = false;
  let lastRoomKey = "";
  let lastHistorySignature = "";
  let lastDisabled = null;
  let firstSnapshot = true;
  let lastOutcomeKey = "";

  // Кэш последних значений DOM: обновляем узлы только при реальном изменении,
  // чтобы кнопка и подписи не мигали на каждом кадре.
  const cache = {
    status: "",
    statusCls: "",
    countdown: "",
    badge: "",
    badgeCls: "",
    hint: "",
    potential: "",
  };
  let lastButtonText = "";
  let lastButtonDisabled = null;
  let lastButtonMode = "";
  let lastButtonAt = 0;

  root.innerHTML = `
    <div class="game-shell crash-shell">
      <div class="crash-top">
        <a class="icon-btn" href="#/home" aria-label="На главную">${icon("back")}</a>
        <div class="game-cover-mini theme-crash"><span>🚀</span></div>
        <div class="crash-title">
          <span class="crumb">Главная / Crash</span>
          <h1>Crash Game</h1>
          <div class="crash-balance" id="crashBalance">${fmt(store.me.balance_cents)}</div>
        </div>
        <div class="crash-history" id="crashHistory" aria-label="История крашей"></div>
      </div>

      <div class="crash-layout">
        <aside class="card bet-panel crash-bet-panel">
          <div class="panel-title">Ставка</div>
          <div id="crashBetBox"></div>

          <div class="panel-title panel-title-row">Автовывод <span class="optional">необязательно</span></div>
          <div class="auto-cashout">
            <span>×</span>
            <input id="autoCashout" type="text" inputmode="decimal" autocomplete="off" placeholder="например 2.00">
          </div>

          <div class="crash-potential">
            <span>Потенциальный выигрыш</span>
            <b id="crashPotential">—</b>
          </div>

          <button class="btn btn-primary btn-block btn-lg" id="crashBtn" type="button">Сделать ставку</button>
          <p class="panel-note">Множитель растёт каждую секунду. Забери выигрыш до краша — иначе ставка сгорит. RTP ≈ 97%.</p>
        </aside>

        <section class="crash-chart-card">
          <canvas id="crashCanvas"></canvas>
          <div class="crash-chart-status" id="crashStatus">Ставки открыты</div>
          <div class="crash-countdown" id="crashCountdown">—</div>
          <div class="crash-chart-badge hidden" id="crashBadge" aria-hidden="true">×1.00</div>
          <div class="crash-chart-hint" id="crashHint">Кривая растёт, пока раунд не crashed</div>
        </section>
      </div>

      <section class="card crash-room">
        <div class="room-head">
          <h3>Ставки комнаты</h3>
          <span id="roomCount">0 игроков</span>
        </div>
        <div class="bets-grid" id="crashBets"></div>
      </section>
    </div>`;

  const canvas = root.querySelector("#crashCanvas");
  const ctx = canvas.getContext("2d");
  const balanceEl = root.querySelector("#crashBalance");
  const historyEl = root.querySelector("#crashHistory");
  const betsEl = root.querySelector("#crashBets");
  const roomCountEl = root.querySelector("#roomCount");
  const btn = root.querySelector("#crashBtn");
  const potentialEl = root.querySelector("#crashPotential");
  const autoInput = root.querySelector("#autoCashout");
  const statusEl = root.querySelector("#crashStatus");
  const countdownEl = root.querySelector("#crashCountdown");
  const badgeEl = root.querySelector("#crashBadge");
  const hintEl = root.querySelector("#crashHint");

  const betControl = new BetControl(root.querySelector("#crashBetBox"), {
    initial: 100,
    onChange: () => updateChrome(true),
  });

  /* ------------------------------------------------------------ canvas */

  let geo = { W: 0, H: 0 };
  let chartPoints = [];
  let yScaleMax = 2;
  let yScaleTarget = 2;
  let lastDisplay = 1;
  let lastFrameAt = 0;
  const Y_STEPS = [
    2, 2.5, 3, 4, 5, 6, 8, 10, 12.5, 15, 20, 25, 30, 40, 50, 60, 80, 100, 125, 150, 200, 250,
    300, 400, 500, 600, 800, 1000, 1250, 1500, 2000,
  ];

  // Шкала Y растёт «круглыми» ступенями, но тянется к новой ступени плавно
  // (lerp за ~0.3 с): кривая не прыгает и не сжимается за один кадр.
  function axisTarget(display) {
    if (display > yScaleTarget) {
      yScaleTarget = Y_STEPS.find((step) => step >= display * 1.18) || display * 1.5;
    }
    return yScaleTarget;
  }

  function axisMax(display, dt) {
    axisTarget(display);
    if (yScaleMax < yScaleTarget) {
      const k = 1 - Math.exp(-dt * 11);
      yScaleMax = Math.min(yScaleTarget, yScaleMax + (yScaleTarget - yScaleMax) * k);
      if (yScaleTarget - yScaleMax < 0.004) yScaleMax = yScaleTarget;
    }
    return yScaleMax;
  }

  function layout() {
    const card = canvas.parentElement;
    const rect = card.getBoundingClientRect();
    // Отступы карточки меняются на мобильных (12 → 8 → 4 px), поэтому берём
    // фактический content-box, иначе canvas растягивается и кривая мылится.
    const cs = getComputedStyle(card);
    const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
    const W = Math.max(260, rect.width - padX);
    const H = Math.max(300, Math.min(520, rect.height - padY));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.style.width = "100%";
    canvas.style.height = `${H}px`;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // padT = 44: верхняя подпись шкалы Y не прячется под плашкой статуса.
    geo = { W, H, padL: 48, padR: 18, padT: 44, padB: 30 };
  }

  // Непрерывная кривая exp(growth * t) без округления вниз: график, подпись
  // точки и бейдж растут плавно, а не ступеньками по 0.01×.
  function multiplierAt(elapsed) {
    if (elapsed <= 0) return 1;
    return Math.exp(snap.growth * elapsed);
  }

  function currentDisplay() {
    if (snap.state === "crashed") return snap.crash_point || 1;
    if (snap.state !== "running") return 1;
    const localElapsed = Math.max(0, Date.now() / 1000 + offset - snap.start_time);
    // snap.multiplier с сервера округлён вниз — максимум не даёт значению
    // откатиться назад в момент прихода WS-снимка.
    const display = Math.max(snap.multiplier || 1, multiplierAt(localElapsed));
    lastDisplay = Math.max(lastDisplay, display);
    return lastDisplay;
  }

  function currentElapsed() {
    if (snap.state === "crashed") {
      return Math.log(Math.max(1.0001, snap.crash_point || 1)) / snap.growth;
    }
    if (snap.state !== "running") return 0;
    return Math.max(0, Date.now() / 1000 + offset - snap.start_time);
  }

  function drawChart(now) {
    const { W, H, padL, padR, padT, padB } = geo;
    if (!W || !H) return;
    ctx.clearRect(0, 0, W, H);

    const dt = lastFrameAt ? Math.min(0.1, Math.max(0.001, (now - lastFrameAt) / 1000)) : 0.016;
    lastFrameAt = now;

    const display = currentDisplay();
    const elapsed = currentElapsed();
    const crashed = snap.state === "crashed";
    const running = snap.state === "running";

    const yMax = axisMax(Math.max(display, 1), dt);
    const xMax = Math.max(10, (elapsed + (running ? 2.2 : 1)) * 1.05);

    const px = (t) => padL + (t / xMax) * (W - padL - padR);
    const py = (m) => H - padB - ((m - 1) / (yMax - 1)) * (H - padT - padB);

    // фон-сетка
    ctx.font = "600 11px Manrope, system-ui, sans-serif";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    const ySteps = 5;
    for (let i = 0; i <= ySteps; i += 1) {
      const m = 1 + ((yMax - 1) * i) / ySteps;
      const y = py(m);
      ctx.beginPath();
      ctx.setLineDash([4, 5]);
      ctx.strokeStyle = "rgba(130,135,150,.26)";
      ctx.lineWidth = 1;
      ctx.moveTo(padL, y);
      ctx.lineTo(W - padR, y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(110,115,130,.75)";
      ctx.fillText(`${m.toFixed(2)}×`, padL - 8, y);
    }

    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    const xSteps = 5;
    for (let i = 0; i <= xSteps; i += 1) {
      const t = (xMax * i) / xSteps;
      const x = px(t);
      ctx.beginPath();
      ctx.setLineDash([4, 5]);
      ctx.strokeStyle = "rgba(130,135,150,.16)";
      ctx.moveTo(x, padT);
      ctx.lineTo(x, H - padB);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(130,135,150,.7)";
      ctx.fillText(`${t.toFixed(0)}с`, x, H - padB + 8);
    }

    // стартовая линия 1.00×
    ctx.beginPath();
    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = "rgba(80,85,100,.45)";
    ctx.lineWidth = 1.2;
    ctx.moveTo(padL, py(1));
    ctx.lineTo(W - padR, py(1));
    ctx.stroke();
    ctx.setLineDash([]);

    if (!elapsed) {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(120,125,140,.55)";
      ctx.font = "700 15px Manrope, system-ui, sans-serif";
      ctx.fillText("Ожидание следующего раунда", (padL + W - padR) / 2, (padT + H - padB) / 2);
      return;
    }

    // кривая
    const steps = Math.max(20, Math.min(160, Math.ceil(elapsed * 14)));
    chartPoints = [];
    for (let i = 0; i <= steps; i += 1) {
      const t = (elapsed * i) / steps;
      const m = crashed ? Math.min(display, multiplierAt(t)) : multiplierAt(t);
      chartPoints.push({ x: px(t), y: py(m), m, t });
    }
    const tip = chartPoints[chartPoints.length - 1];

    ctx.beginPath();
    ctx.moveTo(chartPoints[0].x, chartPoints[0].y);
    for (const p of chartPoints) ctx.lineTo(p.x, p.y);
    const grad = ctx.createLinearGradient(padL, 0, tip.x, 0);
    grad.addColorStop(0, "rgba(239,68,68,.55)");
    grad.addColorStop(0.6, "rgba(255,120,30,.95)");
    grad.addColorStop(1, crashed ? "#ef4444" : "#ffb000");
    ctx.strokeStyle = grad;
    ctx.lineWidth = 3.4;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.shadowColor = crashed ? "rgba(239,68,68,.45)" : "rgba(255,150,0,.45)";
    ctx.shadowBlur = 12;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // область под кривой
    ctx.beginPath();
    ctx.moveTo(chartPoints[0].x, py(1));
    for (const p of chartPoints) ctx.lineTo(p.x, p.y);
    ctx.lineTo(tip.x, py(1));
    ctx.closePath();
    const fill = ctx.createLinearGradient(0, padT, 0, py(1));
    fill.addColorStop(0, crashed ? "rgba(239,68,68,.16)" : "rgba(255,176,0,.18)");
    fill.addColorStop(1, "rgba(255,176,0,0)");
    ctx.fillStyle = fill;
    ctx.fill();

    // точка
    ctx.beginPath();
    ctx.arc(tip.x, tip.y, 9, 0, Math.PI * 2);
    ctx.fillStyle = crashed ? "rgba(239,68,68,.18)" : "rgba(255,176,0,.2)";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(tip.x, tip.y, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = crashed ? "#ef4444" : "#ffb000";
    ctx.fill();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 2;
    ctx.stroke();

    // подпись точки
    const label = `×${display.toFixed(2)}`;
    ctx.font = "800 13px Manrope, system-ui, sans-serif";
    const textW = ctx.measureText(label).width;
    const bx = Math.min(W - padR - textW - 24, tip.x + 12);
    const by = Math.max(padT + 4, tip.y - 30);
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(bx, by, textW + 24, 27, 9);
    } else {
      ctx.rect(bx, by, textW + 24, 27);
    }
    ctx.fillStyle = crashed ? "#ef4444" : "#ffb000";
    ctx.fill();
    ctx.fillStyle = crashed ? "#fff" : "#2a1b00";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(label, bx + 12, by + 14);
  }

  /* ------------------------------------------------------------ snapshot */

  function myBet() {
    return snap.bets.find((b) => b.user_id === store.me?.id);
  }

  function phaseText() {
    if (snap.state === "waiting") return "Ставки открыты";
    if (snap.state === "running") return "Раунд идёт";
    if (snap.state === "crashed") return "Краш!";
    return "Ожидание";
  }

  function renderHistory() {
    const signature = (snap.history || []).map((h) => h.crash_point).join(",");
    if (signature === lastHistorySignature) return;
    lastHistorySignature = signature;
    const list = [...(snap.history || [])].slice(-10).reverse();
    historyEl.innerHTML = list
      .map((h) => {
        const m = Number(h.crash_point);
        const cls = m >= 10 ? "high" : m >= 2 ? "mid" : "low";
        return `<span class="crash-chip ${cls}">${m.toFixed(2)}×</span>`;
      })
      .join("");
  }

  function renderRoom() {
    const bets = snap.bets || [];
    const key = `${snap.state}|${bets.map((b) => `${b.user_id}:${b.cashed_out ?? ""}:${b.payout_cents}`).join(",")}`;
    if (key === lastRoomKey) return;
    lastRoomKey = key;

    roomCountEl.textContent = `${bets.length} ${plural(bets.length, "игрок", "игрока", "игроков")}`;
    if (!bets.length) {
      betsEl.innerHTML = `<div class="room-empty">Пока никто не поставил. Сделай первую ставку.</div>`;
      return;
    }

    betsEl.innerHTML = bets
      .map((b) => {
        let state;
        if (b.cashed_out != null) {
          state = `<span class="player-win">×${Number(b.cashed_out).toFixed(2)}</span><span class="player-payout">${fmt(b.payout_cents)}</span>`;
        } else if (snap.state === "crashed") {
          state = `<span class="player-lose">—</span>`;
        } else if (snap.state === "running") {
          state = `<span class="player-live">в игре</span>`;
        } else {
          state = `<span class="player-wait">ждёт</span>`;
        }
        return `<div class="player-row">
          ${avatarHtml(b.name, "player-avatar")}
          <div class="player-meta">
            <b>${escapeHtml(b.name)}</b>
            <span>${fmt(b.amount_cents)}</span>
          </div>
          <div class="player-state">${state}</div>
        </div>`;
      })
      .join("");
  }

  function plural(n, one, few, many) {
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return one;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
    return many;
  }

  function setBetControlsDisabled(disabled) {
    if (lastDisabled === disabled) return;
    lastDisabled = disabled;
    betControl.setDisabled(disabled);
    autoInput.disabled = disabled;
  }

  function setText(el, key, value) {
    if (cache[key] === value) return;
    cache[key] = value;
    el.textContent = value;
  }

  function setClass(el, key, value) {
    if (cache[key] === value) return;
    cache[key] = value;
    el.className = value;
  }

  function updateChrome(force = false) {
    const bet = myBet();
    const display = currentDisplay();
    const running = snap.state === "running";
    const waiting = snap.state === "waiting";
    const crashed = snap.state === "crashed";

    setText(statusEl, "status", phaseText());
    setClass(statusEl, "statusCls", `crash-chart-status${crashed ? " danger" : running ? " live" : ""}`);

    let countdown;
    if (running) {
      countdown = `${Math.floor(currentElapsed())} с`;
    } else if (waiting) {
      const left = Math.max(0, snap.wait_ends + offset - Date.now() / 1000);
      countdown = left > 0 ? `старт через ${left.toFixed(1)} с` : "старт…";
    } else if (crashed) {
      countdown = `краш на ×${Number(snap.crash_point).toFixed(2)}`;
    } else {
      countdown = "—";
    }
    setText(countdownEl, "countdown", countdown);

    // Во время ожидания раунда крупный множитель по центру не показываем:
    // там идёт подпись «Ожидание следующего раунда», а ×1.00 только мешает.
    setText(badgeEl, "badge", `×${display.toFixed(2)}`);
    setClass(
      badgeEl,
      "badgeCls",
      `crash-chart-badge${crashed ? " danger" : running ? " live" : ""}${waiting ? " hidden" : ""}`,
    );

    let hint;
    if (crashed) {
      hint = "Раунд завершён. Следующий стартует через несколько секунд.";
    } else if (running) {
      hint =
        bet && bet.cashed_out == null
          ? `Твоя ставка ${fmt(bet.amount_cents)} · забирай до краша`
          : "Множитель растёт. Ставки на этот раунд закрыты.";
    } else {
      hint = "Ставки принимаются до старта раунда.";
    }
    setText(hintEl, "hint", hint);

    let text = "Сделать ставку";
    let disabled = busy;
    let mode = "primary";

    if (waiting) {
      if (bet) {
        text = "Ставка принята · ждём старт";
        disabled = true;
      }
    } else if (running) {
      if (!bet) {
        text = "Ставка не сделана";
        disabled = true;
      } else if (bet.cashed_out != null) {
        text = `Забрано ×${Number(bet.cashed_out).toFixed(2)} · ${fmt(bet.payout_cents)}`;
        disabled = true;
      } else {
        text = `Забрать ${fmt(bet.amount_cents * display)}`;
        disabled = busy;
        mode = "success";
      }
    } else if (crashed) {
      if (bet && bet.cashed_out != null) {
        text = `Забрано ×${Number(bet.cashed_out).toFixed(2)} · ${fmt(bet.payout_cents)}`;
      } else if (bet) {
        text = "Краш — ставка сгорела";
      } else {
        text = `Краш на ×${Number(snap.crash_point).toFixed(2)}`;
      }
      disabled = true;
    } else {
      text = "Ожидание раунда";
      disabled = true;
    }

    // Подпись «Забрать $X» растёт вместе с множителем. Переписываем её не чаще
    // 4 раз в секунду и только когда сумма реально изменилась: иначе кнопка
    // дёргается на каждом кадре rAF.
    const live = running && bet && bet.cashed_out == null;
    const now = performance.now();
    const textChanged = text !== lastButtonText;
    const modeChanged = mode !== lastButtonMode;
    const disabledChanged = disabled !== lastButtonDisabled;
    if (
      force ||
      modeChanged ||
      disabledChanged ||
      (textChanged && (!live || now - lastButtonAt >= 240))
    ) {
      if (textChanged) {
        btn.textContent = text;
        lastButtonText = text;
        lastButtonAt = now;
      }
      if (disabledChanged) {
        btn.disabled = disabled;
        lastButtonDisabled = disabled;
      }
      if (modeChanged) {
        btn.classList.toggle("btn-success", mode === "success");
        btn.classList.toggle("btn-primary", mode !== "success");
        lastButtonMode = mode;
      }
    }

    setBetControlsDisabled(!waiting || Boolean(bet));

    let potential;
    if (bet && running && bet.cashed_out == null) {
      potential = fmt(bet.amount_cents * display);
    } else if (bet && bet.cashed_out != null) {
      potential = fmt(bet.payout_cents);
    } else {
      const auto = Number.parseFloat(autoInput.value.replace(",", "."));
      potential = waiting && Number.isFinite(auto) && auto >= 1.01 ? fmt(betControl.cents * auto) : "—";
    }
    setText(potentialEl, "potential", potential);

    renderHistory();
    renderRoom();
  }

  /* ------------------------------------------------------------ actions */

  async function refreshMe() {
    try {
      await api.get("/me"); // request() сам обновит store.me и вызовет onMe
    } catch {
      /* следующий запрос обновит баланс */
    }
  }

  function announceOutcome() {
    const bet = myBet();
    if (!bet) return;
    const won = bet.cashed_out != null;
    const lost = !won && snap.state === "crashed";
    if (!won && !lost) return;
    const key = `${snap.round_id}:${won ? Number(bet.cashed_out).toFixed(2) : "crash"}`;
    if (key === lastOutcomeKey) return;
    lastOutcomeKey = key;

    if (won) {
      const mult = Number(bet.cashed_out) || 0;
      haptic("success");
      play(mult >= 8 ? "bigwin" : "win");
      showGameResult({
        kind: "win",
        kicker: winKicker(mult),
        amount: fmt(bet.payout_cents),
        sub: `Забрано на ×${mult.toFixed(2)}`,
      });
    } else {
      haptic("error");
      play("crash");
      showGameResult({
        kind: "lose",
        kicker: "Краш",
        amount: `−${fmt(bet.amount_cents)}`,
        sub: `Ставка сгорела · краш на ×${Number(snap.crash_point || 1).toFixed(2)}`,
      });
    }
  }

  function onSnapshot(next) {
    const prevState = snap.state;
    const stateChanged = next.state !== prevState;
    const roundChanged = next.round_id !== snap.round_id;
    const prevBet = myBet();
    snap = next;
    if (roundChanged) {
      yScaleMax = 2;
      yScaleTarget = 2;
      lastDisplay = 1;
    }
    offset = snap.server_time - Date.now() / 1000;
    if (stateChanged) {
      lastRoomKey = "";
      lastHistorySignature = "";
      autoInput.value = ""; // новая ставка — новый автовывод
      if (next.state === "running") play("crashStart");
    }
    const curBet = myBet();
    const justCashedOut =
      curBet && curBet.cashed_out != null && (!prevBet || prevBet.cashed_out == null);
    // Автовывод делает сервер: в WS-снимке нет баланса, поэтому подтягиваем /me.
    if (justCashedOut) refreshMe();
    if (
      !firstSnapshot &&
      (justCashedOut ||
        (snap.state === "crashed" && prevState !== "crashed" && curBet && curBet.cashed_out == null))
    ) {
      announceOutcome();
    }
    firstSnapshot = false;
    updateChrome(stateChanged);
  }

  function connectWs() {
    if (disposed) return;
    try {
      ws = openCrashSocket();
    } catch {
      scheduleReconnect();
      return;
    }
    ws.onmessage = (event) => {
      try {
        onSnapshot(JSON.parse(event.data));
      } catch {
        /* ignore */
      }
    };
    ws.onerror = () => {
      try {
        ws.close();
      } catch {
        /* noop */
      }
    };
    ws.onclose = () => {
      if (!disposed) scheduleReconnect();
    };
  }

  function scheduleReconnect() {
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(connectWs, 1500);
  }

  async function placeBet() {
    if (busy) return;
    const autoRaw = autoInput.value.trim().replace(",", ".");
    let auto = null;
    if (autoRaw) {
      const parsed = Number.parseFloat(autoRaw);
      if (!Number.isFinite(parsed) || parsed < 1.01) {
        toast("Автовывод должен быть не меньше ×1.01", "error");
        return;
      }
      if (parsed > 1000) {
        toast("Максимальный автовывод — ×1000", "error");
        return;
      }
      auto = parsed;
    }
    busy = true;
    updateChrome(true);
    try {
      const res = await api.post("/crash/bet", {
        amount_cents: betControl.cents,
        auto_cashout: auto,
      });
      onSnapshot(res);
      haptic("light");
      play("buy");
      toast("Ставка принята. Ждём старт", "success", 1800);
    } catch (err) {
      toast(err.message, "error");
    } finally {
      busy = false;
      updateChrome(true);
    }
  }

  async function takeCashout() {
    if (busy) return;
    busy = true;
    updateChrome(true);
    try {
      const res = await api.post("/crash/cashout", {});
      lastRoomKey = "";
      onSnapshot(res);
    } catch (err) {
      toast(err.message, "error");
    } finally {
      busy = false;
      updateChrome(true);
    }
  }

  btn.addEventListener("click", () => {
    if (snap.state === "waiting" && !myBet()) placeBet();
    else if (snap.state === "running" && myBet()?.cashed_out == null) takeCashout();
  });

  autoInput.addEventListener("input", () => updateChrome(true));
  autoInput.addEventListener("blur", () => {
    const v = autoInput.value.trim().replace(",", ".");
    if (v) {
      const n = Number.parseFloat(v);
      if (Number.isFinite(n)) autoInput.value = Math.min(1000, Math.max(1.01, n)).toFixed(2);
    }
  });

  /* ------------------------------------------------------------ loop */

  function frame() {
    drawChart(performance.now());
    updateChrome(false);
    raf = requestAnimationFrame(frame);
  }

  const unsubscribe = onMe((me) => {
    if (balanceEl) balanceEl.textContent = fmt(me.balance_cents);
    updateChrome(true);
  });

  const ro = new ResizeObserver(() => layout());
  ro.observe(canvas.parentElement);

  layout();
  connectWs();
  onSnapshot(snap);
  raf = requestAnimationFrame(frame);

  return () => {
    disposed = true;
    unsubscribe();
    clearTimeout(reconnectTimer);
    try {
      ws?.close();
    } catch {
      /* noop */
    }
    ro.disconnect();
    if (raf) cancelAnimationFrame(raf);
  };
}
