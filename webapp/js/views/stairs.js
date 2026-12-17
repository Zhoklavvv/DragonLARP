/* Stairs: 7 дорожек, 12 подъёмов, камни и кэшаут. */

import { api, fmt, haptic, onMe, store } from "../api.js?v=20261217g";
import { BetControl } from "../components.js?v=20261217g";
import { play } from "../sound.js?v=20261217g";
import { hideGameResult, icon, showGameResult, toast, winKicker } from "../ui.js?v=20261217g";

const FALLBACK_MULTS = [1, 1.13, 1.32, 1.54, 1.8, 2.1, 2.45, 2.85, 3.33, 3.88, 4.53, 5.29, 6.17];

export async function render(root) {
  let game = null;
  try {
    game = (await api.get("/stairs/active")).game;
  } catch {
    game = null;
  }

  const catalog = store.games?.stairs || {};
  const mults = game?.multipliers || catalog.multipliers || FALLBACK_MULTS;
  const steps = game?.steps || catalog.steps || 12;
  const lanes = game?.lanes || catalog.lanes || 7;

  let lane = game?.last?.lane || 1;
  let busy = false;
  let disposed = false;
  let resultTimer = null;

  root.innerHTML = `
    <div class="game-shell stairs-shell">
      <div class="game-head">
        <a class="icon-btn" href="#/home" aria-label="На главную">${icon("back")}</a>
        <div class="game-cover-mini theme-stairs"><span>🪜</span></div>
        <div class="game-title">
          <h1>Stairs</h1>
          <p>Dragon Original · 7 дорожек · RTP 97% · до ×${Number(mults[steps]).toFixed(2)}</p>
        </div>
        <div class="game-balance"><span>Баланс</span><b id="stairsBalance">${fmt(store.me.balance_cents)}</b></div>
      </div>

      <div class="game-layout originals-layout stairs-layout">
        <section class="stairs-stage">
          <div class="stairs-stage-top">
            <div class="stairs-stat">
              <span>Пройдено</span>
              <b id="stairsStep">0 / ${steps}</b>
            </div>
            <div class="stairs-stat stairs-goal">
              <span>Вершина</span>
              <b>×${Number(mults[steps]).toFixed(2)}</b>
            </div>
          </div>
          <div class="stairs-status" id="stairsStatus">Выбери дорожку и жми «Играть»</div>
          <div class="stairs-board" id="stairsBoard"></div>
          <div class="stairs-legend">
            <span>🧗 ты</span>
            <span>🪨 камень</span>
            <span>${icon("bolt", 13)} шанс шага 6/7</span>
          </div>
        </section>

        <aside class="card bet-panel stairs-panel">
          <div class="panel-title">Ставка</div>
          <div id="stairsBetBox"></div>

          <div class="panel-title panel-title-row">Дорожка <span id="stairsLaneVal">${lane}</span></div>
          <div class="stairs-lanes" id="stairsLanes">
            ${Array.from({ length: lanes }, (_, i) => {
              const n = i + 1;
              return `<button type="button" class="stairs-lane-btn ${n === lane ? "active" : ""}" data-lane="${n}">${n}</button>`;
            }).join("")}
          </div>

          <div class="stairs-stats">
            <div><span>Множитель</span><b id="stairsMult">×1.00</b></div>
            <div><span>Можно забрать</span><b id="stairsCash">—</b></div>
          </div>

          <button class="btn btn-primary btn-block btn-lg" id="stairsAction" type="button">Играть</button>
          <button class="btn btn-success btn-block btn-lg" id="stairsCashout" type="button" hidden>Забрать</button>
          <p class="panel-note">Каждый шаг камень падает на одну из семи дорожек. Угадал безопасную — поднялся выше и увеличил множитель. Забери выигрыш в любой момент или дойди до вершины.</p>
        </aside>
      </div>
    </div>`;

  const boardEl = root.querySelector("#stairsBoard");
  const stageEl = root.querySelector(".stairs-stage");
  const stepEl = root.querySelector("#stairsStep");
  const statusEl = root.querySelector("#stairsStatus");
  const laneValEl = root.querySelector("#stairsLaneVal");
  const laneBoxEl = root.querySelector("#stairsLanes");
  const multEl = root.querySelector("#stairsMult");
  const cashEl = root.querySelector("#stairsCash");
  const actionBtn = root.querySelector("#stairsAction");
  const cashoutBtn = root.querySelector("#stairsCashout");
  const balanceEl = root.querySelector("#stairsBalance");

  const betControl = new BetControl(root.querySelector("#stairsBetBox"), {
    initial: 100,
    onChange: () => updateUI(),
  });

  const isActive = () => game?.status === "active";

  function targetStep() {
    if (isActive()) return Math.min(game.step + 1, steps);
    if (!game) return 1;
    return null;
  }

  function climber(animate) {
    return `<span class="stair-climber${animate ? " climb-anim" : ""}">🧗</span>`;
  }

  function paintBoard(animate = false) {
    const path = game?.path || [];
    const pathMap = new Map(path.map((entry) => [entry.step, entry]));
    const target = targetStep();
    const charStep = game ? game.step : 0;
    const charEntry = path.find((entry) => entry.step === charStep && !entry.hit);
    const charLane = charEntry?.lane || lane;

    const cellsFor = (step) => {
      const entry = pathMap.get(step);
      const out = [];
      for (let n = 1; n <= lanes; n += 1) {
        let cls = "stair-cell";
        let content = "";
        let attrs = "disabled";
        if (step === 0) {
          cls += " is-ground";
          if ((!game || charStep === 0) && n === charLane) {
            cls += " is-picked";
            content = climber(animate && !game);
          }
        } else if (entry) {
          if (entry.hit && n === entry.lane) {
            cls += " is-hit";
            content = `<span class="stair-burst">💥</span>`;
          } else if (n === entry.lane) {
            cls += " is-safe";
            content =
              n === charLane && step === charStep
                ? climber(animate)
                : `<span class="stair-check">✓</span>`;
          } else if (n === entry.rock) {
            cls += " is-rock";
            content = `<span class="stair-rock${animate && step === path.length ? " rock-anim" : ""}">🪨</span>`;
          } else {
            cls += " is-past";
          }
        } else if (step === target) {
          cls += " is-target";
          attrs = `data-lane="${n}"`;
          if (n === lane) {
            cls += " is-picked";
            content = `<span class="stair-aim">↑</span>`;
          }
        } else {
          cls += " is-future";
        }
        out.push(
          `<button type="button" class="${cls}" ${attrs} aria-label="Дорожка ${n}, шаг ${step}">${content}</button>`,
        );
      }
      return out.join("");
    };

    let html = "";
    for (let step = steps; step >= 0; step -= 1) {
      const target = step === targetStep();
      const charHere = game && step === charStep && charStep > 0 ? " has-climber" : "";
      const lostHere =
        animate && game?.status === "lost" && game.last?.step === step ? " is-hit-row" : "";
      const label = Number(mults[step] ?? 1).toFixed(2);
      html += `
        <div class="stair-row${target ? " is-target-row" : ""}${charHere}${lostHere}" data-step="${step}">
          <span class="stair-mult">×${label}</span>
          <div class="stair-track">${cellsFor(step)}</div>
        </div>`;
    }
    boardEl.innerHTML = html;
  }

  function statusText() {
    if (busy) return "Камень падает…";
    if (!game) return "Выбери дорожку и жми «Играть»";
    if (isActive()) {
      const next = game.next_multiplier;
      return next
        ? `Шаг ${game.step + 1} из ${steps}: выбери дорожку · ×${Number(next).toFixed(2)}`
        : "Ты на вершине — забирай выигрыш";
    }
    if (game.status === "lost") {
      const rock = game.last?.rock;
      return `Камень упал на дорожку ${rock} — ставка сгорела`;
    }
    if (game.status === "won") return `Вершина покорена · ×${Number(game.multiplier).toFixed(2)}`;
    return `Забрано на ×${Number(game.multiplier).toFixed(2)}`;
  }

  function updateUI(animate = false) {
    const active = isActive();
    const hasGame = Boolean(game);
    betControl.setDisabled(hasGame || busy);
    // Дорожку можно менять до каждого шага, пока партия активна.
    const canPick = (!hasGame || active) && !busy;
    laneBoxEl.querySelectorAll("[data-lane]").forEach((el) => {
      el.disabled = !canPick;
      el.classList.toggle("active", Number(el.dataset.lane) === lane);
    });

    const next = game?.next_multiplier;
    actionBtn.hidden = false;
    cashoutBtn.hidden = !active;
    if (busy) {
      actionBtn.textContent = active ? "Шаг вверх…" : "Играем…";
      actionBtn.disabled = true;
    } else if (active) {
      actionBtn.textContent = next ? `Шаг вверх · ×${Number(next).toFixed(2)}` : "Забрать выигрыш";
      actionBtn.disabled = false;
    } else if (!game) {
      actionBtn.classList.remove("btn-restart");
      actionBtn.textContent = `Играть · ×${Number(mults[1]).toFixed(2)}`;
      actionBtn.disabled = (store.me?.balance_cents || 0) < betControl.cents;
    } else {
      actionBtn.classList.add("btn-restart");
      actionBtn.textContent = "Заново";
      actionBtn.disabled = false;
    }

    cashoutBtn.disabled = busy;
    if (active) {
      cashoutBtn.textContent = `Забрать ${fmt(game.potential_payout_cents || 0)}`;
    }

    stepEl.textContent = `${game?.step || 0} / ${steps}`;
    statusEl.textContent = statusText();
    laneValEl.textContent = String(lane);
    multEl.textContent = `×${Number(active ? game.multiplier : game ? game.reached_multiplier : 1).toFixed(2)}`;
    cashEl.textContent = active
      ? fmt(game.potential_payout_cents || 0)
      : game && (game.status === "won" || game.status === "cashed")
        ? fmt(game.payout_cents)
        : "—";

    paintBoard(animate);
  }

  function schedule(fn, ms) {
    clearTimeout(resultTimer);
    resultTimer = setTimeout(() => {
      if (!disposed) fn();
    }, ms);
  }

  function resetToStart() {
    clearTimeout(resultTimer);
    hideGameResult();
    game = null;
    busy = false;
    lane = 1;
    updateUI(true);
    statusEl.textContent = "Выбери дорожку и жми «Играть»";
  }

  function announce(res) {
    const entry = res.last_step;
    if (!entry) return;
    if (entry.hit) {
      haptic("error");
      play("crash");
      schedule(() => {
        showGameResult({
          kind: "lose",
          kicker: "Камень",
          amount: `−${fmt(res.game.bet_cents)}`,
          sub: `Дорожка ${entry.lane} · камень упал на ${entry.rock}`,
        });
      }, 480);
    } else if (res.game.status === "won") {
      haptic("success");
      play(Number(res.game.multiplier) >= 4 ? "bigwin" : "win");
      schedule(() => {
        showGameResult({
          kind: "win",
          kicker: winKicker(res.game.multiplier),
          amount: fmt(res.game.payout_cents),
          sub: `Вершина · ${steps} шагов · ×${Number(res.game.multiplier).toFixed(2)}`,
        });
      }, 480);
    } else {
      play("tap");
    }
  }

  async function refreshGame() {
    try {
      const res = await api.get("/stairs/active");
      game = res.game;
      if (game?.last?.lane) lane = game.last.lane;
    } catch {
      /* оставляем как есть */
    }
  }

  async function startGame() {
    if (busy) return;
    if ((store.me?.balance_cents || 0) < betControl.cents) {
      toast("Недостаточно средств — заработай в кликере", "error");
      return;
    }
    busy = true;
    let animate = false;
    updateUI();
    try {
      const res = await api.post("/stairs/start", {
        amount_cents: betControl.cents,
        lane,
      });
      game = res.game;
      lane = res.game.last?.lane || lane;
      animate = true;
      if (!res.last_step?.hit) haptic("light");
      play("buy");
      announce(res);
    } catch (err) {
      toast(err.message, "error");
      await refreshGame();
    } finally {
      busy = false;
      updateUI(animate);
    }
  }

  async function climb() {
    if (busy || !isActive()) return;
    busy = true;
    let animate = false;
    updateUI();
    try {
      const res = await api.post("/stairs/step", { game_id: game.id, lane });
      game = res.game;
      lane = res.game.last?.lane || lane;
      animate = true;
      if (!res.last_step?.hit) haptic("light");
      announce(res);
    } catch (err) {
      toast(err.message, "error");
      await refreshGame();
    } finally {
      busy = false;
      updateUI(animate);
    }
  }

  async function cashout() {
    if (busy || !isActive()) return;
    busy = true;
    updateUI();
    try {
      const res = await api.post("/stairs/cashout", { game_id: game.id });
      game = res.game;
      haptic("success");
      play("cashout");
      showGameResult({
        kind: "win",
        kicker: winKicker(game.multiplier),
        amount: fmt(game.payout_cents),
        sub: `Забрано на ×${Number(game.multiplier).toFixed(2)} · ${game.step} из ${steps}`,
      });
    } catch (err) {
      toast(err.message, "error");
      await refreshGame();
    } finally {
      busy = false;
      updateUI();
    }
  }

  boardEl.addEventListener("click", (event) => {
    const cell = event.target.closest("[data-lane]");
    if (!cell || cell.disabled || busy) return;
    if (game && !isActive()) return;
    lane = Number(cell.dataset.lane);
    play("click");
    updateUI();
  });

  laneBoxEl.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-lane]");
    if (!btn || btn.disabled || busy) return;
    if (game && !isActive()) return;
    lane = Number(btn.dataset.lane);
    play("click");
    updateUI();
  });

  actionBtn.addEventListener("click", () => {
    if (busy) return;
    if (isActive()) climb();
    else if (game) resetToStart();
    else startGame();
  });
  cashoutBtn.addEventListener("click", cashout);

  const unsubscribe = onMe((me) => {
    if (balanceEl) balanceEl.textContent = fmt(me.balance_cents);
    if (!busy) updateUI();
  });

  updateUI();

  return () => {
    disposed = true;
    clearTimeout(resultTimer);
    unsubscribe();
  };
}
