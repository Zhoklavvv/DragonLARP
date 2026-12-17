/* Проверка безлимитных ставок в офлайн-движке (без сервера).
 * Запуск: node tools/unlimited_bet_test.mjs
 *
 * Ставит сохранённое состояние с крупным балансом до импорта engine.js,
 * затем делает ставку сильно выше прежнего лимита $1000 (100 000 центов).
 */

import assert from "node:assert/strict";

const KEY = "dm_offline_state_v1";
const storage = new Map();
globalThis.localStorage = {
  getItem: (key) => (storage.has(key) ? storage.get(key) : null),
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: (key) => storage.delete(key),
  clear: () => storage.clear(),
};

const now = Date.now() / 1000;
const START_BALANCE = 20_000_000; // $200 000 — сильно выше старого лимита
storage.set(
  KEY,
  JSON.stringify({
    v: 1,
    id: 123456789,
    created_at: now,
    started_at: now,
    user: {
      username: "unlimited_test",
      first_name: "Test",
      photo_url: null,
      balance_cents: START_BALANCE,
      currency: "USD",
      tap_level: 0,
      energy_level: 0,
      auto_level: 0,
      energy: 1000,
      energy_ts: now,
      auto_ts: now,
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
  }),
);

const engine = await import("../webapp/js/offline/engine.js");

const config = engine.handle("GET", "/config");
assert.equal("max_bet_cents" in config, false, "в /config не должно быть max_bet_cents");
const games = engine.handle("GET", "/games");
assert.equal("max_bet_cents" in games.limits, false, "в /games.limits не должно быть max_bet_cents");

const before = engine.handle("GET", "/me").me.balance_cents;
assert.equal(before, START_BALANCE, "стартовый баланс теста");

// Ставка $50 000 (5 000 000 центов) — в 50 раз больше прежнего лимита $1000.
const BET = 5_000_000;
const spin = engine.handle("POST", "/slots/spin", { slot_id: "sugar", amount_cents: BET });
assert.equal(spin.bet_cents, BET);
const after = engine.handle("GET", "/me").me.balance_cents;
assert.equal(after, before - BET + spin.payout_cents, "баланс после крупной ставки");
const tx = engine.handle("GET", "/history?limit=10").items.find(
  (item) => item.kind === "slots_bet" && item.amount_cents === -BET,
);
assert.ok(tx, "в истории есть slots_bet на -5 000 000");
assert.equal(
  engine.handle("GET", "/history?limit=40").items.some((item) => item.amount_cents === -BET),
  true,
);

// Апгрейд: сумма выше старого лимита тоже проходит, шанс фиксируется на 95%.
const beforeUpgrade = engine.handle("GET", "/me").me.balance_cents;
const upgrade = engine.handle("POST", "/upgrade", {
  item_ids: [],
  cash_cents: BET,
  target_gift_id: "easteregg",
});
assert.equal(upgrade.stake_cents, BET);
assert.equal(upgrade.chance, 0.95);
assert.equal(upgrade.cash_cents, BET);
assert.equal(engine.handle("GET", "/me").me.balance_cents, beforeUpgrade - BET, "баланс после крупного апгрейда");

// Больше баланса — по-прежнему нельзя (ставка ограничена только балансом).
const left = engine.handle("GET", "/me").me.balance_cents;
assert.throws(
  () => engine.handle("POST", "/slots/spin", { slot_id: "sugar", amount_cents: left + 1 }),
  (err) => err.status === 400 && /Недостаточно средств/.test(err.message),
  "ставка больше баланса должна отклоняться",
);

// Минимальная ставка сохраняется.
assert.throws(
  () => engine.handle("POST", "/slots/spin", { slot_id: "sugar", amount_cents: 0 }),
  (err) => err.status === 400,
  "ставка 0 должна отклоняться",
);

console.log(
  `UNLIMITED BET OFFLINE OK (bet=${BET} cents, balance ${before} -> ${after}, payout=${spin.payout_cents})`,
);
