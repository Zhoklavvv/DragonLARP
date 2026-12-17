/* Монетка: орёл или решка, выплата ×1.94. */

import { api, fmt, haptic, onMe, store } from "../api.js?v=20261217d";
import { BetControl } from "../components.js?v=20261217d";
import { play } from "../sound.js?v=20261217d";
import { icon, showGameResult, toast } from "../ui.js?v=20261217d";

const FLIP_MS = 2400;

function sideName(side) {
  return side === "tails" ? "решка" : "орёл";
}

export async function render(root) {
  let config = null;
  try {
    config = await api.get("/coinflip/state");
  } catch {
    config = null;
  }

  const payout = config?.multiplier || store.games?.coinflip?.multiplier || 1.94;
  let history = config?.history || [];
  let side = "heads";
  let busy = false;
  let coinRot = 0;
  let flipTimer = null;
  let disposed = false;

  root.innerHTML = `
    <div class="game-shell coin-shell">
      <div class="game-head">
        <a class="icon-btn" href="#/home" aria-label="На главную">${icon("back")}</a>
        <div class="game-cover-mini theme-coinflip"><span>🪙</span></div>
        <div class="game-title">
          <h1>Монетка</h1>
          <p>Dragon Original · орёл или решка · RTP 97% · ×${Number(payout).toFixed(2)}</p>
        </div>
        <div class="game-balance"><span>Баланс</span><b id="coinBalance">${fmt(store.me.balance_cents)}</b></div>
      </div>

      <div class="game-layout originals-layout coin-layout">
        <section class="coin-stage">
          <div class="coin-history" id="coinHistory" aria-label="История бросков"></div>
          <div class="coin-scene" id="coinScene">
            <div class="coin" id="coin">
              <div class="coin-face coin-front">
                <span class="coin-emblem">🐉</span>
                <b>ОРЁЛ</b>
              </div>
              <div class="coin-face coin-back">
                <span class="coin-emblem">🪙</span>
                <b>РЕШКА</b>
              </div>
            </div>
            <div class="coin-shadow" aria-hidden="true"></div>
          </div>
          <div class="coin-status" id="coinStatus">Выбери сторону и подбрось монету</div>
        </section>

        <aside class="card bet-panel coin-panel">
          <div class="panel-title">Ставка</div>
          <div id="coinBetBox"></div>

          <div class="panel-title">Сторона</div>
          <div class="coin-sides">
            <button class="coin-side active" type="button" data-side="heads">
              <span>🐉</span><b>Орёл</b><small>×${Number(payout).toFixed(2)}</small>
            </button>
            <button class="coin-side" type="button" data-side="tails">
              <span>🪙</span><b>Решка</b><small>×${Number(payout).toFixed(2)}</small>
            </button>
          </div>

          <div class="coin-stats">
            <div><span>Шанс</span><b>50%</b></div>
            <div><span>Выплата</span><b>×${Number(payout).toFixed(2)}</b></div>
            <div><span>RTP</span><b>97%</b></div>
          </div>

          <button class="btn btn-primary btn-block btn-lg" id="coinFlipBtn" type="button">Подбросить</button>
          <p class="panel-note">Монетка честная: орёл и решка равновероятны. При угадывании ставка умножается на ${Number(payout).toFixed(2)} — это 97% возврата в среднем.</p>
        </aside>
      </div>
    </div>`;

  const coin = root.querySelector("#coin");
  const scene = root.querySelector("#coinScene");
  const historyBox = root.querySelector("#coinHistory");
  const statusEl = root.querySelector("#coinStatus");
  const flipBtn = root.querySelector("#coinFlipBtn");
  const balanceEl = root.querySelector("#coinBalance");

  const betControl = new BetControl(root.querySelector("#coinBetBox"), {
    initial: 100,
  });

  function renderHistory() {
    if (!history.length) {
      historyBox.innerHTML = `<span class="coin-history-empty">Пока ни одного броска</span>`;
      return;
    }
    historyBox.innerHTML = history
      .slice(-12)
      .reverse()
      .map(
        (item) =>
          `<span class="coin-chip ${item}">${item === "heads" ? "🐉 орёл" : "🪙 решка"}</span>`,
      )
      .join("");
  }

  function updateUI() {
    betControl.setDisabled(busy);
    root.querySelectorAll("[data-side]").forEach((btn) => {
      btn.disabled = busy;
      btn.classList.toggle("active", btn.dataset.side === side);
    });
    flipBtn.disabled = busy;
    flipBtn.textContent = busy ? "Монета в воздухе…" : "Подбросить";
  }

  function chooseSide(next) {
    if (busy) return;
    side = next;
    haptic("light");
    updateUI();
  }

  async function flip() {
    if (busy) return;
    if ((store.me?.balance_cents || 0) < betControl.cents) {
      toast("Недостаточно средств — заработай в кликере", "error");
      return;
    }
    busy = true;
    const bet = betControl.cents;
    updateUI();
    try {
      const res = await api.post("/coinflip/flip", {
        amount_cents: bet,
        side,
      });

      const targetParity = res.result === "tails" ? 1 : 0;
      let half = Math.ceil(coinRot / 180) + 6;
      if (half % 2 !== targetParity) half += 1;
      coinRot = half * 180;
      scene.classList.remove("flipping");
      void scene.offsetWidth;
      scene.classList.add("flipping");
      coin.style.transform = `rotateX(${coinRot}deg)`;
      statusEl.textContent = "Монета в воздухе…";
      play("coinFlip");

      flipTimer = setTimeout(() => {
        if (disposed) return;
        scene.classList.remove("flipping");
        statusEl.textContent =
          res.result === "heads" ? "Выпал орёл" : "Выпала решка";
        history = res.history || history;
        renderHistory();
        busy = false;
        updateUI();
        if (res.win) {
          haptic("success");
          play("win");
          showGameResult({
            kind: "win",
            kicker: "Выигрыш",
            amount: fmt(res.payout_cents),
            sub: `${sideName(res.result)} · ×${Number(res.multiplier).toFixed(2)}`,
          });
        } else {
          haptic("error");
          play("lose");
          showGameResult({
            kind: "lose",
            kicker: "Мимо",
            amount: `−${fmt(bet)}`,
            sub: `Выпала ${sideName(res.result)}`,
          });
        }
      }, FLIP_MS + 80);
    } catch (err) {
      toast(err.message, "error");
      busy = false;
      updateUI();
    }
  }

  root.querySelectorAll("[data-side]").forEach((btn) => {
    btn.addEventListener("click", () => chooseSide(btn.dataset.side));
  });
  flipBtn.addEventListener("click", flip);

  const unsubscribe = onMe((me) => {
    if (balanceEl) balanceEl.textContent = fmt(me.balance_cents);
    updateUI();
  });

  renderHistory();
  updateUI();

  return () => {
    disposed = true;
    clearTimeout(flipTimer);
    unsubscribe();
  };
}
