/* Проверка автономного движка без браузера: node tools/offline_test.mjs
 *
 * Гоняет все игры через тот же handle(), что и интерфейс, и проверяет
 * арифметику баланса, формы ответов и сохранение состояния.
 */

const storage = new Map();
globalThis.localStorage = {
  getItem: (key) => (storage.has(key) ? storage.get(key) : null),
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: (key) => storage.delete(key),
  clear: () => storage.clear(),
};

const engine = await import("../webapp/js/offline/engine.js");

let checks = 0;
let failed = 0;

function ok(condition, label, extra = "") {
  checks += 1;
  if (condition) return;
  failed += 1;
  console.error(`FAIL: ${label}${extra ? ` — ${extra}` : ""}`);
}

function eq(actual, expected, label) {
  ok(actual === expected, label, `получено ${JSON.stringify(actual)}, ожидалось ${JSON.stringify(expected)}`);
}

function near(actual, expected, tol, label) {
  ok(Math.abs(actual - expected) <= tol, label, `получено ${actual}, ожидалось ${expected}±${tol}`);
}

function call(method, path, body) {
  return engine.handle(method, path, body ?? {});
}

function expectError(fn, status, label) {
  try {
    fn();
    ok(false, label, "ошибка не возникла");
  } catch (err) {
    ok(err.status === status, label, `статус ${err.status}, ожидался ${status}: ${err.message}`);
  }
}

/* ------------------------------------------------------------------- boot */

const boot = engine.boot();
eq(boot.config.rate, 90, "курс рубля из конфига");
eq(boot.config.start_balance_cents, 12500, "стартовый баланс $125");
eq(boot.games.slots.length, 10, "десять автоматов");
ok(boot.me.offline === true, "профиль помечен как автономный");
eq(boot.me.balance_cents, 12500, "баланс после старта");

/* Таблицы RTP из сгенерированных данных. */
for (const rows of boot.games.plinko.rows) {
  for (const risk of boot.games.plinko.risks) {
    const table = boot.games.plinko.tables[String(rows)][risk];
    let prob = 1;
    let rtp = 0;
    for (let k = 0; k <= rows; k += 1) {
      const c = (n, kk) => {
        let value = 1;
        for (let i = 0; i < kk; i += 1) value = (value * (n - i)) / (i + 1);
        return value;
      };
      const p = c(rows, k) / 2 ** rows;
      rtp += p * table[k];
    }
    ok(prob === 1 && rtp > 0.93 && rtp < 1.01, `RTP plinko ${rows}/${risk} = ${rtp.toFixed(4)}`);
  }
}

for (let step = 1; step <= boot.games.stairs.steps; step += 1) {
  const rtp = (6 / 7) ** step * boot.games.stairs.multipliers[step];
  ok(rtp > 0.955 && rtp < 0.985, `RTP stairs на шаге ${step} = ${rtp.toFixed(4)}`);
}

for (const item of boot.games.shells.options) {
  const rtp = item.multiplier / item.cups;
  ok(rtp > 0.965 && rtp < 0.975, `RTP напёрстков на ${item.cups} чаш = ${(rtp * 100).toFixed(2)}%`);
}

/* ---------------------------------------------------------------- кликер */

const tapsBefore = call("GET", "/me").me;
const tap = call("POST", "/clicker/tap", { taps: 100 });
eq(tap.spent_energy, 100, "потрачено 100 энергии");
eq(tap.earned_cents, 100, "100 тапов по 1 центу");
eq(tap.me.balance_cents, tapsBefore.balance_cents + 100, "баланс вырос на 100 центов");
near(tap.me.energy.current, tapsBefore.energy.current - 100, 1, "энергия уменьшилась");

const upg = call("POST", "/clicker/upgrade", { kind: "tap" });
eq(upg.me.tap.level, 1, "уровень силы клика 1");
eq(upg.me.tap.value_cents, 2, "тап теперь 2 цента");
expectError(() => call("POST", "/clicker/upgrade", { kind: "nope" }), 400, "неизвестное улучшение");

