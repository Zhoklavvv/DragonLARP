/* Напёрстки: 3, 5 или 8 чаш, шарик под одной, ставка и выбор чаши. */

import { api, fmt, haptic, onMe, store } from "../api.js?v=20261217e";
import { BetControl } from "../components.js?v=20261217e";
import { play } from "../sound.js?v=20261217e";
import { hideGameResult, icon, showGameResult, toast, winKicker } from "../ui.js?v=20261217e";

const FALLBACK_OPTIONS = [
  { cups: 3, multiplier: 2.91, chance: 1 / 3 },
  { cups: 5, multiplier: 4.85, chance: 1 / 5 },
  { cups: 8, multiplier: 7.76, chance: 1 / 8 },
];

const SHUFFLE_MS = 1700;
const RESULT_DELAY = 900;

function percent(chance) {
  return `${Number((chance * 100).toFixed(1))}%`;
}

export async function render(root) {
  let game = null;
  try {
    game = (await api.get("/shells/active")).game;
  } catch {
    game = null;
  }

  const catalog = store.games?.shells;
  const options = (catalog?.options?.length ? catalog.options : FALLBACK_OPTIONS)
    .map((item) => ({
      cups: Number(item.cups),
      multiplier: Number(item.multiplier),
      chance: Number(item.chance) || 1 / Number(item.cups),
    }))
    .sort((a, b) => a.cups - b.cups);

  const optionFor = (cups) =>
    options.find((item) => item.cups === cups) ||
    FALLBACK_OPTIONS.find((item) => item.cups === cups) ||
    options[0];

  let cups = game?.cups || 5;
  let phase = game ? (game.status === "active" ? "picking" : "done") : "idle";
  let busy = false;
  let disposed = false;
  let shuffleTimer = null;
  let resultTimer = null;

  root.innerHTML = `
    <div class="game-shell shells-shell">
      <div class="game-head">
        <a class="icon-btn" href="#/home" aria-label="На главную">${icon("back")}</a>
        <div class="game-cover-mini theme-shells"><span>🏺</span></div>
        <div class="game-title">
          <h1>Напёрстки</h1>
          <p>Dragon Original · 3 / 5 / 8 чаш · RTP 97%</p>
        </div>
        <div class="game-balance"><span>Баланс</span><b id="shellsBalance">${fmt(store.me.balance_cents)}</b></div>
      </div>

      <div class="game-layout originals-layout shells-layout">
        <section class="shells-stage">
          <div class="shells-stage-top">
            <div class="shells-stat">
              <span>Чаши</span>
              <b id="shellsCupsStat">${cups}</b>
            </div>
            <div class="shells-stat shells-goal">
              <span id="shellsPrizeLabel">Можно выиграть</span>
              <b id="shellsPrize">—</b>
            </div>
            <div class="shells-stat">
              <span>Ставка</span>
              <b id="shellsBetStat">—</b>
            </div>
          </div>
          <div class="shells-status" id="shellsStatus">Выбери количество чаш и ставку</div>
          <div class="shells-table">
            <div class="shells-row" id="shellsRow" style="--cups: ${cups}"></div>
          </div>
          <div class="shells-legend">
            <span>🏺 чаша</span>
            <span>⚪ шарик</span>
            <span>${icon("bolt", 13)} выбери одну из ${cups}</span>
          </div>
        </section>

        <aside class="card bet-panel shells-panel">
          <div class="panel-title">Ставка</div>
          <div id="shellsBetBox"></div>

          <div class="panel-title panel-title-row">Чаши <span id="shellsCupsVal">${cups}</span></div>
          <div class="shells-counts" id="shellsCounts">
            ${options
              .map(
                (item) => `<button type="button" class="shells-count-btn${
                  item.cups === cups ? " active" : ""
                }" data-cups="${item.cups}">
                  <span>${item.cups}</span>
                  <b>×${item.multiplier.toFixed(2)}</b>
                  <small>${percent(item.chance)}</small>
                </button>`,
              )
              .join("")}
          </div>

          <div class="shells-stats">
            <div><span>Шанс</span><b id="shellsChance">—</b></div>
            <div><span>Множитель</span><b id="shellsMult">—</b></div>
            <div><span>RTP</span><b>97%</b></div>
          </div>

          <button class="btn btn-primary btn-block btn-lg" id="shellsAction" type="button">Играть</button>
          <p class="panel-note">Ставка списывается сразу, шарик прячется под случайной чашей. После перемешивания выбери чашу: угадал — ставка возвращается с множителем, нет — сгорает. Множитель тем выше, чем больше чаш.</p>
        </aside>
      </div>
    </div>`;

  const rowEl = root.querySelector("#shellsRow");
  const statusEl = root.querySelector("#shellsStatus");
  const cupsStatEl = root.querySelector("#shellsCupsStat");
  const prizeEl = root.querySelector("#shellsPrize");
  const prizeLabelEl = root.querySelector("#shellsPrizeLabel");
  const betStatEl = root.querySelector("#shellsBetStat");
  const cupsValEl = root.querySelector("#shellsCupsVal");
  const countsEl = root.querySelector("#shellsCounts");
  const chanceEl = root.querySelector("#shellsChance");
  const multEl = root.querySelector("#shellsMult");
  const actionBtn = root.querySelector("#shellsAction");
  const balanceEl = root.querySelector("#shellsBalance");

  const betControl = new BetControl(root.querySelector("#shellsBetBox"), {
    initial: 100,
    onChange: () => updateUI(),
  });

  const revealed = () => Boolean(game) && game.status !== "active";
  const option = () => optionFor(cups);
  const pickable = () => phase === "picking" && !busy && game?.status === "active";

  function statusText() {
    if (busy) return "Смотрим, где шарик…";
    if (phase === "shuffling") return "Чаши перемешиваются…";
    if (phase === "picking") {
      return game && game.status === "active" && !game.picked_cup
        ? "Шарик спрятан — выбери чашу"
        : "Шарик спрятан — выбери чашу";
    }
    if (revealed() && game) {
      const cup = Number(game.winning_cup) + 1;
      return game.won
        ? `Шарик был под чашей ${cup} — угадал!`
        : `Шарик был под чашей ${cup} — мимо`;
    }
    return "Выбери количество чаш и ставку";
  }

  function cupClass(index) {
    const classes = ["shell-cup"];
    if (revealed()) {
      const isPicked = game.picked_cup === index;
      const isWinning = game.winning_cup === index;
      if (isPicked) classes.push("is-picked");
      if (isWinning) classes.push("is-winning");
      if (isPicked || isWinning) classes.push("is-lifted");
      if (!isPicked && !isWinning) classes.push("is-dim");
    }
    return classes.join(" ");
  }

  function paintRow() {
    const count = game?.cups || cups;
    rowEl.style.setProperty("--cups", String(count));
    rowEl.classList.toggle("is-pickable", pickable());

    const shuffling = phase === "shuffling";
    let html = "";
    for (let i = 0; i < count; i += 1) {
      const showBall = revealed() && game.winning_cup === i;
      const style = shuffling
        ? ` style="--sd:${(Math.random() * 0.22).toFixed(3)}s;--dx:${(8 + Math.random() * 14).toFixed(
            1,
          )}px;--dy:${(6 + Math.random() * 12).toFixed(1)}px;--rot:${(4 + Math.random() * 7).toFixed(
            1,
          )}deg"`
        : "";
      html += `
        <button type="button" class="${cupClass(i)}${shuffling ? " is-shuffling" : ""}" data-cup="${i}"
          ${pickable() ? "" : "disabled"} aria-label="Чаша ${i + 1}"${style}>
          <span class="shell-cup-stage">
            <span class="shell-ball${showBall ? " is-shown" : ""}" aria-hidden="true"></span>
            <span class="shell-cup-body">
              <span class="shell-cup-shape" aria-hidden="true"></span>
            </span>
          </span>
          <span class="shell-cup-num">${i + 1}</span>
        </button>`;
    }
    rowEl.innerHTML = html;
  }

  function updateUI() {
    const active = phase !== "idle";
    const current = option();
    const bet = betControl.cents;
    const prize = game?.status === "active" ? game.potential_payout_cents : Math.round(bet * current.multiplier);

    betControl.setDisabled(active || busy);
    countsEl.querySelectorAll("[data-cups]").forEach((el) => {
      el.disabled = active || busy;
      el.classList.toggle("active", Number(el.dataset.cups) === cups);
    });

    cupsStatEl.textContent = String(game?.cups || cups);
    cupsValEl.textContent = String(game?.cups || cups);
    prizeLabelEl.textContent = phase === "done" ? "Выигрыш" : "Можно выиграть";
    prizeEl.textContent = fmt(
      revealed() && game.won ? game.payout_cents : revealed() && game ? 0 : prize,
    );
    betStatEl.textContent = fmt(game?.bet_cents ?? bet);
    chanceEl.textContent = percent(1 / (game?.cups || cups));
    multEl.textContent = `×${Number(current.multiplier).toFixed(2)}`;
    statusEl.textContent = statusText();

    actionBtn.classList.toggle("btn-restart", phase === "done");
    if (busy) {
      actionBtn.textContent = phase === "done" ? "Смотрим…" : "Смотрим…";
      actionBtn.disabled = true;
    } else if (phase === "shuffling") {
      actionBtn.textContent = "Перемешиваем…";
      actionBtn.disabled = true;
    } else if (phase === "picking") {
      actionBtn.textContent = "Выбери чашу на столе";
      actionBtn.disabled = true;
    } else if (phase === "done") {
      actionBtn.textContent = "Заново";
      actionBtn.disabled = false;
    } else {
      actionBtn.textContent = `Играть · ×${Number(current.multiplier).toFixed(2)}`;
      actionBtn.disabled = (store.me?.balance_cents || 0) < bet;
    }

    paintRow();
  }

  function clearTimers() {
    clearTimeout(shuffleTimer);
    clearTimeout(resultTimer);
  }

  function reset() {
    clearTimers();
    hideGameResult();
    game = null;
    phase = "idle";
    busy = false;
    updateUI();
  }

  function chooseCups(next) {
    if (phase !== "idle" || busy) return;
    cups = next;
    play("click");
    haptic("light");
    updateUI();
  }

  async function startGame() {
    if (busy || phase !== "idle") return;
    if ((store.me?.balance_cents || 0) < betControl.cents) {
      toast("Недостаточно средств — заработай в кликере", "error");
      return;
    }
    busy = true;
    updateUI();
    try {
      const res = await api.post("/shells/start", {
        amount_cents: betControl.cents,
        cups,
      });
      game = res.game;
      phase = "shuffling";
      play("coinFlip");
      haptic("light");
      clearTimeout(shuffleTimer);
      shuffleTimer = setTimeout(() => {
        if (disposed) return;
        phase = "picking";
        play("click");
        updateUI();
      }, SHUFFLE_MS);
    } catch (err) {
      toast(err.message, "error");
      phase = game?.status === "active" ? "picking" : "idle";
    } finally {
      busy = false;
      updateUI();
    }
  }

  async function pickCup(index) {
    if (!pickable()) return;
    busy = true;
    play("coin");
    updateUI();
    try {
      const res = await api.post("/shells/pick", { game_id: game.id, cup: index });
      game = res.game;
      phase = "done";
      if (game.won) {
        haptic("success");
        play(Number(game.multiplier) >= 5 ? "bigwin" : "win");
      } else {
        haptic("error");
        play("lose");
      }
      clearTimeout(resultTimer);
      resultTimer = setTimeout(() => {
        if (disposed || !game) return;
        if (game.won) {
          showGameResult({
            kind: "win",
            kicker: winKicker(game.multiplier),
            amount: fmt(game.payout_cents),
            sub: `Чаша ${game.picked_cup + 1} · ×${Number(game.multiplier).toFixed(2)} · ${game.cups} чаш`,
          });
        } else {
          showGameResult({
            kind: "lose",
            kicker: "Мимо",
            amount: `−${fmt(game.bet_cents)}`,
            sub: `Шарик был под чашей ${game.winning_cup + 1}`,
          });
        }
      }, RESULT_DELAY);
    } catch (err) {
      toast(err.message, "error");
      try {
        const res = await api.get("/shells/active");
        game = res.game;
        phase = game ? (game.status === "active" ? "picking" : "done") : "idle";
      } catch {
        /* оставляем как есть */
      }
    } finally {
      busy = false;
      updateUI();
    }
  }

  rowEl.addEventListener("click", (event) => {
    const cup = event.target.closest("[data-cup]");
    if (!cup || cup.disabled) return;
    pickCup(Number(cup.dataset.cup));
  });

  countsEl.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-cups]");
    if (!btn || btn.disabled) return;
    chooseCups(Number(btn.dataset.cups));
  });

  actionBtn.addEventListener("click", () => {
    if (busy) return;
    if (phase === "done") reset();
    else if (phase === "idle") startGame();
  });

  const unsubscribe = onMe((me) => {
    if (balanceEl) balanceEl.textContent = fmt(me.balance_cents);
    if (!busy && phase !== "shuffling") updateUI();
  });

  updateUI();

  return () => {
    disposed = true;
    clearTimers();
    unsubscribe();
  };
}
