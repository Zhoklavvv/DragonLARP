/* Plinko: канвас, физика по заранее известному пути, таблицы множителей. */

import { api, fmt, haptic, onMe, store } from "../api.js?v=20261217g";
import { BetControl } from "../components.js?v=20261217g";
import { play } from "../sound.js?v=20261217g";
import { escapeHtml, icon, showGameResult, toast, winKicker } from "../ui.js?v=20261217g";

const ROW_OPTIONS = [8, 10, 12, 14, 16];
const RISK_LABELS = { low: "Низкий", medium: "Средний", high: "Высокий" };

export async function render(root) {
  const plinkoInfo = store.games?.plinko;
  if (!plinkoInfo) {
    root.innerHTML = `<div class="empty-state"><h3>Plinko недоступен</h3></div>`;
    return;
  }

  const tables = plinkoInfo.tables;
  let rows = 12;
  let risk = "medium";
  let table = tables[String(rows)][risk];
  let busy = false;
  let ball = null;
  let trail = [];
  let flashBucket = null;
  let flashAt = 0;

  root.innerHTML = `
    <div class="game-shell">
      <div class="game-head">
        <a class="icon-btn" href="#/home" aria-label="На главную">${icon("back")}</a>
        <div class="game-cover-mini theme-plinko"><span>🟠</span></div>
        <div class="game-title">
          <h1>Plinko</h1>
          <p>Dragon Original · 50/50 шаги · RTP ≈ 97%</p>
        </div>
        <div class="game-balance"><span>Баланс</span><b id="plinkoBalance">${fmt(store.me.balance_cents)}</b></div>
      </div>

      <div class="game-layout">
        <aside class="card bet-panel">
          <div class="panel-title">Ставка</div>
          <div id="plinkoBetBox"></div>

          <div class="panel-title">Риск</div>
          <div class="segmented" id="riskSeg">
            ${Object.entries(RISK_LABELS)
              .map(
                ([id, label]) =>
                  `<button type="button" data-risk="${id}" class="${id === risk ? "active" : ""}">${label}</button>`,
              )
              .join("")}
          </div>

          <div class="panel-title panel-title-row">Ряды <span id="rowsVal">${rows}</span></div>
          <input class="range" type="range" id="rowsRange" min="0" max="4" step="1" value="${ROW_OPTIONS.indexOf(rows)}">
          <div class="range-labels"><span>8</span><span>10</span><span>12</span><span>14</span><span>16</span></div>

          <div class="plinko-stats">
            <div><span>Макс. множитель</span><b id="maxMult">×${Math.max(...table)}</b></div>
            <div><span>RTP стола</span><b id="tableRtp">—</b></div>
          </div>

          <button class="btn btn-primary btn-block btn-lg" id="dropBtn" type="button">
            ${icon("arrow", 18)} Бросить шарик
          </button>
          <p class="panel-note">Шарик выбирает направление на каждом ряду 50/50. Таблицы посчитаны с RTP около 97%.</p>
        </aside>

        <section class="plinko-board" id="plinkoBoard">
          <div class="plinko-last" id="plinkoLast">Готов к броску</div>
          <canvas id="plinkoCanvas"></canvas>
        </section>
      </div>

      <div class="history-strip">
        <span class="history-label">${icon("history", 16)} История</span>
        <div class="history-chips" id="plinkoHistory"><span class="history-empty">Пока пусто</span></div>
      </div>
    </div>`;

  const board = root.querySelector("#plinkoBoard");
  const canvas = root.querySelector("#plinkoCanvas");
  const ctx = canvas.getContext("2d");
  const dropBtn = root.querySelector("#dropBtn");
  const rowsRange = root.querySelector("#rowsRange");
  const rowsVal = root.querySelector("#rowsVal");
  const maxMultEl = root.querySelector("#maxMult");
  const rtpEl = root.querySelector("#tableRtp");
  const lastEl = root.querySelector("#plinkoLast");
  const historyEl = root.querySelector("#plinkoHistory");
  const balanceEl = root.querySelector("#plinkoBalance");

  let betControl = new BetControl(root.querySelector("#plinkoBetBox"), {
    initial: 100,
    onChange: () => updateControls(),
  });

  const history = [];
  let geo = { W: 0, H: 0 };

  /* ------------------------------------------------------------ математика */

  function binom(n, k) {
    let result = 1;
    for (let i = 1; i <= k; i += 1) result = (result * (n - k + i)) / i;
    return result;
  }

  function tableRtp(t) {
    const n = t.length - 1;
    let sum = 0;
    for (let k = 0; k <= n; k += 1) {
      sum += (binom(n, k) / 2 ** n) * t[k];
    }
    return sum * 100;
  }

  function bucketColor(mult) {
    const min = Math.min(...table);
    const max = Math.max(...table);
    const t = max > min ? (Math.log(mult) - Math.log(min)) / (Math.log(max) - Math.log(min)) : 0;
    const hue = 2 + t * 46;
    return `hsl(${hue} 92% ${52 - t * 4}%)`;
  }

  /* ------------------------------------------------------------ canvas */

  function layout() {
    const rect = board.getBoundingClientRect();
    const W = Math.max(260, rect.width - 20);
    const H = Math.max(420, Math.min(600, W * 1.02));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.style.width = "100%";
    canvas.style.height = `${H}px`;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const padX = Math.max(12, W * 0.035);
    const padTop = 44;
    const padBottom = 66;
    const bucketW = (W - padX * 2) / (rows + 1);
    const pegTop = padTop;
    const pegBottom = H - padBottom - 26;
    const rowH = (pegBottom - pegTop) / Math.max(1, rows);
    geo = {
      W,
      H,
      padX,
      padTop,
      padBottom,
      bucketW,
      pegTop,
      pegBottom,
      rowH,
      cx: W / 2,
      bucketY: H - padBottom + 4,
      bucketH: 40,
    };
  }

  function drawPeg(x, y, radius = 3) {
    ctx.beginPath();
    ctx.arc(x, y, radius + 2.4, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(120,132,160,.16)";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = "#aab3c8";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x - radius * 0.3, y - radius * 0.35, radius * 0.38, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,.9)";
    ctx.fill();
  }

  function roundedRect(x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(x, y, w, h, radius);
      return;
    }
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function drawStatic(now) {
    const { W, H, padX, bucketW, pegTop, rowH, cx, bucketY, bucketH } = geo;
    ctx.clearRect(0, 0, W, H);

    // мягкое свечение сверху
    const glow = ctx.createRadialGradient(cx, 20, 10, cx, 20, W * 0.62);
    glow.addColorStop(0, "rgba(255,177,0,.16)");
    glow.addColorStop(1, "rgba(255,177,0,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H * 0.7);

    // сетка пегов
    for (let r = 0; r < rows; r += 1) {
      const count = r + 3;
      const y = pegTop + r * rowH;
      const start = cx - ((count - 1) * bucketW) / 2;
      for (let i = 0; i < count; i += 1) {
        drawPeg(start + i * bucketW, y, W < 420 ? 2.4 : 3);
      }
    }

    // корзины
    const fontSize = Math.max(8, Math.min(12, bucketW * 0.24));
    for (let k = 0; k <= rows; k += 1) {
      const x = padX + k * bucketW + 2.5;
      const w = bucketW - 5;
      let scale = 1;
      let glowAlpha = 0;
      if (flashBucket === k) {
        const age = (now - flashAt) / 700;
        if (age < 1) {
          scale = 1 + Math.sin(Math.min(1, age) * Math.PI) * 0.12;
          glowAlpha = 1 - age;
        } else {
          flashBucket = null;
        }
      }
      const cxBucket = x + w / 2;
      const cyBucket = bucketY + bucketH / 2;
      ctx.save();
      ctx.translate(cxBucket, cyBucket);
      ctx.scale(scale, scale);
      ctx.translate(-cxBucket, -cyBucket);
      if (glowAlpha > 0) {
        ctx.shadowColor = `rgba(255,200,40,${glowAlpha})`;
        ctx.shadowBlur = 24;
      }
      const grad = ctx.createLinearGradient(0, bucketY, 0, bucketY + bucketH);
      const base = bucketColor(table[k]);
      grad.addColorStop(0, base);
      grad.addColorStop(1, base);
      roundedRect(x, bucketY, w, bucketH, 8);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "rgba(255,255,255,.5)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = "#241800";
      ctx.font = `800 ${fontSize}px Manrope, system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`×${table[k]}`, cxBucket, cyBucket + 1);
      ctx.restore();
    }

    // след шарика
    if (trail.length > 1) {
      for (let i = 0; i < trail.length; i += 1) {
        const p = trail[i];
        const alpha = (i / trail.length) * 0.35;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,150,0,${alpha})`;
        ctx.fill();
      }
    }

    // шарик
    if (ball) {
      ctx.save();
      ctx.shadowColor = "rgba(255,140,0,.55)";
      ctx.shadowBlur = 16;
      const bg = ctx.createRadialGradient(ball.x - 2.5, ball.y - 3, 1, ball.x, ball.y, 8);
      bg.addColorStop(0, "#fff7cf");
      bg.addColorStop(0.45, "#ffc42e");
      bg.addColorStop(1, "#ff8a00");
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, 7, 0, Math.PI * 2);
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.restore();
    }
  }

  let rafId = null;
  function loop(now) {
    drawStatic(now);
    rafId = requestAnimationFrame(loop);
  }

  function updateControls() {
    const balance = store.me?.balance_cents || 0;
    dropBtn.disabled = busy || balance < betControl.cents;
    dropBtn.title = balance < betControl.cents ? "Недостаточно средств" : "Бросить шарик";
  }

  function updatePanel() {
    table = tables[String(rows)][risk];
    maxMultEl.textContent = `×${Math.max(...table)}`;
    rtpEl.textContent = `${tableRtp(table).toFixed(2)}%`;
    rowsVal.textContent = String(rows);
    root.querySelectorAll("[data-risk]").forEach((el) => {
      el.classList.toggle("active", el.dataset.risk === risk);
    });
    updateControls();
  }

  function setBusy(value) {
    busy = value;
    betControl.setDisabled(value);
    rowsRange.disabled = value;
    root.querySelectorAll("[data-risk]").forEach((el) => {
      el.disabled = value;
    });
    updateControls();
  }

  function animate(path, bucket) {
    return new Promise((resolve) => {
      const { cx, pegTop, rowH, bucketW, bucketY } = geo;
      const points = [{ x: cx, y: pegTop - 30 }];
      let rights = 0;
      let lefts = 0;
      path.forEach((p, r) => {
        if (p === 1) rights += 1;
        else lefts += 1;
        points.push({ x: cx + ((rights - lefts) * bucketW) / 2, y: pegTop + r * rowH });
      });
      points.push({ x: cx + (bucket - rows / 2) * bucketW, y: bucketY - 4 });

      const segLen = 85;
      const total = (points.length - 1) * segLen;
      const started = performance.now();
      trail = [];
      ball = points[0];
      let lastIdx = -1;

      const step = (now) => {
        const elapsed = now - started;
        const idx = Math.min(points.length - 2, Math.floor(elapsed / segLen));
        if (idx !== lastIdx) {
          lastIdx = idx;
          play("peg");
        }
        const t = Math.max(0, Math.min(1, (elapsed - idx * segLen) / segLen));
        const a = points[idx];
        const b = points[idx + 1];
        const ease = t * t * (3 - 2 * t);
        ball = {
          x: a.x + (b.x - a.x) * ease,
          y: a.y + (b.y - a.y) * (t * 0.72 + t * t * 0.28),
        };
        trail.push({ ...ball });
        if (trail.length > 9) trail.shift();

        if (elapsed >= total) {
          ball = null;
          trail = [];
          flashBucket = bucket;
          flashAt = performance.now();
          resolve();
        } else {
          requestAnimationFrame(step);
        }
      };
      requestAnimationFrame(step);
    });
  }

  function showResult(res) {
    lastEl.className = `plinko-last ${res.multiplier >= 1 ? "win" : "lose"}`;
    lastEl.innerHTML = `<b>×${res.multiplier}</b><span>${res.payout_cents > 0 ? `выигрыш ${fmt(res.payout_cents)}` : "без выигрыша"}</span>`;
  }

  function addHistory(mult) {
    history.unshift(mult);
    if (history.length > 18) history.pop();
    historyEl.innerHTML = history
      .map((m) => {
        const cls = m >= 5 ? "high" : m >= 1 ? "mid" : "low";
        return `<span class="chip history-chip ${cls}">×${m}</span>`;
      })
      .join("");
  }

  async function drop() {
    if (busy) return;
    const bet = betControl.cents;
    if ((store.me?.balance_cents || 0) < bet) {
      toast("Недостаточно средств — заработай в кликере", "error");
      return;
    }
    lastEl.className = "plinko-last";
    lastEl.textContent = "Шарик в игре…";
    play("drop");
    setBusy(true);
    try {
      const res = await api.post("/plinko/drop", {
        amount_cents: bet,
        rows,
        risk,
      });
      await animate(res.path, res.bucket);
      showResult(res);
      addHistory(res.multiplier);
      const mult = Number(res.multiplier) || 0;
      haptic(res.payout_cents >= bet ? "success" : "light");
      play(res.payout_cents >= bet ? (mult >= 5 ? "bigwin" : "win") : res.payout_cents > 0 ? "coin" : "lose");
      if (res.payout_cents >= bet) {
        showGameResult({
          kind: "win",
          kicker: winKicker(mult),
          amount: fmt(res.payout_cents),
          sub: `×${mult} от ставки`,
        });
      } else if (res.payout_cents > 0) {
        showGameResult({
          kind: "lose",
          kicker: "Не отбил ставку",
          amount: `−${fmt(bet - res.payout_cents)}`,
          sub: `×${mult} · возврат ${fmt(res.payout_cents)}`,
        });
      } else {
        showGameResult({
          kind: "lose",
          kicker: "Мимо",
          amount: `−${fmt(bet)}`,
          sub: `Шарик упал в ×${mult}`,
        });
      }
    } catch (err) {
      toast(err.message, "error");
      lastEl.className = "plinko-last lose";
      lastEl.textContent = "Бросок не прошёл";
    } finally {
      setBusy(false);
      updateControls();
    }
  }

  /* ------------------------------------------------------------ события */

  root.querySelectorAll("[data-risk]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (busy) return;
      risk = btn.dataset.risk;
      updatePanel();
      layout();
    });
  });

  rowsRange.addEventListener("input", () => {
    if (busy) return;
    rows = ROW_OPTIONS[Number(rowsRange.value)];
    updatePanel();
    layout();
  });

  dropBtn.addEventListener("click", drop);

  const unsubscribe = onMe((me) => {
    if (balanceEl) balanceEl.textContent = fmt(me.balance_cents);
    updateControls();
  });

  let resizeTimer = null;
  const ro = new ResizeObserver(() => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => layout(), 80);
  });
  ro.observe(board);

  updatePanel();
  layout();
  rafId = requestAnimationFrame(loop);

  return () => {
    unsubscribe();
    ro.disconnect();
    clearTimeout(resizeTimer);
    if (rafId) cancelAnimationFrame(rafId);
  };
}