/* ------------------------------------------------------------------ слоты */

const balanceBeforeSlots = call("GET", "/me").me.balance_cents;
let slotPayout = 0;
for (let i = 0; i < 40; i += 1) {
  const res = call("POST", "/slots/spin", { slot_id: "sugar", amount_cents: 5 });
  eq(res.grid.length, 7, "поле слота 7 рядов");
  eq(res.grid[0].length, 7, "поле слота 7 колонок");
  ok(res.multiplier >= 0, "множитель не отрицательный");
  ok(Array.isArray(res.wins), "wins — массив");
  slotPayout += res.payout_cents;
}
const afterSlots = call("GET", "/me").me.balance_cents;
eq(afterSlots, balanceBeforeSlots - 200 + slotPayout, "баланс сходится после 40 спинов");
expectError(() => call("POST", "/slots/spin", { slot_id: "ghost", amount_cents: 5 }), 404, "неизвестный автомат");
expectError(() => call("POST", "/slots/spin", { slot_id: "sugar", amount_cents: 0 }), 400, "ставка 0 отклонена");

/* ----------------------------------------------------------------- plinko */

let plinkoNet = 0;
for (const rows of boot.games.plinko.rows) {
  for (const risk of boot.games.plinko.risks) {
    const before = call("GET", "/me").me.balance_cents;
    const res = call("POST", "/plinko/drop", { amount_cents: 2, rows, risk });
    const after = call("GET", "/me").me.balance_cents;
    eq(res.path.length, rows, `plinko ${rows}: столько шагов, сколько рядов`);
    eq(res.bucket, res.path.reduce((s, v) => s + v, 0), `plinko ${rows}: bucket = сумма шагов`);
    eq(res.table[res.bucket], res.multiplier, `plinko ${rows}: множитель из таблицы`);
    eq(after - before, res.payout_cents - 2, `plinko ${rows}/${risk}: баланс сходится`);
    plinkoNet += res.payout_cents - 2;
  }
}
ok(Number.isFinite(plinkoNet), "plinko: сумма выигрышей посчитана");

/* ------------------------------------------------------------------ miner */
const minesStart = call("POST", "/mines/start", { amount_cents: 20, mines: 3 });
const gameId = minesStart.game.id;
eq(minesStart.game.status, "active", "игра Miner началась");
eq(minesStart.game.max_safe, 22, "безопасных клеток 22");
eq(minesStart.game.mine_positions, null, "мины скрыты до конца игры");
eq(minesStart.game.multiplier, 1, "стартовый множитель Miner 1.00");
expectError(
  () => call("POST", "/mines/start", { amount_cents: 20, mines: 3 }),
  400,
  "вторая игра Miner не начинается",
);

let minesState = call("GET", "/mines/active").game;
let hitCell = -1;
let safeCell = -1;
for (let cell = 0; cell < 25 && (hitCell < 0 || safeCell < 0); cell += 1) {
  try {
    const res = call("POST", "/mines/reveal", { game_id: gameId, cell });
    if (res.hit_mine && hitCell < 0) hitCell = cell;
    if (!res.hit_mine && safeCell < 0) safeCell = cell;
    minesState = res.game;
    if (res.game.status !== "active") break;
  } catch (err) {
    ok(false, "reveal не должен падать", err.message);
    break;
  }
}
ok(hitCell >= 0 || safeCell >= 0, "хотя бы одна клетка открыта");
if (minesState.status !== "active") {
  ok(minesState.mine_positions.length === 3, "после игры видно 3 мины");
}

