/* Автономный движок Dragon LARP.
 *
 * Повторяет математику app/economy.py, app/gifts.py, app/nft.py и
 * app/games/* на JavaScript. Состояние (баланс, инвентарь, история,
 * незавершённые игры) лежит в постоянном хранилище приложения, поэтому
 * оно работает без сервера: в самолёте, без интернета, без ПК.
 *
 * Все суммы — в центах USD, как на сервере. Курс рублей только для показа.
 * Каталог подарков, пейтаблицы и множители приходят из data.js, который
 * генерируется из Python-модулей (tools/gen_offline_data.py).
 */

import { DATA } from "./data.js?v=20261217p";
import storage from "../storage.js?v=20261217p";

const STORAGE_KEY = "dm_offline_state_v1";
const STATE_VERSION = 1;
const TX_LIMIT = 600;
const ROULETTE_HISTORY = 18;
const COINFLIP_HISTORY = 14;

const CLICKER = DATA.clicker;
const GAMES = DATA.games;
const CASES = DATA.cases;
const SLOTS = DATA.slots;
const STAIRS = DATA.stairs;
const ROULETTE = DATA.roulette;
const COINFLIP = DATA.coinflip;
const SHELLS = DATA.shells;

/* ------------------------------------------------------------------ ошибки */

export class EngineError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = "EngineError";
    this.status = status;
  }
}

/* --------------------------------------------------------------------- RNG */

const CRYPTO = typeof crypto !== "undefined" && crypto.getRandomValues ? crypto : null;
const fallback = new Uint32Array(1);

function randomUint32() {
  if (CRYPTO) {
    CRYPTO.getRandomValues(fallback);
    return fallback[0];
  }
  return Math.floor(Math.random() * 4294967296);
}

/* Равномерное целое [0, n) без смещения по модулю. */
function randInt(n) {
  if (!Number.isInteger(n) || n <= 0) throw new EngineError("Некорректный диапазон RNG", 500);
  const limit = Math.floor(4294967296 / n) * n;
  let value = randomUint32();
  while (value >= limit) value = randomUint32();
  return value % n;
}

/* Целое [min, max] включительно, как random.randint. */
function randRange(min, max) {
  return min + randInt(max - min + 1);
}

function randomFloat() {
  return randomUint32() / 4294967296;
}

function choice(list) {
  return list[randInt(list.length)];
}

