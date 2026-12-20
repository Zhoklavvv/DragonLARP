/* Miner (Mines): 5×5, мины, множители, кэшаут. */

import { api, fmt, haptic, onMe, store } from "../api.js?v=20261217n";
import { BetControl } from "../components.js?v=20261217n";
import { play } from "../sound.js?v=20261217n";
import { icon, showGameResult, toast, winKicker } from "../ui.js?v=20261217n";

export async function render(root) {
  let game = null;
  try {
    game = (await api.get("/mines/active")).game;
  } catch {
    game = null;
  }

  let minesCount = game?.mines || 3;
  let busy = false;

  root.innerHTML = `
    <div class="game-shell">
      <div class="game-head">
        <a class="icon-btn" href="#/home" aria-label="На главную">${icon("back")}</a>
        <div class="game-cover-mini theme-mines"><span>💎</span></div>
        <div class="game-title">
          <h1>Miner</h1>
          <p>Dragon Original · 5×5 · RTP 97% · макс. ×24.25</p>
        </div>
        <div class="game-balance"><span>Баланс</span><b id="minesBalance">${fmt(store.me.balance_cents)}</b></div>
      </div>

      <div class="game-layout mines-layout">
        <aside class="card bet-panel">
          <div class="panel-title">Ставка</div>
          <div id="minesBetBox"></div>

          <div class="panel-title panel-title-row">Мин на поле <span id="minesVal">${minesCount}</span></div>
          <input class="range" type="range" id="minesRange" min="1" max="24" step="1" value="${minesCount}">
          <div class="mine-presets" id="minePresets">
            ${[1, 3, 5, 10, 24]
              .map(
                (m) =>
                  `<button type="button" data-mines="${m}" class="${m === minesCount ? "active" : ""}">${m}</button>`,
              )
              .join("")}
          </div>
          <p class="mine-chance" id="minesChance"></p>

          <div class="mines-stats">
            <div><span>Множитель</span><b id="minesMult">×1.00</b></div>
            <div><span>Можно забрать</span><b id="minesCash">—</b></div>
          </div>

          <button class="btn btn-primary btn-block btn-lg" id="minesAction" type="button">Начать игру</button>
          <button class="btn btn-success btn-block btn-lg" id="minesCashoutBtn" type="button" hidden>Забрать</button>
          <p class="panel-note">Открывай безопасные клетки — множитель растёт. Наткнёшься на мину — ставка сгорает. Забрать можно в любой момент.</p>
        </aside>

        <section class="mines-stage">
          <div class="mines-top">
            <span id="minesStatus">Выбери ставку и количество мин</span>
            <span class="mines-progress" id="minesProgress">0 / 22</span>
          </div>
          <div class="mines-grid" id="minesGrid"></div>
          <div class="mines-legend">
            <span>💎 безопасно</span>
            <span>💣 мина</span>
            <span>${icon("bolt", 14)} RTP 97%</span>
          </div>
        </section>
      </div>
    </div>`;

  const grid = root.querySelector("#minesGrid");
  const range = root.querySelector("#minesRange");
  const minesVal = root.querySelector("#minesVal");
  const chance = root.querySelector("#minesChance");
  const multEl = root.querySelector("#minesMult");
  const cashEl = root.querySelector("#minesCash");
  const actionBtn = root.querySelector("#minesAction");
  const cashoutBtn = root.querySelector("#minesCashoutBtn");
  const statusEl = root.querySelector("#minesStatus");
  const progressEl = root.querySelector("#minesProgress");
  const balanceEl = root.querySelector("#minesBalance");

  const betControl = new BetControl(root.querySelector("#minesBetBox"), {
    initial: 100,
    onChange: () => updateUI(),
  });

  function cellsWord(n) {
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return "клетка";
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "клетки";
    return "клеток";
  }

  function renderGrid() {
    const revealed = new Set(game?.revealed || []);
    const minePositions = new Set(game?.mine_positions || []);
    const active = game?.status === "active";
    const ended = game && !active;

    grid.innerHTML = Array.from({ length: 25 }, (_, i) => {
      let cls = "mine-cell";
      let content = "";
      if (revealed.has(i)) {
        cls += " safe";
        content = "💎";
      } else if (ended && minePositions.has(i)) {
        cls += " bomb";
        content = "💣";
      } else if (active) {
        cls += " covered";
      } else {
        cls += " idle";
        content = "?";
      }
      const disabled = !active || revealed.has(i);
      return `<button type="button" class="${cls}" data-cell="${i}" ${disabled ? "disabled" : ""} aria-label="Клетка ${i + 1}">${content}</button>`;
    }).join("");
  }

  function updateChance() {
    const p = ((25 - minesCount) / 25) * 100;
    chance.textContent = `Шанс первой безопасной клетки: ${p.toFixed(1)}% · мин: ${minesCount}`;
  }

  function updateUI() {
    const active = game?.status === "active";
    const ended = game && !active;
    const safe = game?.revealed?.length || 0;
    const maxSafe = game ? 25 - game.mines : 25 - minesCount;

    betControl.setDisabled(active || busy);
    range.disabled = active || busy;
    root.querySelectorAll("[data-mines]").forEach((el) => {
      el.disabled = active || busy;
      el.classList.toggle("active", Number(el.dataset.mines) === minesCount);
    });

    actionBtn.hidden = Boolean(active);
    actionBtn.textContent = ended ? "Новая игра" : "Начать игру";
    actionBtn.disabled = busy || (!active && (store.me?.balance_cents || 0) < betControl.cents);

    cashoutBtn.hidden = !active;
    cashoutBtn.disabled = busy;
    if (active) {
      const potential = game.potential_payout_cents || 0;
      cashoutBtn.textContent = safe > 0 ? `Забрать ${fmt(potential)}` : "Вернуть ставку";
    }

    multEl.textContent = game ? `×${Number(game.multiplier).toFixed(2)}` : "×1.00";
    cashEl.textContent = active
      ? fmt(game.potential_payout_cents || 0)
      : ended && game.status === "won"
        ? fmt(game.payout_cents)
        : "—";

    if (active) {
      statusEl.textContent = safe > 0 ? "Открывай дальше или забирай" : "Игра началась — выбери клетку";
      progressEl.textContent = `${safe} / ${maxSafe}`;
    } else if (game?.status === "lost") {
      statusEl.textContent = "💥 Мина — ставка сгорела";
      progressEl.textContent = `${safe} / ${maxSafe}`;
    } else if (game?.status === "won") {
      statusEl.textContent = `🏆 Забрано ${fmt(game.payout_cents)}`;
      progressEl.textContent = `${safe} / ${maxSafe}`;
    } else {
      statusEl.textContent = "Выбери ставку и количество мин";
      progressEl.textContent = `0 / ${25 - minesCount}`;
    }

    minesVal.textContent = String(minesCount);
    renderGrid();
  }

  async function startGame() {
    if (busy) return;
    if ((store.me?.balance_cents || 0) < betControl.cents) {
      toast("Недостаточно средств — заработай в кликере", "error");
      return;
    }
    busy = true;
    updateUI();
    try {
      const res = await api.post("/mines/start", {
        amount_cents: betControl.cents,
        mines: minesCount,
      });
      game = res.game;
      haptic("light");
      play("buy");
      toast(`Игра началась · ${game.mines} мин`, "info", 1600);
    } catch (err) {
      toast(err.message, "error");
      if (err.status === 400) {
        try {
          game = (await api.get("/mines/active")).game;
        } catch {
          /* noop */
        }
      }
    } finally {
      busy = false;
      updateUI();
    }
  }

  async function reveal(cell) {
    if (busy || !game || game.status !== "active") return;
    if (game.revealed.includes(cell)) return;
    busy = true;
    updateUI();
    try {
      const res = await api.post("/mines/reveal", { game_id: game.id, cell });
      game = res.game;
      if (res.hit_mine) {
        haptic("error");
        play("crash");
        showGameResult({
          kind: "lose",
          kicker: "Мина",
          amount: `−${fmt(game.bet_cents)}`,
          sub: `Ставка сгорела · открыто ${game.revealed.length} из ${25 - game.mines}`,
        });
      } else if (game.status === "won") {
        haptic("success");
        play(Number(game.multiplier) >= 5 ? "bigwin" : "win");
        showGameResult({
          kind: "win",
          kicker: winKicker(game.multiplier),
          amount: fmt(game.payout_cents),
          sub: `Поле очищено · ×${Number(game.multiplier).toFixed(2)}`,
        });
      } else {
        haptic("light");
        play("tap");
      }
    } catch (err) {
      toast(err.message, "error");
    } finally {
      busy = false;
      updateUI();
    }
  }

  async function cashout() {
    if (busy || !game || game.status !== "active") return;
    busy = true;
    updateUI();
    try {
      const res = await api.post("/mines/cashout", { game_id: game.id });
      game = res.game;
      haptic("success");
      play("cashout");
      showGameResult({
        kind: "win",
        kicker: winKicker(game.multiplier),
        amount: fmt(game.payout_cents),
        sub: `Забрано на ×${Number(game.multiplier).toFixed(2)} · ${game.revealed.length} ${cellsWord(game.revealed.length)}`,
      });
    } catch (err) {
      toast(err.message, "error");
    } finally {
      busy = false;
      updateUI();
    }
  }

  grid.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-cell]");
    if (!btn || btn.disabled) return;
    reveal(Number(btn.dataset.cell));
  });

  range.addEventListener("input", () => {
    if (game?.status === "active" || busy) return;
    minesCount = Number(range.value);
    updateChance();
    updateUI();
  });

  root.querySelectorAll("[data-mines]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (game?.status === "active" || busy) return;
      minesCount = Number(btn.dataset.mines);
      range.value = String(minesCount);
      updateChance();
      updateUI();
    });
  });

  actionBtn.addEventListener("click", () => startGame());
  cashoutBtn.addEventListener("click", cashout);

  const unsubscribe = onMe((me) => {
    if (balanceEl) balanceEl.textContent = fmt(me.balance_cents);
    if (!busy) updateUI();
  });

  updateChance();
  updateUI();

  return () => unsubscribe();
}