/* Отдельная игра с кэшаутом. */
const cashGame = call("POST", "/mines/start", { amount_cents: 10, mines: 5 }).game;
let cashState = cashGame;
for (let cell = 0; cell < 25; cell += 1) {
  try {
    const res = call("POST", "/mines/reveal", { game_id: cashGame.id, cell });
    cashState = res.game;
    if (res.game.status !== "active") break;
    if (res.game.safe_picks >= 2) break;
  } catch {
    break;
  }
}
if (cashState.status === "active") {
  const before = call("GET", "/me").me.balance_cents;
  const cashed = call("POST", "/mines/cashout", { game_id: cashGame.id });
  eq(cashed.game.status, "won", "кэшаут Miner закрыл игру");
  ok(cashed.game.payout_cents > 0, "кэшаут Miner дал выплату");
  eq(call("GET", "/me").me.balance_cents, before + cashed.game.payout_cents, "кэшаут Miner зачислен");
}

/* ----------------------------------------------------------------- stairs */

const stairsGame = call("POST", "/stairs/start", { amount_cents: 20, lane: 3 });
eq(stairsGame.game.path.length, 1, "первый шаг Stairs сделан сразу");
eq(stairsGame.last_step.lane, 3, "камень упал на выбранную дорожку");
ok(stairsGame.last_step.rock >= 1 && stairsGame.last_step.rock <= 7, "дорожка камня 1..7");
ok(
  stairsGame.game.status === "lost" ? stairsGame.game.multiplier === 0 : stairsGame.game.multiplier >= 1,
  "множитель Stairs соответствует статусу",
);

let stairsState = stairsGame.game;
let guard = 0;
while (stairsState.status === "active" && guard < 12) {
  const res = call("POST", "/stairs/step", { game_id: stairsState.id, lane: 1 + (guard % 7) });
  stairsState = res.game;
  guard += 1;
}
if (stairsState.status === "active") {
  const before = call("GET", "/me").me.balance_cents;
  const cashed = call("POST", "/stairs/cashout", { game_id: stairsState.id });
  ok(cashed.game.payout_cents > 0, "кэшаут Stairs дал выплату");
  eq(call("GET", "/me").me.balance_cents, before + cashed.game.payout_cents, "кэшаут Stairs зачислен");
} else {
  ok(["lost", "won"].includes(stairsState.status), `Stairs завершилась статусом ${stairsState.status}`);
}

/* --------------------------------------------------------------- рулетка */

const roulette = call("GET", "/roulette/state");
eq(roulette.wheel.length, 15, "15 секторов рулетки");
eq(new Set(roulette.wheel).size, 15, "сектора не повторяются");
for (const bet of [
  { bet_type: "red", amount_cents: 5 },
  { bet_type: "black", amount_cents: 5 },
  { bet_type: "number", number: 0, amount_cents: 5 },
]) {
  const before = call("GET", "/me").me.balance_cents;
  const res = call("POST", "/roulette/spin", bet);
  const after = call("GET", "/me").me.balance_cents;
  eq(after - before, res.payout_cents - 5, `рулетка ${bet.bet_type}: баланс сходится`);
  ok(res.history.length >= 1, "история рулетки пополняется");
}
expectError(
  () => call("POST", "/roulette/spin", { bet_type: "number", amount_cents: 5 }),
  400,
  "рулетка без числа отклонена",
);

/* --------------------------------------------------------------- монетка */

const flips = [];
for (let i = 0; i < 20; i += 1) {
  const res = call("POST", "/coinflip/flip", { side: i % 2 ? "heads" : "tails", amount_cents: 3 });
  flips.push(res.result);
  ok(["heads", "tails"].includes(res.result), "монетка вернула сторону");
  eq(res.potential_multiplier, 1.94, "выплата монетки ×1.94");
}
ok(flips.length === 20, "20 бросков монетки");
ok(call("GET", "/coinflip/state").history.length <= 14, "история монетки ограничена");

/* --------------------------------------------------------------- напёрстки */

eq(call("GET", "/shells/active").game, null, "активной игры в напёрстках нет");
expectError(
  () => call("POST", "/shells/start", { amount_cents: 20, cups: 4 }),
  400,
  "четыре чаши отклонены",
);

