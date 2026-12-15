/* Проверка хранилища: node tools/storage_test.mjs
 *
 * Три сценария:
 *  1. браузер/Android — обычный localStorage;
 *  2. iOS — схема dragonlarp:// с мостом в Swift и снимком из UserDefaults;
 *  3. вообще без localStorage — игра не падает, данные живут в памяти.
 */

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

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/* 1. Обычный localStorage. */
{
  const data = new Map([["existing", "value"]]);
  globalThis.localStorage = {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
  const mod = await import("../webapp/js/storage.js?case=browser");
  const storage = mod.default;
  eq(storage.getItem("existing"), "value", "localStorage: чтение");
  storage.setItem("new", 42);
  eq(data.get("new"), "42", "localStorage: запись");
  storage.removeItem("existing");
  eq(data.has("existing"), false, "localStorage: удаление");
}

/* 2. iOS: dragonlarp:// + мост в Swift. */
{
  const messages = [];
  globalThis.localStorage = undefined;
  globalThis.location = { protocol: "dragonlarp:" };
  globalThis.webkit = {
    messageHandlers: {
      dmStorage: {
        postMessage: (payload) => messages.push(payload),
      },
    },
  };
  globalThis.__dmNativeStorage = {
    dm_offline_state_v1: '{"v":1,"user":{"balance_cents":777}}',
    dm_sound_muted: "1",
  };

  const mod = await import("../webapp/js/storage.js?case=ios");
  const storage = mod.default;
  eq(storage.getItem("dm_sound_muted"), "1", "iOS: снимок из UserDefaults");
  eq(
    storage.getItem("dm_offline_state_v1"),
    '{"v":1,"user":{"balance_cents":777}}',
    "iOS: состояние из снимка",
  );
  storage.setItem("dm_token", "abc");
  storage.removeItem("dm_sound_muted");
  await sleep(350);
  const last = messages[messages.length - 1];
  ok(Boolean(last), "iOS: снимок отправлен в Swift");
  eq(last.dm_token, "abc", "iOS: новое значение в снимке");
  eq("dm_sound_muted" in last, false, "iOS: удалённый ключ исчез из снимка");
  eq(last.dm_offline_state_v1, '{"v":1,"user":{"balance_cents":777}}', "iOS: старые данные сохранены");
  storage.clear();
  await sleep(350);
  eq(Object.keys(messages[messages.length - 1]).length, 0, "iOS: clear очищает снимок");
}

/* 3. Без localStorage и без моста. */
{
  delete globalThis.localStorage;
  globalThis.location = { protocol: "https:" };
  globalThis.webkit = undefined;
  globalThis.__dmNativeStorage = undefined;
  const mod = await import("../webapp/js/storage.js?case=volatile");
  const storage = mod.default;
  eq(storage.getItem("x"), null, "без хранилища: пустое чтение");
  storage.setItem("x", "y");
  eq(storage.getItem("x"), "y", "без хранилища: значение в памяти");
  eq(storage.length, 1, "без хранилища: длина");
  storage.clear();
  eq(storage.length, 0, "без хранилища: очистка");
}

console.log(`\nПроверок: ${checks}, ошибок: ${failed}`);
if (failed) process.exit(1);
console.log("STORAGE OK");
process.exit(0);
