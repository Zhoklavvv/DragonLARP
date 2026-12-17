/* Игровой экран слота 7×7: компактный автомат, прокрутка барабанов, выигрышные подсветки. */

import { api, fmt, haptic, onMe, store } from "../api.js?v=20261217d";
import { BetControl } from "../components.js?v=20261217d";
import { play } from "../sound.js?v=20261217d";
import { escapeHtml, icon, showGameResult, sleep, toast, winKicker } from "../ui.js?v=20261217d";

const SPARK_COLORS = ["#ffe27a", "#ffb000", "#ff6fb0", "#6fe0ff", "#8dff9a", "#ffffff"];
const STAR_GLYPHS = ["✦", "★", "◆", "●", "7", "$", "✧"];

export async function render(root, slotId) {
  const slot = (store.games?.slots || []).find((s) => s.id === slotId);
  if (!slot) {
    root.innerHTML = `<div class="empty-state"><div class="empty-icon">${icon("grid", 30)}</div>
      <h3>Автомат не найден</h3><p>Вернись в каталог и выбери другой слот.</p>
      <a class="btn btn-primary" href="#/slots">К слотам</a></div>`;
    return;
  }

  const syms = slot.symbols;
  const symIndex = (sym) => {
    const i = syms.indexOf(sym);
    return i < 0 ? 0 : i;
  };
  const cellHtml = (sym) => `<div class="slot-cell sym-${symIndex(sym)}"><span class="cell-sym">${sym}</span></div>`;
  const randomSym = () => syms[Math.floor(Math.random() * syms.length)];
  const randomColumn = () => Array.from({ length: 7 }, randomSym);
  const columnOf = (matrix, c) => matrix.map((row) => row[c]);

  const initialCols = Array.from({ length: 7 }, randomColumn);
  const reelsHtml = initialCols
    .map(
      (seq, c) =>
        `<div class="reel" data-col="${c}"><div class="reel-track">${seq.map(cellHtml).join("")}</div></div>`,
    )
    .join("");

  root.innerHTML = `
    <div class="game-shell slot-shell">
      <div class="game-head">
        <a class="icon-btn" href="#/slots" aria-label="Назад в каталог">${icon("back")}</a>
        <div class="game-cover-mini theme-${slot.theme}"><span>${syms[8]}</span></div>
        <div class="game-title">
          <h1>${escapeHtml(slot.name)}</h1>
          <p>${escapeHtml(slot.provider)} · 7×7 · RTP ${slot.rtp.toFixed(2)}% · scatter pays 10+</p>
        </div>
        <div class="game-balance"><span>Баланс</span><b id="slotBalance">${fmt(store.me.balance_cents)}</b></div>
      </div>

      <div class="slot-layout">
        <section class="slot-cabinet theme-${slot.theme}">
          <div class="slot-marquee">
            <span class="slot-marquee-brand">DRAGON SOFT</span>
            <span class="slot-marquee-dots" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
            <span class="slot-marquee-tag">SCATTER PAYS</span>
          </div>

          <div class="slot-winbar" id="slotWinbar">
            <span>Собери 10+ одинаковых символов в любом месте поля</span>
          </div>

          <div class="slot-window" id="slotWindow">
            <div class="slot-grid" id="slotGrid">${reelsHtml}</div>
            <div class="slot-fx" id="slotFx" aria-hidden="true"></div>
          </div>

          <div class="slot-deck">
            <span>10+ = выплата</span>
            <span>${syms.length} символов</span>
            <span>RTP ${slot.rtp.toFixed(2)}%</span>
          </div>
        </section>

        <aside class="slot-side card">
          <div class="slot-side-balance"><span>Баланс</span><b id="slotSideBalance">${fmt(store.me.balance_cents)}</b></div>

          <div class="panel-title">Ставка</div>
          <div id="slotBetBox"></div>

          <div class="slot-readout">
            <div><span>Выигрыш</span><b id="slotPayout">—</b></div>
            <div><span>Множитель</span><b id="slotMult">—</b></div>
          </div>

          <button class="spin-btn" id="spinBtn" type="button" aria-label="Сделать спин">
            <span class="spin-btn-ic">${icon("spin", 20)}</span>
            <span class="spin-btn-label">Крутить</span>
          </button>

          <details class="slot-rules">
            <summary>${icon("help", 16)} Правила и символы</summary>
            <div class="slot-rules-body">
              <p>Символ выигрывает, если его <b>10 или больше</b> на всём поле 7×7. Несколько символов могут выиграть одновременно — выплаты складываются.</p>
              <div class="paytable-symbols">${syms.map((e, i) => `<span class="sym-${i}">${e}</span>`).join("")}</div>
              <p class="slot-rules-note">Пороги выплат: 10 · 12 · 14 · 17 · 21 · 25 символов. RTP ${slot.rtp.toFixed(2)}% проверен симуляцией.</p>
            </div>
          </details>
        </aside>
      </div>
    </div>`;

  const grid = root.querySelector("#slotGrid");
  const gridWrap = root.querySelector("#slotWindow");
  const cabinet = root.querySelector(".slot-cabinet");
  const fx = root.querySelector("#slotFx");
  const reels = [...root.querySelectorAll(".reel")];
  const spinBtn = root.querySelector("#spinBtn");
  const spinLabel = spinBtn.querySelector(".spin-btn-label");
  const winbar = root.querySelector("#slotWinbar");
  const payoutEl = root.querySelector("#slotPayout");
  const multEl = root.querySelector("#slotMult");
  const balanceEl = root.querySelector("#slotSideBalance");
  const headBalanceEl = root.querySelector("#slotBalance");

  let spinning = false;
  let disposed = false;
  let lastSize = "";
  let payoutRaf = 0;
  const timers = new Set();

  const later = (fn, ms) => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      fn();
    }, ms);
    timers.add(id);
    return id;
  };

  const betControl = new BetControl(root.querySelector("#slotBetBox"), {
    initial: 100,
    onChange: () => updateSpinState(),
  });

  function resizeReels() {
    const gap = Number.parseFloat(getComputedStyle(grid).getPropertyValue("--cell-gap")) || 6;
    const w = reels[0]?.clientWidth || 0;
    if (!w) return;
    const key = `${Math.round(w)}|${gap}`;
    if (key === lastSize) return;
    lastSize = key;
    const h = Math.round(w * 7 + gap * 6);
    reels.forEach((reel) => {
      reel.style.height = `${h}px`;
    });
  }

  function updateBalanceEl(me) {
    const cents = me?.balance_cents ?? store.me?.balance_cents ?? 0;
    if (balanceEl) balanceEl.textContent = fmt(cents);
    if (headBalanceEl) headBalanceEl.textContent = fmt(cents);
  }

  function updateSpinState() {
    const balance = store.me?.balance_cents || 0;
    const insufficient = balance < betControl.cents;
    spinBtn.disabled = spinning || insufficient;
    spinBtn.title = insufficient ? "Недостаточно средств" : "Крутить";
    spinLabel.textContent = spinning ? "Крутим…" : "Крутить";
  }

  function setWinbar(kind, html) {
    winbar.className = `slot-winbar${kind ? ` ${kind}` : ""}`;
    winbar.innerHTML = html;
  }

  function clearWinCells() {
    reels.forEach((reel) => reel.querySelectorAll(".slot-cell.win").forEach((cell) => cell.classList.remove("win")));
  }

  /* ------------------------------------------------------------ барабаны */

  function startReels() {
    fx.innerHTML = "";
    gridWrap.classList.remove("win", "mega");
    cabinet.classList.remove("win-shake", "mega-shake");
    cabinet.classList.add("is-spinning");
    play("spin");
    reels.forEach((reel, c) => {
      const track = reel.querySelector(".reel-track");
      const seq = randomColumn();
      track.innerHTML = [...seq, ...seq].map(cellHtml).join("");
      track.classList.remove("spinning");
      track.style.animation = "none";
      void track.offsetWidth;
      track.style.animation = "";
      track.style.animationDuration = `${(0.4 + ((c * 37) % 13) * 0.012).toFixed(3)}s`;
      track.classList.add("spinning");
      reel.classList.remove("settle");
      reel.classList.add("rolling");
    });
    gridWrap.classList.add("spinning");
  }

  async function stopReel(c, symbols) {
    const reel = reels[c];
    const track = reel.querySelector(".reel-track");
    play("reel");
    track.classList.remove("spinning");
    track.style.animation = "none";
    track.style.animationDuration = "";
    track.innerHTML = symbols.map(cellHtml).join("");
    reel.classList.remove("rolling");
    void reel.offsetWidth;
    reel.classList.add("settle");
    [...track.children].forEach((cell, r) => {
      cell.style.animationDelay = `${r * 16}ms`;
      cell.classList.add("drop");
    });
    later(() => reel.classList.remove("settle"), 320);
    await sleep(85);
  }

  function resetReels() {
    reels.forEach((reel) => {
      const track = reel.querySelector(".reel-track");
      track.classList.remove("spinning");
      track.style.animation = "none";
      track.style.animationDuration = "";
      reel.classList.remove("rolling", "settle");
      track.innerHTML = randomColumn().map(cellHtml).join("");
    });
    gridWrap.classList.remove("spinning");
    cabinet.classList.remove("is-spinning");
  }

  function sparkBurst(count) {
    const w = gridWrap.clientWidth;
    const h = gridWrap.clientHeight;
    if (!w || !h) return;
    for (let i = 0; i < count; i += 1) {
      const s = document.createElement("i");
      s.className = "slot-spark";
      const angle = Math.random() * Math.PI * 2;
      const dist = 60 + Math.random() * Math.min(240, Math.max(w, h) * 0.55);
      s.style.setProperty("--x", `${Math.round(w / 2 + (Math.random() - 0.5) * w * 0.35)}px`);
      s.style.setProperty("--y", `${Math.round(h / 2 + (Math.random() - 0.5) * h * 0.35)}px`);
      s.style.setProperty("--dx", `${Math.round(Math.cos(angle) * dist)}px`);
      s.style.setProperty("--dy", `${Math.round(Math.sin(angle) * dist)}px`);
      s.style.setProperty("--c", SPARK_COLORS[i % SPARK_COLORS.length]);
      s.style.setProperty("--r", `${Math.round((Math.random() - 0.5) * 540)}deg`);
      s.style.animationDelay = `${Math.round(Math.random() * 90)}ms`;
      fx.appendChild(s);
      later(() => s.remove(), 1250);
    }
  }

  // Звёзды, вспышка и вращающиеся лучи на выигрыш — поверх барабанов, в слое fx.
  function burstFx(intensity = 1) {
    const flash = document.createElement("i");
    flash.className = "slot-flash";
    fx.appendChild(flash);
    later(() => flash.remove(), 750);

    const rays = document.createElement("i");
    rays.className = "slot-rays";
    fx.appendChild(rays);
    later(() => rays.remove(), 2400);

    const w = gridWrap.clientWidth || 320;
    const h = gridWrap.clientHeight || 320;
    const count = Math.round(10 + 9 * intensity);
    for (let i = 0; i < count; i += 1) {
      const star = document.createElement("i");
      star.className = "slot-star";
      star.textContent = STAR_GLYPHS[i % STAR_GLYPHS.length];
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      const dist = 70 + Math.random() * Math.min(260, Math.max(w, h) * 0.5);
      star.style.setProperty("--x", `${Math.round(w / 2)}px`);
      star.style.setProperty("--y", `${Math.round(h / 2)}px`);
      star.style.setProperty("--dx", `${Math.round(Math.cos(angle) * dist)}px`);
      star.style.setProperty("--dy", `${Math.round(Math.sin(angle) * dist * 0.85)}px`);
      star.style.setProperty("--c", SPARK_COLORS[i % SPARK_COLORS.length]);
      star.style.setProperty("--r", `${Math.round((Math.random() - 0.5) * 720)}deg`);
      star.style.fontSize = `${12 + Math.round(Math.random() * 14)}px`;
      star.style.animationDelay = `${Math.round(Math.random() * 120)}ms`;
      fx.appendChild(star);
      later(() => star.remove(), 1550);
    }
  }

  function shake(intensity = 1) {
    const cls = intensity >= 2 ? "mega-shake" : "win-shake";
    cabinet.classList.remove("win-shake", "mega-shake");
    void cabinet.offsetWidth;
    cabinet.classList.add(cls);
    later(() => cabinet.classList.remove(cls), intensity >= 2 ? 1100 : 600);
  }

  function animatePayout(target) {
    cancelAnimationFrame(payoutRaf);
    const dur = target >= 1000 ? 900 : 650;
    const started = performance.now();
    const step = (now) => {
      if (disposed) return;
      const k = Math.min(1, (now - started) / dur);
      const eased = 1 - Math.pow(1 - k, 3);
      payoutEl.textContent = fmt(Math.round(target * eased));
      if (k < 1) payoutRaf = requestAnimationFrame(step);
    };
    payoutRaf = requestAnimationFrame(step);
  }

  /* ------------------------------------------------------------ результат */

  function applyResult(res, bet) {
    cabinet.classList.remove("is-spinning");
    if (res.payout_cents > 0) {
      const wins = res.wins || [];
      wins.forEach((w) => {
        w.positions.forEach(([r, c]) => {
          const cell = reels[c]?.querySelectorAll(".slot-cell")[r];
          if (cell) cell.classList.add("win");
        });
      });

      const mult = Number(res.multiplier) || 0;
      const big = mult >= 8;
      const mega = mult >= 30;
      const combo = wins.map((w) => `${w.symbol}×${w.count}`).join(" · ");
      multEl.textContent = `×${mult.toFixed(2)}`;
      multEl.classList.add("win");
      setWinbar(
        "win",
        `<span>${icon("trophy", 16)} Выигрыш <b>${fmt(res.payout_cents)}</b></span><small>×${mult.toFixed(2)}${wins.length > 1 ? ` · ${combo}` : " от ставки"}</small>`,
      );
      gridWrap.classList.add("win");
      if (mega) gridWrap.classList.add("mega");
      shake(mega ? 2 : 1);
      burstFx(mega ? 2 : big ? 1.45 : 1);
      sparkBurst(Math.min(72, 22 + Math.round(Math.min(48, mult * 3))));
      animatePayout(res.payout_cents);
      payoutEl.classList.remove("pop");
      void payoutEl.offsetWidth;
      payoutEl.classList.add("win", "pop");
      haptic("success");
      play(mega || big ? "bigwin" : "win");
      showGameResult({
        kind: "win",
        kicker: winKicker(mult),
        amount: fmt(res.payout_cents),
        sub: `×${mult.toFixed(2)} от ставки · ${combo}`,
      });
    } else {
      cancelAnimationFrame(payoutRaf);
      payoutEl.textContent = "—";
      payoutEl.classList.remove("win", "pop");
      multEl.textContent = "×0.00";
      multEl.classList.remove("win");
      gridWrap.classList.remove("win", "mega");
      setWinbar("lose", "<span>Пусто — попробуй ещё</span>");
      haptic("light");
      play("lose");
      showGameResult({
        kind: "lose",
        kicker: "Не повезло",
        amount: `−${fmt(bet)}`,
        sub: "Ставка не сыграла — попробуй ещё",
      });
    }
  }

  /* ------------------------------------------------------------ спин */

  async function spin() {
    if (spinning || disposed) return;
    const bet = betControl.cents;
    if ((store.me?.balance_cents || 0) < bet) {
      toast("Недостаточно средств — заработай в кликере", "error");
      return;
    }

    spinning = true;
    clearWinCells();
    cancelAnimationFrame(payoutRaf);
    spinBtn.classList.add("spinning");
    updateSpinState();
    betControl.setDisabled(true);
    setWinbar("rolling", "<span>Крутим барабаны…</span>");
    payoutEl.textContent = "—";
    payoutEl.classList.remove("win", "pop");
    multEl.textContent = "—";
    multEl.classList.remove("win");
    gridWrap.classList.remove("win", "mega");
    haptic("light");
    startReels();

    const started = performance.now();
    try {
      const res = await api.post("/slots/spin", { slot_id: slot.id, amount_cents: bet });
      const minSpin = 1100 + Math.random() * 250;
      const wait = minSpin - (performance.now() - started);
      if (wait > 0) await sleep(wait);
      if (disposed) return;

      for (let c = 0; c < 7; c += 1) {
        await stopReel(c, columnOf(res.grid, c));
        if (disposed) return;
      }
      await sleep(150);
      if (disposed) return;

      gridWrap.classList.remove("spinning");
      applyResult(res, bet);
    } catch (err) {
      if (!disposed) {
        resetReels();
        setWinbar("lose", "<span>Спин не прошёл</span>");
        toast(err.message, "error");
      }
    } finally {
      spinning = false;
      cabinet.classList.remove("is-spinning");
      if (!disposed) {
        spinBtn.classList.remove("spinning");
        betControl.setDisabled(false);
        updateBalanceEl();
        updateSpinState();
      }
    }
  }

  updateBalanceEl();
  updateSpinState();
  resizeReels();

  const ro = new ResizeObserver(() => resizeReels());
  ro.observe(grid);

  const unsubscribe = onMe((me) => {
    updateBalanceEl(me);
    updateSpinState();
  });

  spinBtn.addEventListener("click", spin);

  return () => {
    disposed = true;
    cancelAnimationFrame(payoutRaf);
    unsubscribe();
    ro.disconnect();
    timers.forEach((id) => clearTimeout(id));
    timers.clear();
  };
}