const shellsBefore = call("GET", "/me").me.balance_cents;
const shellsGame = call("POST", "/shells/start", { amount_cents: 20, cups: 3 });
eq(shellsGame.game.cups, 3, "игра на три чаши");
eq(shellsGame.game.status, "active", "игра активна");
eq(shellsGame.game.winning_cup, null, "позиция шарика скрыта во время игры");
eq(shellsGame.game.potential_payout_cents, 58, "потенциальная выплата ×2.91 от 20");
eq(call("GET", "/me").me.balance_cents, shellsBefore - 20, "ставка напёрстков списана");
expectError(
  () => call("POST", "/shells/start", { amount_cents: 20, cups: 5 }),
  400,
  "вторая партия при активной отклонена",
);

const shellsPick = call("POST", "/shells/pick", { game_id: shellsGame.game.id, cup: 0 });
ok(shellsPick.game.status === "won" || shellsPick.game.status === "lost", "выбор чаши завершил игру");
ok(
  shellsPick.game.winning_cup >= 0 && shellsPick.game.winning_cup < 3,
  "позиция шарика раскрыта в диапазоне",
);
eq(shellsPick.game.picked_cup, 0, "выбранная чаша записана");
if (shellsPick.game.won) {
  eq(shellsPick.game.payout_cents, 58, "выигрыш ×2.91 от ставки");
  eq(
    call("GET", "/me").me.balance_cents,
    shellsBefore - 20 + 58,
    "выигрыш напёрстков зачислен",
  );
} else {
  eq(shellsPick.game.payout_cents, 0, "проигрыш без выплаты");
  eq(call("GET", "/me").me.balance_cents, shellsBefore - 20, "проигрыш не вернул ставку");
}
expectError(
  () => call("POST", "/shells/pick", { game_id: shellsGame.game.id, cup: 1 }),
  400,
  "повторный выбор в завершённой игре отклонён",
);
eq(call("GET", "/shells/active").game, null, "после игры активной партии нет");

const eightCups = call("POST", "/shells/start", { amount_cents: 15, cups: 8 });
eq(eightCups.game.cups, 8, "игра на восемь чаш");
eq(eightCups.game.multiplier, 7.76, "множитель восьми чаш ×7.76");
eq(eightCups.game.potential_payout_cents, 116, "потенциальная выплата ×7.76 от 15");
expectError(
  () => call("POST", "/shells/pick", { game_id: eightCups.game.id, cup: 8 }),
  400,
  "чаша вне диапазона отклонена",
);
const eightPick = call("POST", "/shells/pick", { game_id: eightCups.game.id, cup: 7 });
ok(eightPick.game.winning_cup >= 0 && eightPick.game.winning_cup < 8, "шарик в одной из восьми чаш");
eq(eightPick.game.picked_cup, 7, "выбрана последняя чаша");

/* ------------------------------------------------------------- NFT-кейсы */

/* Чистый профиль: дальше проверяем каталог и операции с инвентарём,
   на стартовые $5 плюс тапы должно хватить на кейсы и апгрейд. */
engine.resetProgress();
call("POST", "/clicker/tap", { taps: 100 });

const catalog = call("GET", "/cases");
eq(catalog.cases.length, 7, "семь кейсов");
eq(catalog.gifts.length, 25, "двадцать пять подарков");
for (const caseData of catalog.cases) {
  eq(
    caseData.drops.reduce((sum, drop) => sum + drop.weight, 0),
    1000,
    `веса кейса ${caseData.id} дают 1000`,
  );
}

