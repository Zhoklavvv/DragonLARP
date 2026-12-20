/* Рулетка: 15 секторов, ставки на цвет или число. */

import { api, fmt, haptic, onMe, store } from "../api.js?v=20261217k";
import { BetControl } from "../components.js?v=20261217k";
import { play } from "../sound.js?v=20261217k";
import { icon, showGameResult, toast, winKicker } from "../ui.js?v=20261217k";

const FALLBACK_WHEEL = [0, 1, 8, 2, 9, 3, 10, 4, 11, 5, 12, 6, 13, 7, 14];
const SPIN_MS = 4400;

function colorOf(number) {
  if (number === 0) return "green";
  return number <= 7 ? "red" : "black";
}

function colorName(color) {
  return color === "red" ? "красное" : color === "black" ? "чёрное" : "зеро";
}

export async function render(root) {
  let config = null;
  try {
    config = await api.get("/roulette/state");
  } catch {
    config = null;
  }

  const wheel = config?.wheel || store.games?.roulette?.wheel || FALLBACK_WHEEL;
  const colorMult = config?.color_multiplier || store.games?.roulette?.color_multiplier || 2.08;
  const numberMult = config?.number_multiplier || store.games?.roulette?.number_multiplier || 14.55;
  const seg = 360 / wheel.length;

  let betType = "red";
  let betNumber = null;
  let history = config?.history || [];
  let busy = false;
  let spinning = false;
  let rotation = 0;
  let spinTimer = null;
  let lastBet = 0;
  let disposed = false;

  const point = (radius, deg) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return [100 + radius * Math.cos(rad), 100 + radius * Math.sin(rad)];
  };

  function wheelSvg() {
    const sectors = wheel
      .map((number, index) => {
        const color = colorOf(number);
        const a0 = index * seg - seg / 2;
        const a1 = a0 + seg;
        const [x0, y0] = point(97, a0);
        const [x1, y1] = point(97, a1);
        const fill = color === "green" ? "#12a150" : color === "red" ? "#d81e3f" : "#252b40";
        return `<g class="roulette-sector" data-sector="${index}">
          <path d="M100 100 L${x0.toFixed(2)} ${y0.toFixed(2)} A97 97 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)} Z"
                fill="${fill}" stroke="#070c18" stroke-width="1.3"/>
          <g transform="rotate(${(index * seg).toFixed(3)} 100 100)">
            <text x="100" y="35" text-anchor="middle" dominant-baseline="middle"
                  font-size="12.5" font-weight="800" fill="#ffffff">${number}</text>
          </g>
        </g>`;
      })
      .join("");
    return `<svg viewBox="0 0 200 200" role="img" aria-label="Колесо рулетки, 15 секторов">
      <circle cx="100" cy="100" r="98" fill="#0a1020" stroke="rgba(120,150,255,.35)" stroke-width="1.5"/>
      ${sectors}
      <circle cx="100" cy="100" r="97" fill="none" stroke="rgba(9,14,28,.9)" stroke-width="2.5"/>
    </svg>`;
  }

  function renderHistory() {
    const box = root.querySelector("#rouletteHistory");
    if (!box) return;
    if (!history.length) {
      box.innerHTML = `<span class="roulette-history-empty">История появится после первого спина</span>`;
      return;
    }
    box.innerHTML = history
      .slice(-12)
      .reverse()
      .map((item) => `<span class="roulette-chip ${item.color}">${item.sector}</span>`)
      .join("");
  }

  root.innerHTML = `
    <div class="game-shell roulette-shell">
      <div class="game-head">
        <a class="icon-btn" href="#/home" aria-label="На главную">${icon("back")}</a>
        <div class="game-cover-mini theme-roulette"><span>🎯</span></div>
        <div class="game-title">
          <h1>Рулетка</h1>
          <p>Dragon Original · 15 секторов · RTP 97% · цвет ×${Number(colorMult).toFixed(2)}</p>
        </div>
        <div class="game-balance"><span>Баланс</span><b id="rouletteBalance">${fmt(store.me.balance_cents)}</b></div>
      </div>

      <div class="game-layout originals-layout roulette-layout">
        <section class="roulette-stage">
          <div class="roulette-history" id="rouletteHistory" aria-label="История секторов"></div>
          <div class="roulette-wheel-wrap">
            <div class="roulette-orbit" aria-hidden="true"></div>
            <div class="roulette-pointer" aria-hidden="true"></div>
            <div class="roulette-rotor" id="rouletteRotor">${wheelSvg()}</div>
            <div class="roulette-hub">
              <span>Сектор</span>
              <b id="rouletteHub">—</b>
            </div>
          </div>
          <div class="roulette-stage-note" id="rouletteNote">Ставка: красное · выплата ×${Number(colorMult).toFixed(2)}</div>
        </section>

        <aside class="card bet-panel roulette-panel">
          <div class="panel-title">Ставка</div>
          <div id="rouletteBetBox"></div>

          <div class="panel-title">Цвет</div>
          <div class="roulette-colors">
            <button class="roulette-color red" type="button" data-color="red">
              <span>Красное</span><b>×${Number(colorMult).toFixed(2)}</b>
            </button>
            <button class="roulette-color black" type="button" data-color="black">
              <span>Чёрное</span><b>×${Number(colorMult).toFixed(2)}</b>
            </button>
          </div>

          <div class="panel-title panel-title-row">Число <span class="optional">×${Number(numberMult).toFixed(2)}</span></div>
          <div class="roulette-numbers" id="rouletteNumbers">
            ${wheel
              .slice()
              .sort((a, b) => a - b)
              .map(
                (number) =>
                  `<button type="button" class="roulette-num ${colorOf(number)}" data-number="${number}">${number}</button>`,
              )
              .join("")}
          </div>

          <button class="btn btn-primary btn-block btn-lg" id="rouletteSpinBtn" type="button">Крутить колесо</button>
          <p class="panel-note">Красное и чёрное платят ×${Number(colorMult).toFixed(2)}, точное число — ×${Number(numberMult).toFixed(2)}. Зеро выигрывает только по ставке на число 0.</p>
        </aside>
      </div>
    </div>`;

  const rotor = root.querySelector("#rouletteRotor");
  const hub = root.querySelector("#rouletteHub");
  const note = root.querySelector("#rouletteNote");
  const historyBox = root.querySelector("#rouletteHistory");
  const numbersBox = root.querySelector("#rouletteNumbers");
  const spinBtn = root.querySelector("#rouletteSpinBtn");
  const balanceEl = root.querySelector("#rouletteBalance");

  const betControl = new BetControl(root.querySelector("#rouletteBetBox"), {
    initial: 100,
  });

  renderHistory();

  function betLabel() {
    if (betType === "red") return `красное ×${Number(colorMult).toFixed(2)}`;
    if (betType === "black") return `чёрное ×${Number(colorMult).toFixed(2)}`;
    return `число ${betNumber} ×${Number(numberMult).toFixed(2)}`;
  }

  function updateUI() {
    const disabled = busy || spinning;
    betControl.setDisabled(disabled);
    root.querySelectorAll("[data-color]").forEach((btn) => {
      btn.disabled = disabled;
      btn.classList.toggle("active", btn.dataset.color === betType);
    });
    numbersBox.querySelectorAll("[data-number]").forEach((btn) => {
      btn.disabled = disabled;
      btn.classList.toggle(
        "active",
        betType === "number" && Number(btn.dataset.number) === betNumber,
      );
    });
    spinBtn.disabled = disabled;
    spinBtn.textContent = spinning ? "Колесо крутится…" : busy ? "Принимаем ставку…" : "Крутить колесо";
    note.textContent = `Ставка: ${betLabel()}`;
  }

  function setColor(color) {
    if (busy || spinning) return;
    betType = color;
    betNumber = null;
    haptic("light");
    updateUI();
  }

  function selectNumber(number) {
    if (busy || spinning) return;
    betType = "number";
    betNumber = number;
    haptic("light");
    updateUI();
  }

  async function spin() {
    if (busy || spinning) return;
    if ((store.me?.balance_cents || 0) < betControl.cents) {
      toast("Недостаточно средств — заработай в кликере", "error");
      return;
    }
    busy = true;
    lastBet = betControl.cents;
    updateUI();
    root.querySelectorAll(".roulette-sector.hit").forEach((el) => el.classList.remove("hit"));
    try {
      const res = await api.post("/roulette/spin", {
        amount_cents: lastBet,
        bet_type: betType,
        number: betType === "number" ? betNumber : null,
      });
      busy = false;
      spinning = true;
      updateUI();
      haptic("light");

      const targetMod = (360 - res.index * seg) % 360;
      const currentMod = ((rotation % 360) + 360) % 360;
      const delta = (targetMod - currentMod + 360) % 360;
      rotation += 5 * 360 + delta;
      rotor.style.transition = `transform ${SPIN_MS}ms cubic-bezier(.12,.78,.18,1)`;
      rotor.style.transform = `rotate(${rotation}deg)`;
      play("wheel");

      spinTimer = setTimeout(() => {
        if (disposed) return;
        spinning = false;
        hub.textContent = String(res.sector);
        hub.dataset.color = res.color;
        history = res.history || history;
        renderHistory();
        const sectorEl = rotor.querySelector(`[data-sector="${res.index}"]`);
        sectorEl?.classList.add("hit");
        updateUI();
        if (res.win) {
          haptic("success");
          play(Number(res.multiplier) >= 10 ? "bigwin" : "win");
          showGameResult({
            kind: "win",
            kicker: winKicker(res.multiplier),
            amount: fmt(res.payout_cents),
            sub: `Сектор ${res.sector} · ${colorName(res.color)}`,
          });
        } else {
          haptic("error");
          play("lose");
          showGameResult({
            kind: "lose",
            kicker: "Не повезло",
            amount: `−${fmt(lastBet)}`,
            sub: `Выпало ${res.sector} · ${colorName(res.color)}`,
          });
        }
      }, SPIN_MS + 80);
    } catch (err) {
      toast(err.message, "error");
      busy = false;
      updateUI();
    }
  }

  root.querySelectorAll("[data-color]").forEach((btn) => {
    btn.addEventListener("click", () => setColor(btn.dataset.color));
  });
  numbersBox.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-number]");
    if (btn && !btn.disabled) selectNumber(Number(btn.dataset.number));
  });
  spinBtn.addEventListener("click", spin);

  const unsubscribe = onMe((me) => {
    if (balanceEl) balanceEl.textContent = fmt(me.balance_cents);
    updateUI();
  });

  updateUI();

  return () => {
    disposed = true;
    clearTimeout(spinTimer);
    unsubscribe();
  };
}