/* k разных чисел из [0, n), как random.sample(range(n), k). */
function sample(n, k) {
  const pool = new Array(n);
  for (let i = 0; i < n; i += 1) pool[i] = i;
  for (let i = 0; i < k; i += 1) {
    const j = i + randInt(n - i);
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return pool.slice(0, k);
}

/* ------------------------------------------------------------------ округление */

/* Python round() округляет половину к чётному — повторяем для денег. */
function pyRound(value) {
  if (!Number.isFinite(value)) return 0;
  const floor = Math.floor(value);
  const diff = value - floor;
  if (diff > 0.5) return floor + 1;
  if (diff < 0.5) return floor;
  return floor % 2 === 0 ? floor : floor + 1;
}

function roundTo(value, digits = 2) {
  const factor = 10 ** digits;
  return pyRound(value * factor) / factor;
}

/* 12345 -> "12 345", как f"{value:,}".replace(",", " ") в Python. */
function spaceThousands(value) {
  return String(Math.trunc(value)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

/* ------------------------------------------------------------------ состояние */

function now() {
  return Date.now() / 1000;
}

export function randomId() {
  return 100000000 + randInt(900000000);
}

function freshState() {
  const t = now();
  return {
    v: STATE_VERSION,
    id: randomId(),
    created_at: t,
    user: {
      username: null,
      first_name: "Игрок",
      photo_url: null,
      balance_cents: DATA.config.start_balance_cents,
      currency: "USD",
      tap_level: 0,
      energy_level: 0,
      auto_level: 0,
      energy: CLICKER.energy_base,
      energy_ts: t,
      auto_ts: t,
      total_earned_cents: 0,
      total_wagered_cents: 0,
      clicks: 0,
    },
    items: [],
    mines: [],
    stairs: [],
    shells: [],
    tx: [],
    roulette_history: [],
    coinflip_history: [],
    seq: { item: 1, game: 1, upgrade: 1 },
    started_at: t,
  };
}

let state = load();

function readStorage() {
  try {
    return storage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function load() {
  const raw = readStorage();
  if (!raw) return freshState();
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.v !== STATE_VERSION || !parsed.user || !Array.isArray(parsed.items)) {
      return freshState();
    }
    /* Мягкое восстановление недостающих полей после обновления версии. */
    const base = freshState();
    const merged = { ...base, ...parsed, user: { ...base.user, ...parsed.user } };
    merged.seq = { ...base.seq, ...(parsed.seq || {}) };
    merged.tx = Array.isArray(parsed.tx) ? parsed.tx : [];
    merged.mines = Array.isArray(parsed.mines) ? parsed.mines : [];
    merged.stairs = Array.isArray(parsed.stairs) ? parsed.stairs : [];
    merged.shells = Array.isArray(parsed.shells) ? parsed.shells : [];
    merged.roulette_history = Array.isArray(parsed.roulette_history) ? parsed.roulette_history : [];
    merged.coinflip_history = Array.isArray(parsed.coinflip_history) ? parsed.coinflip_history : [];
    clampUser(merged.user);
    return merged;
  } catch {
    return freshState();
  }
}

function clampUser(user) {
  const num = (value, def = 0) => (Number.isFinite(Number(value)) ? Number(value) : def);
  user.balance_cents = Math.max(0, Math.trunc(num(user.balance_cents)));
  user.tap_level = Math.max(0, Math.trunc(num(user.tap_level)));
  user.energy_level = Math.max(0, Math.trunc(num(user.energy_level)));
  user.auto_level = Math.max(0, Math.trunc(num(user.auto_level)));
  user.energy = Math.max(0, num(user.energy, CLICKER.energy_base));
  user.energy_ts = num(user.energy_ts, now());
  user.auto_ts = num(user.auto_ts, now());
  user.total_earned_cents = Math.max(0, Math.trunc(num(user.total_earned_cents)));
  user.total_wagered_cents = Math.max(0, Math.trunc(num(user.total_wagered_cents)));
  user.clicks = Math.max(0, Math.trunc(num(user.clicks)));
  if (user.currency !== "RUB") user.currency = "USD";
}

let saveError = null;

function persist() {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    saveError = null;
  } catch (err) {
    saveError = err;
  }
}

export function storageError() {
  return saveError;
}

/* --------------------------------------------------------------- экономика */

function record(kind, amountCents, meta) {
  state.tx.unshift({
    kind,
    amount_cents: Math.trunc(amountCents),
    meta: meta || null,
    created_at: now(),
  });
  if (state.tx.length > TX_LIMIT) state.tx.length = TX_LIMIT;
}

function tapValue(level) {
  return CLICKER.tap_base_cents + level;
}

function energyMax(level) {
  return CLICKER.energy_base + CLICKER.energy_per_level * level;
}

function autoRate(level) {
  return CLICKER.auto_cents_per_hour_per_level * level;
}

function upgradeCost(kind, level) {
  const meta = CLICKER.upgrades[kind];
  if (!meta) return null;
  if (level >= meta.max_level) return null;
  const raw = meta.base_cost * meta.growth ** level;
  if (raw < 1000) return pyRound(raw / 10) * 10;
  if (raw < 10000) return pyRound(raw / 100) * 100;
  if (raw < 1000000) return pyRound(raw / 1000) * 1000;
  return pyRound(raw / 100000) * 100000;
}

/* Начисляет энергию и офлайн-доход автоклика. */
function accrue(at = now()) {
  const user = state.user;
  const maxEnergy = energyMax(user.energy_level);
  user.energy = Math.min(
    maxEnergy,
    user.energy + Math.max(0, at - user.energy_ts) * CLICKER.energy_regen_per_sec,
  );
  const rate = autoRate(user.auto_level);
  if (rate > 0) {
    const delta = Math.max(0, at - user.auto_ts);
    const capped = Math.min(delta, CLICKER.max_offline_auto_hours * 3600);
    const credit = Math.trunc((rate * capped) / 3600);
    if (delta > CLICKER.max_offline_auto_hours * 3600) {
      user.auto_ts = at;
    } else if (credit > 0) {
      user.auto_ts += (credit * 3600) / rate;
    }
    if (credit > 0) {
      user.balance_cents += credit;
      record("auto", credit);
    }
  } else {
    user.auto_ts = at;
  }
  user.energy_ts = at;
}

export function mePayload() {
  accrue();
  const user = state.user;
  const tapLevel = user.tap_level;
  const upgrades = Object.entries(CLICKER.upgrades).map(([kind, meta]) => {
    const level = user[`${kind}_level`];
    const cost = upgradeCost(kind, level);
    let current;
    let next;
    if (kind === "tap") {
      current = `+${tapValue(level)} центов за тап`;
      next = cost ? `+${tapValue(level + 1)} центов за тап` : "Максимум";
    } else if (kind === "energy") {
      current = `${spaceThousands(energyMax(level))} энергии`;
      next = cost ? `${spaceThousands(energyMax(level + 1))} энергии` : "Максимум";
    } else {
      current = `$${(autoRate(level) / 100).toFixed(2)}/час`;
      next = cost ? `$${(autoRate(level + 1) / 100).toFixed(2)}/час` : "Максимум";
    }
    return {
      id: kind,
      name: meta.name,
      desc: meta.desc,
      level,
      max_level: meta.max_level,
      cost_cents: cost,
      current_effect: current,
      next_effect: next,
    };
  });

  return {
    id: state.id,
    username: user.username,
    first_name: user.first_name || "Игрок",
    photo_url: user.photo_url,
    balance_cents: Math.trunc(user.balance_cents),
    currency: user.currency,
    tap: { level: tapLevel, value_cents: tapValue(tapLevel) },
    energy: {
      current: roundTo(user.energy, 2),
      max: energyMax(user.energy_level),
      regen_per_sec: CLICKER.energy_regen_per_sec,
    },
    auto: { level: user.auto_level, rate_cents_per_hour: autoRate(user.auto_level) },
    upgrades,
    stats: {
      total_earned_cents: user.total_earned_cents,
      total_wagered_cents: user.total_wagered_cents,
      clicks: user.clicks,
    },
    rate: DATA.config.rate,
    server_time: now(),
    offline: true,
  };
}

function betMoney(amount, kind, meta) {
  accrue();
  const user = state.user;
  if (user.balance_cents < amount) throw new EngineError("Недостаточно средств", 400);
  user.balance_cents -= amount;
  user.total_wagered_cents += amount;
  record(kind, -amount, meta);
}

function winMoney(amount, kind, meta) {
  if (amount <= 0) return;
  accrue();
  const user = state.user;
  user.balance_cents += amount;
  user.total_earned_cents += amount;
  record(kind, amount, meta);
}

/* --------------------------------------------------------------------- игры */

function assertBet(body) {
  const amount = Math.trunc(Number(body?.amount_cents));
  if (!Number.isFinite(amount) || amount < DATA.config.min_bet_cents) {
    throw new EngineError("Минимальная ставка — $0.01", 400);
  }
  return amount;
}

/* ---------------------------------------------------------------- слоты */

function pickSymbolIndex() {
  const weights = SLOTS.weights;
  const total = weights.reduce((sum, w) => sum + w, 0);
  let ticket = randInt(total);
  for (let i = 0; i < weights.length; i += 1) {
    ticket -= weights[i];
    if (ticket < 0) return i;
  }
  return weights.length - 1;
}

function slotTier(count) {
  let index = -1;
  for (let i = 0; i < SLOTS.tiers.length; i += 1) {
    if (count >= SLOTS.tiers[i]) index = i;
  }
  return index;
}

function spinSlot(body) {
  const slotId = String(body?.slot_id || "");
  const def = SLOTS.defs.find((slot) => slot.id === slotId);
  if (!def) throw new EngineError("Автомат не найден", 404);
  const amount = assertBet(body);
  betMoney(amount, "slots_bet", { slot: slotId });

  const counts = new Array(def.symbols.length).fill(0);
  const gridIdx = [];
  for (let r = 0; r < SLOTS.rows; r += 1) {
    const row = [];
    for (let c = 0; c < SLOTS.cols; c += 1) {
      const idx = pickSymbolIndex();
      row.push(idx);
      counts[idx] += 1;
    }
    gridIdx.push(row);
  }

  const wins = [];
  let totalMult = 0;
  for (let sym = 0; sym < counts.length; sym += 1) {
    const tier = slotTier(counts[sym]);
    if (tier < 0) continue;
    const mult = SLOTS.pays[sym][tier];
    totalMult += mult;
    const positions = [];
    for (let r = 0; r < SLOTS.rows; r += 1) {
      for (let c = 0; c < SLOTS.cols; c += 1) {
        if (gridIdx[r][c] === sym) positions.push([r, c]);
      }
    }
    wins.push({
      symbol: def.symbols[sym],
      symbol_index: sym,
      count: counts[sym],
      mult: roundTo(mult, 2),
      amount_cents: pyRound(mult * amount),
      positions,
    });
  }
  wins.sort((a, b) => b.amount_cents - a.amount_cents);
  const payout = pyRound(totalMult * amount);
  winMoney(
    payout,
    "slots_win",
    { slot: slotId, bet: amount, multiplier: roundTo(totalMult, 2) },
  );

  return {
    slot_id: slotId,
    bet_cents: amount,
    grid: gridIdx.map((row) => row.map((idx) => def.symbols[idx])),
    wins,
    multiplier: roundTo(totalMult, 2),
    payout_cents: payout,
    me: mePayload(),
  };
}

/* ---------------------------------------------------------------- plinko */

function dropPlinko(body) {
  const rows = Math.trunc(Number(body?.rows));
  const risk = String(body?.risk || "");
  if (!GAMES.plinko.rows.includes(rows)) throw new EngineError("Некорректное число рядов", 400);
  if (!GAMES.plinko.risks.includes(risk)) throw new EngineError("Некорректный риск", 400);
  const amount = assertBet(body);
  betMoney(amount, "plinko_bet", { rows, risk });

  const path = [];
  for (let i = 0; i < rows; i += 1) path.push(randInt(2));
  const bucket = path.reduce((sum, step) => sum + step, 0);
  const table = GAMES.plinko.tables[String(rows)][risk];
  const multiplier = table[bucket];
  const payout = pyRound(amount * multiplier);
  winMoney(payout, "plinko_win", { rows, risk, multiplier });

  return {
    rows,
    risk,
    path,
    bucket,
    multiplier,
    bet_cents: amount,
    payout_cents: payout,
    table,
    me: mePayload(),
  };
}

/* ----------------------------------------------------------------- miner */

function minesMultiplier(mines, safe) {
  if (safe <= 0) return 1;
  let value = 0.97;
  for (let i = 0; i < safe; i += 1) {
    value *= (25 - i) / (25 - mines - i);
  }
  return roundTo(Math.min(10000, value), 2);
}

function minesState(game) {
  const revealed = game.revealed || [];
  const mines = game.mines;
  const safe = revealed.length;
  const maxSafe = 25 - mines;
  const status = game.status;
  let current;
  let next = null;
  let potential;
  if (status === "active") {
    current = minesMultiplier(mines, safe);
    next = safe < maxSafe ? minesMultiplier(mines, safe + 1) : null;
    potential = pyRound(game.bet_cents * current);
  } else {
    current = status === "won" ? minesMultiplier(mines, safe) : 0;
    potential = game.payout_cents || 0;
  }
  return {
    id: game.id,
    bet_cents: game.bet_cents,
    mines,
    revealed: revealed.slice(),
    status,
    safe_picks: safe,
    max_safe: maxSafe,
    multiplier: current,
    next_multiplier: next,
    potential_payout_cents: potential,
    payout_cents: game.payout_cents || 0,
    mine_positions:
      status !== "active" && game.mine_positions ? game.mine_positions.slice() : null,
  };
}

function activeMines() {
  return state.mines.find((game) => game.status === "active") || null;
}

function minesStart(body) {
  const amount = assertBet(body);
  const minesCount = Math.trunc(Number(body?.mines));
  if (!(minesCount >= 1 && minesCount <= 24)) {
    throw new EngineError("Количество мин — от 1 до 24", 400);
  }
  if (activeMines()) throw new EngineError("Сначала заверши текущую игру", 400);

  accrue();
  if (state.user.balance_cents < amount) throw new EngineError("Недостаточно средств", 400);
  betMoney(amount, "mines_bet", { mines: minesCount });

  const game = {
    id: state.seq.game++,
    bet_cents: amount,
    mines: minesCount,
    mine_positions: sample(25, minesCount),
    revealed: [],
    status: "active",
    payout_cents: 0,
    created_at: now(),
  };
  state.mines.push(game);
  return { game: minesState(game), me: mePayload() };
}

function minesReveal(body) {
  const gameId = Math.trunc(Number(body?.game_id));
  const cell = Math.trunc(Number(body?.cell));
  if (!(cell >= 0 && cell <= 24)) throw new EngineError("Некорректная клетка", 400);
  const game = state.mines.find((item) => item.id === gameId);
  if (!game) throw new EngineError("Игра не найдена", 404);
  if (game.status !== "active") throw new EngineError("Игра уже завершена", 400);
  if (game.revealed.includes(cell)) throw new EngineError("Клетка уже открыта", 400);

  accrue();
  const hitMine = game.mine_positions.includes(cell);
  if (hitMine) {
    game.status = "lost";
    game.payout_cents = 0;
    game.ended_at = now();
    persist();
    return { game: minesState(game), me: mePayload(), hit_mine: true };
  }

  game.revealed.push(cell);
  const maxSafe = 25 - game.mines;
  if (game.revealed.length >= maxSafe) {
    const payout = pyRound(game.bet_cents * minesMultiplier(game.mines, game.revealed.length));
    game.status = "won";
    game.payout_cents = payout;
    game.ended_at = now();
    winMoney(payout, "mines_win", { mines: game.mines, safe: game.revealed.length });
  }
  persist();
  return { game: minesState(game), me: mePayload(), hit_mine: false };
}

function minesCashout(body) {
  const gameId = Math.trunc(Number(body?.game_id));
  const game = state.mines.find((item) => item.id === gameId);
  if (!game) throw new EngineError("Игра не найдена", 404);
  if (game.status !== "active") throw new EngineError("Игра уже завершена", 400);

  accrue();
  const payout = pyRound(game.bet_cents * minesMultiplier(game.mines, game.revealed.length));
  game.status = "won";
  game.payout_cents = payout;
  game.ended_at = now();
  winMoney(payout, "mines_cashout", { mines: game.mines, safe: game.revealed.length });
  persist();
  return { game: minesState(game), me: mePayload() };
}

/* ----------------------------------------------------------------- stairs */

function stairsState(game) {
  const path = game.path || [];
  const passed = path.filter((entry) => !entry.hit).length;
  const step = Math.min(passed, STAIRS.steps);
  let current;
  let next = null;
  let potential;
  if (game.status === "active") {
    current = STAIRS.multipliers[step];
    next = step < STAIRS.steps ? STAIRS.multipliers[step + 1] : null;
    potential = pyRound(game.bet_cents * current);
  } else if (game.status === "lost") {
    current = 0;
    potential = 0;
  } else {
    current = STAIRS.multipliers[step];
    potential = game.payout_cents || 0;
  }
  return {
    id: game.id,
    bet_cents: game.bet_cents,
    path: path.slice(),
    step,
    steps: STAIRS.steps,
    lanes: STAIRS.lanes,
    status: game.status,
    multiplier: current,
    reached_multiplier: STAIRS.multipliers[step],
    next_multiplier: next,
    potential_payout_cents: potential,
    payout_cents: game.payout_cents || 0,
    multipliers: STAIRS.multipliers,
    last: path.length ? path[path.length - 1] : null,
  };
}

function activeStairs() {
  return state.stairs.find((game) => game.status === "active") || null;
}

function resolveStairsStep(game, lane) {
  const step = game.path.length + 1;
  const rock = randRange(1, STAIRS.lanes);
  const hit = rock === lane;
  game.path.push({ step, lane, rock, hit });
  if (hit) {
    game.status = "lost";
    game.payout_cents = 0;
    game.ended_at = now();
  } else if (step >= STAIRS.steps) {
    const payout = pyRound(game.bet_cents * STAIRS.multipliers[STAIRS.steps]);
    game.status = "won";
    game.payout_cents = payout;
    game.ended_at = now();
    winMoney(payout, "stairs_win", {
      step,
      multiplier: STAIRS.multipliers[STAIRS.steps],
      lane,
    });
  }
  return { step, lane, rock, hit };
}

function stairsStart(body) {
  const amount = assertBet(body);
  const lane = Math.trunc(Number(body?.lane));
  if (!(lane >= 1 && lane <= STAIRS.lanes)) throw new EngineError("Выбери дорожку", 400);
  if (activeStairs()) throw new EngineError("Сначала заверши текущую игру", 400);

  accrue();
  if (state.user.balance_cents < amount) throw new EngineError("Недостаточно средств", 400);
  betMoney(amount, "stairs_bet", { lane, multipliers: STAIRS.multipliers[STAIRS.steps] });

  const game = {
    id: state.seq.game++,
    bet_cents: amount,
    path: [],
    status: "active",
    payout_cents: 0,
    created_at: now(),
  };
  state.stairs.push(game);
  const last = resolveStairsStep(game, lane);
  persist();
  return { game: stairsState(game), last_step: last, me: mePayload() };
}

function stairsStep(body) {
  const gameId = Math.trunc(Number(body?.game_id));
  const lane = Math.trunc(Number(body?.lane));
  if (!(lane >= 1 && lane <= STAIRS.lanes)) throw new EngineError("Выбери дорожку", 400);
  const game = state.stairs.find((item) => item.id === gameId);
  if (!game) throw new EngineError("Игра не найдена", 404);
  if (game.status !== "active") throw new EngineError("Игра уже завершена", 400);

  accrue();
  const last = resolveStairsStep(game, lane);
  persist();
  return { game: stairsState(game), last_step: last, me: mePayload() };
}

function stairsCashout(body) {
  const gameId = Math.trunc(Number(body?.game_id));
  const game = state.stairs.find((item) => item.id === gameId);
  if (!game) throw new EngineError("Игра не найдена", 404);
  if (game.status !== "active") throw new EngineError("Игра уже завершена", 400);
  const stepCount = game.path.length;
  if (stepCount <= 0) throw new EngineError("Сначала поднимись хотя бы на один шаг", 400);

  accrue();
  const multiplier = STAIRS.multipliers[Math.min(stepCount, STAIRS.steps)];
  const payout = pyRound(game.bet_cents * multiplier);
  game.status = "cashed";
  game.payout_cents = payout;
  game.ended_at = now();
  winMoney(payout, "stairs_cashout", { step: stepCount, multiplier });
  persist();
  return { game: stairsState(game), me: mePayload() };
}

/* -------------------------------------------------------------- напёрстки */

function shellsState(game) {
  const option = SHELLS.options.find((item) => item.cups === game.cups);
  const multiplier = game.multiplier ?? option?.multiplier ?? 0;
  const revealed = game.status !== "active";
  return {
    id: game.id,
    bet_cents: game.bet_cents,
    cups: game.cups,
    status: game.status,
    multiplier,
    chance: roundTo(1 / game.cups, 6),
    potential_payout_cents: pyRound(game.bet_cents * multiplier),
    payout_cents: game.payout_cents || 0,
    picked_cup: game.picked_cup ?? null,
    winning_cup: revealed ? game.winning_cup : null,
    won: game.status === "won",
  };
}

function activeShells() {
  return state.shells.find((game) => game.status === "active") || null;
}

function shellsStart(body) {
  const amount = assertBet(body);
  const cups = Math.trunc(Number(body?.cups));
  const option = SHELLS.options.find((item) => item.cups === cups);
  if (!option) throw new EngineError("Выбери 3, 5 или 8 чаш", 400);
  if (activeShells()) throw new EngineError("Сначала заверши текущую игру", 400);

  accrue();
  if (state.user.balance_cents < amount) throw new EngineError("Недостаточно средств", 400);
  betMoney(amount, "shells_bet", { cups, multiplier: option.multiplier });

  const game = {
    id: state.seq.game++,
    bet_cents: amount,
    cups,
    multiplier: option.multiplier,
    winning_cup: randInt(cups),
    picked_cup: null,
    status: "active",
    payout_cents: 0,
    created_at: now(),
  };
  state.shells.push(game);
  persist();
  return { game: shellsState(game), me: mePayload() };
}

function shellsPick(body) {
  const gameId = Math.trunc(Number(body?.game_id));
  const cup = Math.trunc(Number(body?.cup));
  const game = state.shells.find((item) => item.id === gameId);
  if (!game) throw new EngineError("Игра не найдена", 404);
  if (game.status !== "active") throw new EngineError("Игра уже завершена", 400);
  if (!(cup >= 0 && cup < game.cups)) throw new EngineError("Такой чаши нет", 400);

  accrue();
  game.picked_cup = cup;
  game.ended_at = now();
  if (cup === game.winning_cup) {
    game.status = "won";
    game.payout_cents = pyRound(game.bet_cents * game.multiplier);
    winMoney(game.payout_cents, "shells_win", {
      cups: game.cups,
      cup,
      multiplier: game.multiplier,
    });
  } else {
    game.status = "lost";
    game.payout_cents = 0;
  }
  persist();
  return { game: shellsState(game), me: mePayload() };
}

/* --------------------------------------------------------------- roulette */

function rouletteColor(number) {
  if (number === 0) return "green";
  return number >= 1 && number <= 7 ? "red" : "black";
}

function spinRoulette(body) {
  const betType = String(body?.bet_type || "");
  if (!["red", "black", "number"].includes(betType)) {
    throw new EngineError("Выбери тип ставки", 400);
  }
  let number = null;
  if (betType === "number") {
    number = Math.trunc(Number(body?.number));
    if (!(number >= 0 && number <= ROULETTE.wheel.length - 1)) {
      throw new EngineError("Выбери число от 0 до 14", 400);
    }
  }
  const amount = assertBet(body);
  betMoney(amount, "roulette_bet", { bet_type: betType, number });

  const index = randInt(ROULETTE.wheel.length);
  const sector = ROULETTE.wheel[index];
  const color = rouletteColor(sector);
  let won;
  let multiplier;
  let betValue;
  if (betType === "red" || betType === "black") {
    won = color === betType;
    multiplier = ROULETTE.color_multiplier;
    betValue = betType;
  } else {
    won = sector === number;
    multiplier = ROULETTE.number_multiplier;
    betValue = number ?? -1;
  }
  const payout = won ? pyRound(amount * multiplier) : 0;
  if (payout > 0) {
    winMoney(payout, "roulette_win", {
      bet_type: betType,
      number,
      sector,
      multiplier,
    });
  }
  state.roulette_history.push({ sector, color });
  if (state.roulette_history.length > ROULETTE_HISTORY) {
    state.roulette_history = state.roulette_history.slice(-ROULETTE_HISTORY);
  }
  persist();

  return {
    sector,
    index,
    color,
    bet_type: betType,
    bet_value: betValue,
    win: won,
    multiplier: won ? multiplier : 0,
    potential_multiplier: multiplier,
    payout_cents: payout,
    history: state.roulette_history.slice(),
    me: mePayload(),
  };
}

/* --------------------------------------------------------------- coinflip */

function flipCoinflip(body) {
  const side = String(body?.side || "");
  if (!["heads", "tails"].includes(side)) throw new EngineError("Выбери сторону монеты", 400);
  const amount = assertBet(body);
  betMoney(amount, "coinflip_bet", { side });

  const result = choice(["heads", "tails"]);
  const won = side === result;
  const multiplier = COINFLIP.multiplier;
  const payout = won ? pyRound(amount * multiplier) : 0;
  if (payout > 0) {
    winMoney(payout, "coinflip_win", { side, result, multiplier });
  }
  state.coinflip_history.push(result);
  if (state.coinflip_history.length > COINFLIP_HISTORY) {
    state.coinflip_history = state.coinflip_history.slice(-COINFLIP_HISTORY);
  }
  persist();

  return {
    side,
    result,
    win: won,
    multiplier: won ? multiplier : 0,
    potential_multiplier: multiplier,
    payout_cents: payout,
    history: state.coinflip_history.slice(),
    me: mePayload(),
  };
}

/* ------------------------------------------------------------- NFT-подарки */

const GIFTS_BY_ID = new Map(CASES.gifts.map((gift) => [gift.id, gift]));

function giftOf(giftId) {
  const gift = GIFTS_BY_ID.get(giftId);
  if (gift) return gift;
  return {
    id: giftId,
    name: giftId,
    collection: "Архив",
    rarity: "common",
    rarity_label: "Common",
    rarity_ru: "Обычный",
    rarity_tone: "#9aa0ad",
    emoji: "🎁",
    animation: "",
    value_cents: 1,
    market_avg_ton: 0,
    market_avg_usd_cents: 0,
    market_source: DATA.market.source,
    market_date: DATA.market.date,
    market_ton_usd: DATA.market.ton_usd,
  };
}

function itemPayload(item) {
  return {
    id: item.id,
    gift: giftOf(item.gift_id),
    gift_id: item.gift_id,
    source: item.source,
    created_at: item.created_at,
  };
}

function inventoryPayload() {
  const items = state.items
    .filter((item) => item.status === "owned")
    .slice()
    .sort((a, b) => b.id - a.id)
    .map(itemPayload);
  return {
    items,
    count: items.length,
    total_value_cents: items.reduce((sum, item) => sum + item.gift.value_cents, 0),
    me: mePayload(),
  };
}

function caseWeightedGift(caseData) {
  const drops = caseData.drops;
  const total = drops.reduce((sum, drop) => sum + drop.weight, 0);
  let ticket = randInt(total);
  for (const drop of drops) {
    ticket -= drop.weight;
    if (ticket < 0) return drop.gift.id;
  }
  return drops[drops.length - 1].gift.id;
}

function openCase(body) {
  const caseId = String(body?.case_id || "");
  const caseData = CASES.cases.find((item) => item.id === caseId);
  if (!caseData) throw new EngineError("Кейс не найден", 404);
  const rawQuantity = body?.quantity === undefined ? 1 : Number(body.quantity);
  if (!Number.isInteger(rawQuantity) || rawQuantity < 1 || rawQuantity > 10) {
    throw new EngineError("Можно открыть от 1 до 10 кейсов за раз", 400);
  }
  const quantity = rawQuantity;
  const price = caseData.price_cents;
  const totalCost = price * quantity;

  accrue();
  if (state.user.balance_cents < totalCost) throw new EngineError("Недостаточно средств", 400);
  state.user.balance_cents -= totalCost;
  state.user.total_wagered_cents += totalCost;

  const items = [];
  for (let i = 0; i < quantity; i += 1) {
    const giftId = caseWeightedGift(caseData);
    const gift = giftOf(giftId);
    const item = {
      id: state.seq.item++,
      gift_id: giftId,
      source: caseId,
      status: "owned",
      created_at: now(),
    };
    state.items.push(item);
    items.push(itemPayload(item));
    record("case_open", -price, {
      case: caseId,
      case_name: caseData.name,
      gift_id: giftId,
      gift_name: gift.name,
      emoji: gift.emoji,
      rarity: gift.rarity,
      value_cents: gift.value_cents,
      item_id: item.id,
      quantity,
    });
  }
  persist();
  const gifts = items.map((entry) => entry.gift);
  return {
    case: caseData,
    quantity,
    unit_price_cents: price,
    total_cost_cents: totalCost,
    total_value_cents: gifts.reduce((sum, gift) => sum + gift.value_cents, 0),
    items,
    gifts,
    gift: gifts[0],
    item: items[0],
    me: mePayload(),
  };
}

function sellItem(body) {
  const itemId = Math.trunc(Number(body?.item_id));
  const item = state.items.find(
    (entry) => entry.id === itemId && entry.status === "owned",
  );
  if (!item) throw new EngineError("Предмет не найден в инвентаре", 400);
  const gift = giftOf(item.gift_id);
  const value = gift.value_cents;

  item.status = "sold";
  item.ended_at = now();
  winMoney(value, "nft_sell", {
    item_id: itemId,
    gift_id: gift.id,
    gift_name: gift.name,
    emoji: gift.emoji,
    rarity: gift.rarity,
    value_cents: value,
  });
  state.items = state.items.filter((entry) => entry.status === "owned");
  persist();
  return {
    item_id: itemId,
    gift,
    value_cents: value,
    me: mePayload(),
  };
}

function upgradeChance(stake, target) {
  if (target <= 0 || stake <= 0) return 0;
  return (stake * CASES.upgrade.rtp) / target;
}

function playUpgrade(body) {
  const targetId = String(body?.target_gift_id || "");
  const targetRaw = GIFTS_BY_ID.get(targetId);
  if (!targetRaw) throw new EngineError("Цель для апгрейда не найдена", 404);
  const target = targetRaw;
  const cash = Math.trunc(Number(body?.cash_cents || 0));
  if (!Number.isFinite(cash) || cash < 0) throw new EngineError("Некорректная сумма", 400);

  const rawIds = Array.isArray(body?.item_ids) ? body.item_ids : [];
  const uniqueIds = [];
  const seen = new Set();
  for (const raw of rawIds) {
    const value = Math.trunc(Number(raw));
    if (!seen.has(value)) {
      seen.add(value);
      uniqueIds.push(value);
    }
  }
  if (uniqueIds.length > CASES.upgrade.max_items) {
    throw new EngineError(
      `За один апгрейд можно использовать не больше ${CASES.upgrade.max_items} предметов`,
      400,
    );
  }

  accrue();
  if (state.user.balance_cents < cash) {
    throw new EngineError("Недостаточно средств на балансе", 400);
  }

  const usedItems = uniqueIds.map((id) => {
    const item = state.items.find((entry) => entry.id === id && entry.status === "owned");
    if (!item) throw new EngineError("Некоторые предметы уже использованы или не найдены в инвентаре", 400);
    return item;
  });
  const itemsUsed = usedItems.map(itemPayload);
  const itemsValue = itemsUsed.reduce((sum, item) => sum + item.gift.value_cents, 0);
  const stake = itemsValue + cash;
  if (stake <= 0) throw new EngineError("Выбери предметы или укажи сумму", 400);

  const chance = Math.min(CASES.upgrade.max_chance, upgradeChance(stake, target.value_cents));
  if (chance < CASES.upgrade.min_chance - 1e-12) {
    throw new EngineError(
      "Слишком маленькая ставка для этой цели: шанс меньше 0.1%. Добавь предметы или сумму.",
      400,
    );
  }

  const roll = randomFloat();
  const won = roll < chance;
  const multiplier = roundTo(target.value_cents / stake, 4);

  for (const item of usedItems) {
    item.status = won ? "upgraded" : "lost";
    item.ended_at = now();
  }
  state.items = state.items.filter((entry) => entry.status === "owned");

  let newItem = null;
  if (won) {
    const item = {
      id: state.seq.item++,
      gift_id: targetId,
      source: "upgrade",
      status: "owned",
      created_at: now(),
    };
    state.items.push(item);
    newItem = itemPayload(item);
  }

  state.user.balance_cents -= cash;
  state.user.total_wagered_cents += stake;
  const upgradeId = state.seq.upgrade++;
  record("upgrade_play", -cash, {
    won,
    stake_cents: stake,
    cash_cents: cash,
    items_value_cents: itemsValue,
    items: itemsUsed.map((item) => ({
      gift_id: item.gift_id,
      name: item.gift.name,
      emoji: item.gift.emoji,
      value_cents: item.gift.value_cents,
    })),
    target_gift_id: targetId,
    target_name: target.name,
    target_emoji: target.emoji,
    target_cents: target.value_cents,
    chance: roundTo(chance, 6),
    multiplier,
    result_item_id: newItem ? newItem.id : null,
  });
  persist();

  return {
    upgrade_id: upgradeId,
    won,
    chance: roundTo(chance, 6),
    roll: roundTo(roll, 6),
    stake_cents: stake,
    cash_cents: cash,
    items_value_cents: itemsValue,
    multiplier,
    target,
    items_used: itemsUsed,
    item: newItem,
    me: mePayload(),
  };
}

/* ------------------------------------------------------------------ кликер */

function clickerTap(body) {
  const taps = Math.trunc(Number(body?.taps));
  if (!(taps >= 1 && taps <= 100)) throw new EngineError("Некорректное число тапов", 400);
  accrue();
  const user = state.user;
  const available = Math.trunc(user.energy);
  const spent = Math.max(0, Math.min(taps, available));
  if (spent === 0) return { me: mePayload(), spent_energy: 0, earned_cents: 0 };
  const earned = spent * tapValue(user.tap_level);
  user.energy -= spent;
  user.balance_cents += earned;
  user.total_earned_cents += earned;
  user.clicks += spent;
  persist();
  return { me: mePayload(), spent_energy: spent, earned_cents: earned };
}

function clickerUpgrade(body) {
  const kind = String(body?.kind || "");
  const meta = CLICKER.upgrades[kind];
  if (!meta) throw new EngineError("Неизвестное улучшение", 400);
  accrue();
  const user = state.user;
  const level = user[`${kind}_level`];
  const cost = upgradeCost(kind, level);
  if (cost === null) throw new EngineError("Максимальный уровень", 400);
  if (user.balance_cents < cost) throw new EngineError("Недостаточно средств", 400);
  user.balance_cents -= cost;
  user[`${kind}_level`] = level + 1;
  record("upgrade", -cost, { upgrade: kind, level: level + 1 });
  persist();
  return { me: mePayload() };
}

/* ------------------------------------------------------------------- Crash */

const CRASH = {
  waitSeconds: 10,
  crashSeconds: 4,
  growth: 0.07,
  historyLen: 24,
  names: [
    "Vladislav U.",
    "Арсений Б.",
    "Добрый Доден",
    "Ponomarenko V.",
    "Артем А.",
    "keyae U.",
    "oqtka U.",
    "Евгения П.",
    "ккоотт U.",
    "Лёвчик U.",
    "Мария К.",
    "Никита С.",
    "Алиса В.",
    "DragonFan",
  ],
};

const crash = {
  state: "idle",
  roundId: 0,
  crashPoint: 1,
  startTime: 0,
  waitEnds: 0,
  bets: [],
  history: [],
  demoSeq: 0,
  timer: null,
  started: false,
  subscribers: new Set(),
};

function crashMultiplierAt(elapsed) {
  if (elapsed <= 0) return 1;
  return Math.floor(Math.exp(CRASH.growth * elapsed) * 100) / 100;
}

function generateCrashPoint() {
  const u = randomFloat();
  const raw = 0.97 / (1 - u);
  return Math.min(1000, Math.max(1, Math.floor(raw * 100) / 100));
}

function crashSnapshot() {
  const at = now();
  let current;
  if (crash.state === "running") current = crashMultiplierAt(at - crash.startTime);
  else if (crash.state === "crashed") current = crash.crashPoint;
  else current = 1;
  return {
    state: crash.state,
    round_id: crash.roundId,
    server_time: at,
    wait_ends: crash.waitEnds,
    start_time: crash.startTime,
    growth: CRASH.growth,
    multiplier: current,
    crash_point: crash.state === "crashed" ? crash.crashPoint : null,
    wait_seconds: CRASH.waitSeconds,
    history: crash.history.slice(-CRASH.historyLen),
    bets: crash.bets.map((bet) => ({
      user_id: bet.userId,
      name: bet.name,
      amount_cents: bet.amountCents,
      cashed_out: bet.cashedOut,
      payout_cents: bet.payoutCents,
      demo: bet.demo,
    })),
  };
}

function crashBroadcast() {
  if (!crash.subscribers.size) return;
  const payload = JSON.stringify(crashSnapshot());
  for (const fn of crash.subscribers) {
    try {
      fn(payload);
    } catch {
      /* подписчик отвалился */
    }
  }
}

function spawnDemoBets() {
  const count = randRange(3, 8);
  for (let i = 0; i < count; i += 1) {
    crash.demoSeq += 1;
    let amount = Math.exp(randomFloat() * (Math.log(20000) - Math.log(10)) + Math.log(10));
    amount = Math.max(10, pyRound(amount / 5) * 5);
    const r = randomFloat();
    let target;
    if (r < 0.55) target = roundTo(1.15 + randomFloat() * 0.85, 2);
    else if (r < 0.85) target = roundTo(2 + randomFloat() * 2, 2);
    else if (r < 0.97) target = roundTo(4 + randomFloat() * 6, 2);
    else target = roundTo(10 + randomFloat() * 20, 2);
    crash.bets.push({
      userId: -crash.demoSeq,
      name: choice(CRASH.names),
      amountCents: amount,
      target,
      autoCashout: null,
      cashedOut: null,
      payoutCents: 0,
      demo: true,
    });
  }
}

function crashWaiting() {
  crash.roundId += 1;
  crash.state = "waiting";
  crash.crashPoint = generateCrashPoint();
  crash.bets = [];
  crash.startTime = 0;
  crash.waitEnds = now() + CRASH.waitSeconds;
  spawnDemoBets();
  persist();
  crashBroadcast();

  const tick = () => {
    if (crash.state !== "waiting") return;
    if (now() >= crash.waitEnds) {
      crashRunning();
      return;
    }
    crashBroadcast();
    crash.timer = setTimeout(tick, 500);
  };
  crash.timer = setTimeout(tick, 500);
}

function crashRunning() {
  crash.state = "running";
  crash.startTime = now();
  persist();
  crashBroadcast();

  const tick = () => {
    if (crash.state !== "running") return;
    const current = crashMultiplierAt(now() - crash.startTime);
    processAutoCashouts(current);
    if (current >= crash.crashPoint) {
      crash.state = "crashed";
      for (const bet of crash.bets) {
        if (bet.cashedOut === null) bet.payoutCents = 0;
      }
      crash.history.push({ round_id: crash.roundId, crash_point: crash.crashPoint });
      if (crash.history.length > CRASH.historyLen) {
        crash.history = crash.history.slice(-CRASH.historyLen);
      }
      persist();
      crashBroadcast();
      crash.timer = setTimeout(() => {
        if (crash.state === "crashed") crashWaiting();
      }, CRASH.crashSeconds * 1000);
      return;
    }
    crashBroadcast();
    crash.timer = setTimeout(tick, 100);
  };
  crash.timer = setTimeout(tick, 100);
}

function processAutoCashouts(current) {
  for (const bet of crash.bets) {
    if (bet.cashedOut !== null) continue;
    const target = bet.demo ? bet.target : bet.autoCashout;
    if (target == null) continue;
    if (target >= crash.crashPoint || current < target) continue;
    bet.cashedOut = target;
    bet.payoutCents = pyRound(bet.amountCents * target);
    if (bet.demo) continue;
    winMoney(bet.payoutCents, "crash_win", {
      round_id: crash.roundId,
      multiplier: target,
      auto: true,
    });
    persist();
    crashBroadcast();
  }
}

export function startCrash() {
  if (crash.started) return;
  crash.started = true;
  if (!crash.history.length) {
    for (let i = 0; i < 12; i += 1) {
      crash.history.push({ round_id: -12 + i, crash_point: generateCrashPoint() });
    }
  }
  crashWaiting();
}

export function crashSnapshotNow() {
  return crashSnapshot();
}

export function subscribeCrash(fn) {
  crash.subscribers.add(fn);
  return () => crash.subscribers.delete(fn);
}

function crashPlaceBet(body) {
  const amount = assertBet(body);
  let auto = body?.auto_cashout;
  if (auto === null || auto === undefined || auto === "") auto = null;
  else {
    auto = Number(auto);
    if (!Number.isFinite(auto) || auto < 1.01) {
      throw new EngineError("Автовывод должен быть не меньше ×1.01", 400);
    }
    if (auto > 1000) throw new EngineError("Максимальный автовывод — ×1000", 400);
  }
  if (crash.state !== "waiting") throw new EngineError("Ставки на этот раунд закрыты", 400);
  if (crash.bets.some((bet) => bet.userId === state.id && !bet.demo)) {
    throw new EngineError("Ты уже поставил в этом раунде", 400);
  }
  betMoney(amount, "crash_bet", { round_id: crash.roundId, auto_cashout: auto });
  crash.bets.push({
    userId: state.id,
    name: state.user.first_name || "Игрок",
    amountCents: amount,
    autoCashout: auto,
    cashedOut: null,
    payoutCents: 0,
    demo: false,
    target: null,
  });
  persist();
  crashBroadcast();
  return { ...crashSnapshot(), me: mePayload() };
}

function crashCashout() {
  if (crash.state !== "running") throw new EngineError("Раунд не идёт", 400);
  const bet = crash.bets.find((entry) => entry.userId === state.id && !entry.demo);
  if (!bet) throw new EngineError("У тебя нет ставки", 400);
  if (bet.cashedOut !== null) throw new EngineError("Ты уже забрал выигрыш", 400);
  const current = crashMultiplierAt(now() - crash.startTime);
  if (current >= crash.crashPoint) throw new EngineError("Поздно — уже краш", 400);
  const payout = pyRound(bet.amountCents * current);
  bet.cashedOut = current;
  bet.payoutCents = payout;
  winMoney(payout, "crash_win", { round_id: crash.roundId, multiplier: current });
  persist();
  crashBroadcast();
  return { ...crashSnapshot(), me: mePayload() };
}

/* -------------------------------------------------------------- маршруты API */

function historyItems(limit) {
  const count = Math.max(1, Math.min(100, Math.trunc(limit) || 30));
  return state.tx.slice(0, count).map((item) => ({
    kind: item.kind,
    amount_cents: item.amount_cents,
    meta: item.meta,
    created_at: item.created_at,
  }));
}

function ok(data) {
  return data;
}

export function handle(method, path, body = {}) {
  const [pathname, queryString] = String(path).split("?");
  const query = new URLSearchParams(queryString || "");
  const key = `${method.toUpperCase()} ${pathname}`;

  switch (key) {
    case "GET /health":
      return ok({ status: "ok", offline: true });
    case "GET /config":
      return ok(DATA.config);
    case "GET /games":
      return ok(GAMES);
    case "GET /cases":
      return ok(CASES);
    case "POST /auth":
      return ok({ token: "offline", me: mePayload() });
    case "GET /me":
      return ok({ me: mePayload() });
    case "POST /currency": {
      const currency = String(body?.currency || "");
      if (!["USD", "RUB"].includes(currency)) throw new EngineError("Неизвестная валюта", 400);
      accrue();
      state.user.currency = currency;
      persist();
      return ok({ me: mePayload() });
    }
    case "GET /history":
      return ok({ items: historyItems(query.get("limit")) });
    case "POST /clicker/tap":
      return ok(clickerTap(body));
    case "POST /clicker/upgrade":
      return ok(clickerUpgrade(body));
    case "POST /slots/spin":
      return ok(spinSlot(body));
    case "POST /plinko/drop":
      return ok(dropPlinko(body));
    case "GET /mines/active":
      return ok({ game: activeMines() ? minesState(activeMines()) : null });
    case "POST /mines/start":
      return ok(minesStart(body));
    case "POST /mines/reveal":
      return ok(minesReveal(body));
    case "POST /mines/cashout":
      return ok(minesCashout(body));
    case "GET /crash/state":
      startCrash();
      return ok({ ...crashSnapshot(), me: mePayload() });
    case "POST /crash/bet":
      startCrash();
      return ok(crashPlaceBet(body));
    case "POST /crash/cashout":
      return ok(crashCashout());
    case "GET /stairs/active":
      return ok({ game: activeStairs() ? stairsState(activeStairs()) : null });
    case "POST /stairs/start":
      return ok(stairsStart(body));
    case "POST /stairs/step":
      return ok(stairsStep(body));
    case "POST /stairs/cashout":
      return ok(stairsCashout(body));
    case "GET /shells/active":
      return ok({ game: activeShells() ? shellsState(activeShells()) : null });
    case "POST /shells/start":
      return ok(shellsStart(body));
    case "POST /shells/pick":
      return ok(shellsPick(body));
    case "GET /roulette/state":
      return ok({
        wheel: ROULETTE.wheel.slice(),
        history: state.roulette_history.slice(),
        color_multiplier: ROULETTE.color_multiplier,
        number_multiplier: ROULETTE.number_multiplier,
      });
    case "POST /roulette/spin":
      return ok(spinRoulette(body));
    case "GET /coinflip/state":
      return ok({ history: state.coinflip_history.slice(), multiplier: COINFLIP.multiplier });
    case "POST /coinflip/flip":
      return ok(flipCoinflip(body));
    case "GET /inventory":
      return ok(inventoryPayload());
    case "POST /cases/open":
      return ok(openCase(body));
    case "POST /inventory/sell":
      return ok(sellItem(body));
    case "POST /upgrade":
      return ok(playUpgrade(body));
    default:
      throw new EngineError(`Автономный режим не поддерживает ${key}`, 404);
  }
}

export function boot() {
  accrue();
  persist();
  return {
    config: DATA.config,
    games: GAMES,
    me: mePayload(),
    cases: CASES,
  };
}

export function profileSummary() {
  const owned = state.items.filter((item) => item.status === "owned");
  return {
    id: state.id,
    created_at: state.created_at || state.started_at || now(),
    items: owned.length,
    value_cents: owned.reduce((sum, item) => sum + giftOf(item.gift_id).value_cents, 0),
    tx: state.tx.length,
    storage_ok: !saveError,
  };
}

export function resetProgress() {
  const previousId = state.id;
  state = freshState();
  state.id = previousId || state.id;
  crash.bets = crash.bets.filter((bet) => bet.demo);
  persist();
  return mePayload();
}