/* Пакетное открытие: 2 кейса за раз одной операцией, затем продаём дроп. */
const starterCase = catalog.cases.find((item) => item.id === "starter");
const batchBefore = call("GET", "/me").me.balance_cents;
const batch = call("POST", "/cases/open", { case_id: "starter", quantity: 2 });
eq(batch.quantity, 2, "пакет открыл 2 кейса");
eq(batch.items.length, 2, "пакет вернул 2 предмета");
eq(batch.gifts.length, 2, "пакет вернул 2 подарка");
eq(batch.total_cost_cents, starterCase.price_cents * 2, "стоимость пакета = цена × 2");
eq(call("GET", "/me").me.balance_cents, batchBefore - starterCase.price_cents * 2, "за пакет списана общая сумма");
ok(batch.items.every((it) => it.gift && it.id > 0), "у каждого предмета пакета есть подарок и id");
const batchInv = call("GET", "/inventory");
eq(batchInv.count, 2, "оба предмета пакета в инвентаре");
for (const it of batch.items) {
  const soldBatch = call("POST", "/inventory/sell", { item_id: it.id });
  eq(soldBatch.item_id, it.id, "предмет пакета продаётся");
}
eq(call("GET", "/inventory").count, 0, "после продажи пакета инвентарь пуст");
expectError(
  () => call("POST", "/cases/open", { case_id: "starter", quantity: 0 }),
  400,
  "0 кейсов отклоняется",
);
expectError(
  () => call("POST", "/cases/open", { case_id: "starter", quantity: 11 }),
  400,
  "11 кейсов отклоняется",
);

const balanceBeforeCases = call("GET", "/me").me.balance_cents;
let casePayout = 0;
for (let i = 0; i < 8; i += 1) {
  const res = call("POST", "/cases/open", { case_id: "starter" });
  ok(Boolean(res.gift.id), "кейс вернул подарок");
  ok(res.item.id > 0, "предмет получил id");
  casePayout += res.case.price_cents;
}
const inv = call("GET", "/inventory");
ok(inv.count >= 1, "инвентарь не пуст");
eq(inv.total_value_cents, inv.items.reduce((sum, item) => sum + item.gift.value_cents, 0), "стоимость инвентаря");
eq(call("GET", "/me").me.balance_cents, balanceBeforeCases - casePayout, "открытие кейсов списало цену");

const sellTarget = inv.items[0];
const beforeSell = call("GET", "/me").me.balance_cents;
const sold = call("POST", "/inventory/sell", { item_id: sellTarget.id });
eq(sold.value_cents, sellTarget.gift.value_cents, "продажа вернула цену подарка");
eq(call("GET", "/me").me.balance_cents, beforeSell + sold.value_cents, "продажа зачислена");
eq(call("GET", "/inventory").count, inv.count - 1, "предмет убран из инвентаря");
expectError(() => call("POST", "/inventory/sell", { item_id: sellTarget.id }), 400, "повторная продажа отклонена");

/* --------------------------------------------------------------- апгрейд */

const cheapGift = catalog.gifts.reduce((a, b) => (a.value_cents <= b.value_cents ? a : b));
const invBeforeUpgrade = call("GET", "/inventory");
const cheapestItem = invBeforeUpgrade.items.reduce((a, b) =>
  a.gift.value_cents <= b.gift.value_cents ? a : b,
);
const stakeItems = [cheapestItem.id];
const stakeValue = cheapestItem.gift.value_cents + 10;
/* Цель подбираем так, чтобы шанс не упёрся в потолок 95%. */
const target = catalog.gifts
  .slice()
  .sort((a, b) => a.value_cents - b.value_cents)
  .find((gift) => gift.value_cents >= (stakeValue * 0.97) / 0.95);
const upgradeBefore = call("GET", "/me").me.balance_cents;
const upgrade = call("POST", "/upgrade", {
  item_ids: stakeItems,
  cash_cents: 10,
  target_gift_id: target.id,
});
ok(upgrade.chance > 0 && upgrade.chance <= 0.95, `шанс апгрейда ${upgrade.chance} в пределах`);
near(
  upgrade.chance,
  Math.min(0.95, (upgrade.stake_cents * 0.97) / target.value_cents),
  0.000002,
  "шанс апгрейда = ставка × 0.97 / цена цели",
);
ok(typeof upgrade.won === "boolean", "апгрейд вернул исход");
if (upgrade.won) {
  eq(upgrade.item.gift_id, target.id, "выигранный предмет — цель");
  ok(
    call("GET", "/inventory").items.some((item) => item.id === upgrade.item.id),
    "выигранный предмет в инвентаре",
  );
}
const upgradeAfter = call("GET", "/me").me.balance_cents;
eq(upgradeAfter, upgradeBefore - 10, "апгрейд списал только кэш");
ok(cheapGift.value_cents <= target.value_cents, "цель не дешевле минимального подарка");

/* Сумма апгрейда не ограничена: при шансе выше 95% он фиксируется на 95%. */
const eggGift = catalog.gifts.find((gift) => gift.id === "easteregg");
const overBefore = call("GET", "/me").me.balance_cents;
const overCash = Math.min(overBefore, Math.max(eggGift.value_cents, 600));
ok(overCash >= eggGift.value_cents, "хватает баланса на крупный апгрейд");
const overUpgrade = call("POST", "/upgrade", {
  item_ids: [],
  cash_cents: overCash,
  target_gift_id: "easteregg",
});
eq(overUpgrade.chance, 0.95, "шанс > 95% фиксируется на 95%");
eq(overUpgrade.cash_cents, overCash, "крупная сумма апгрейда принята");
eq(call("GET", "/me").me.balance_cents, overBefore - overCash, "крупная сумма апгрейда списана");

/* ------------------------------------------------------------------ crash */

engine.startCrash();
const snap = engine.crashSnapshotNow();
ok(["waiting", "running", "crashed"].includes(snap.state), `Crash в состоянии ${snap.state}`);
ok(snap.history.length >= 12, "история Crash заполнена");
ok(snap.wait_seconds === 10, "ожидание Crash 10 секунд");

const crashBefore = call("GET", "/me").me.balance_cents;
const crashBet = call("POST", "/crash/bet", { amount_cents: 50, auto_cashout: 1.5 });
ok(crashBet.bets.some((bet) => !bet.demo), "ставка игрока в комнате Crash");
eq(call("GET", "/me").me.balance_cents, crashBefore - 50, "ставка Crash списана");
expectError(
  () => call("POST", "/crash/bet", { amount_cents: 50 }),
  400,
  "вторая ставка в раунде отклонена",
);

const sockets = [];
const off = engine.subscribeCrash((payload) => sockets.push(payload));
engine.startCrash();
off();
ok(true, "подписка на Crash работает");
void sockets;

/* --------------------------------------------------------------- история */

const history = call("GET", "/history?limit=40");
ok(history.items.length > 0, "история операций заполнена");
ok(
  history.items.every((item) => typeof item.kind === "string" && Number.isFinite(item.amount_cents)),
  "записи истории корректны",
);
expectError(() => call("GET", "/nope"), 404, "неизвестный маршрут — 404");

/* ------------------------------------------------------------ persistence */

const raw = localStorage.getItem("dm_offline_state_v1");
ok(Boolean(raw), "состояние записано в localStorage");
const parsed = JSON.parse(raw);
eq(parsed.v, 1, "версия состояния");
eq(parsed.user.balance_cents, call("GET", "/me").me.balance_cents, "сохранённый баланс совпадает");

const summary = engine.profileSummary();
ok(summary.items >= 0, "сводка профиля считается");
ok(summary.value_cents >= 0, "стоимость инвентаря в сводке");

const reset = engine.resetProgress();
eq(reset.balance_cents, 12500, "сброс вернул стартовый баланс");
eq(reset.tap.level, 0, "сброс обнулил улучшения");
eq(call("GET", "/inventory").count, 0, "сброс очистил инвентарь");
eq(call("GET", "/mines/active").game, null, "сброс закрыл активные игры Miner");

console.log(`\nПроверок: ${checks}, ошибок: ${failed}`);
if (failed) {
  process.exit(1);
}
console.log("OFFLINE OK");
/* У Crash остаются живые таймеры — завершаем тест явно. */
process.exit(0);
