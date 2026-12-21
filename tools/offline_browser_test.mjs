/* Браузерный тест автономного режима.
 *
 * Поднимает статический сервер над webapp/ (он же отвечает 404 на /api/*,
 * как это делает ассет-хендлер APK), открывает headless Edge и прогоняет
 * интерфейс: загрузка без сервера, все экраны, ставки во всех играх,
 * Crash с локальным сокетом и скриншот главной.
 *
 *   node tools/offline_browser_test.mjs
 *
 * DM_WEBAPP_ROOT — другой каталог игры (например, assets/www, распакованные
 * из APK); DM_SHOT — куда сохранить скриншот.
 */

import http from "node:http";
import net from "node:net";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(process.env.DM_WEBAPP_ROOT || path.join(HERE, "..", "webapp"));
const SHOT = path.resolve(
  process.env.DM_SHOT || path.join(HERE, "..", "mobile", "android", "dist", "offline-home.png"),
);
const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";

/* Фиксированный порт 9333 может быть занят adb/другим отладчиком, поэтому
   забираем свободный порт у системы. */
async function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}
const PORT = await freePort();

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  let rel = decodeURIComponent(url.pathname);
  if (rel === "/") rel = "/index.html";
  const file = path.join(ROOT, rel);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("not found");
    return;
  }
  res.writeHead(200, {
    "content-type": MIME[path.extname(file)] || "application/octet-stream",
    "cache-control": "no-store",
  });
  fs.createReadStream(file).pipe(res);
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const port = server.address().port;
console.log(`Статический сервер: http://127.0.0.1:${port}`);

const profile = path.join(os.tmpdir(), `dragonlarp-edge-${Date.now()}`);
const edge = spawn(
  EDGE,
  [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-extensions",
    `--user-data-dir=${profile}`,
    `--remote-debugging-port=${PORT}`,
    "about:blank",
  ],
  { stdio: "ignore" },
);

async function waitForDevtools() {
  for (let i = 0; i < 100; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (res.ok) return;
    } catch {
      /* Edge ещё стартует */
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error("Edge не открыл devtools-порт");
}

await waitForDevtools();

const target = await (
  await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })
).json();

function connect(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    const pending = new Map();
    const listeners = new Set();
    let seq = 0;
    ws.onopen = () => {
      resolve({
        send(method, params = {}) {
          const id = ++seq;
          ws.send(JSON.stringify({ id, method, params }));
          return new Promise((res, rej) => pending.set(id, { res, rej }));
        },
        on(fn) {
          listeners.add(fn);
          return () => listeners.delete(fn);
        },
        close() {
          ws.close();
        },
      });
    };
    ws.onerror = () => reject(new Error("CDP: не удалось подключиться"));
    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message));
        else res(msg.result);
        return;
      }
      for (const fn of listeners) fn(msg);
    };
  });
}

const cdp = await connect(target.webSocketDebuggerUrl);
const pageErrors = [];

cdp.on((msg) => {
  if (msg.method === "Runtime.exceptionThrown") {
    pageErrors.push(
      msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text,
    );
  }
  if (msg.method === "Log.entryAdded" && msg.params.entry.level === "error") {
    /* 404 на /api/config — проверка «сервера нет»; Telegram WebApp в офлайне не нужен. */
    const url = String(msg.params.entry.url || "");
    if (
      !url.includes("/api/config")
      && !url.includes("telegram-web-app.js")
      && !url.includes("demogamesfree.pragmaticplay.net")
    ) {
      pageErrors.push(`${msg.params.entry.text} [${url || "no url"}]`);
    }
  }
});

await cdp.send("Runtime.enable");
await cdp.send("Log.enable");
await cdp.send("Page.enable");
await cdp.send("Emulation.setDeviceMetricsOverride", {
  width: 412,
  height: 915,
  deviceScaleFactor: 2,
  mobile: true,
});
await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });

async function evaluate(expression) {
  const res = await cdp.send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (res.exceptionDetails) {
    throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
  }
  return res.result.value;
}

await cdp.send("Page.navigate", { url: `http://127.0.0.1:${port}/` });

const booted = await evaluate(`new Promise((resolve) => {
  const started = Date.now();
  const tick = () => {
    const pill = document.querySelector(".balance-pill");
    const view = document.querySelector("#view");
    if (pill && view && view.textContent.trim().length > 30) return resolve(true);
    if (Date.now() - started > 20000) return resolve(false);
    setTimeout(tick, 100);
  };
  tick();
})`);

if (!booted) {
  console.error("FAIL: приложение не загрузилось без сервера");
  console.error(pageErrors.join("\n"));
  process.exit(1);
}

const report = await evaluate(`(async () => {
  const out = { routes: [], actions: [], errors: [] };
  window.addEventListener("error", (event) => out.errors.push(String(event.message)));
  window.addEventListener("unhandledrejection", (event) =>
    out.errors.push(String(event.reason && event.reason.message ? event.reason.message : event.reason)),
  );

  const mod = await import((() => { const u = new URL(document.querySelector('script[type="module"][src*="/js/app.js"]').src); return u.pathname.replace(/app\.js$/, "api.js") + u.search; })());
  const api = mod.api;
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  out.mode = mod.store.mode;
  out.balance = mod.store.me.balance_cents;
  out.pill = Boolean(document.querySelector(".balance-pill"));
  out.headerBalance = document.querySelector("#balanceVal")?.textContent || "";

  const routes = ["home", "slots", "plinko", "crash", "mines", "clicker", "profile", "stairs", "roulette", "coinflip", "shells", "cases", "upgrade"];
  for (const route of routes) {
    location.hash = "#/" + route;
    await sleep(450);
    const view = document.querySelector("#view");
    out.routes.push({
      route,
      text: view.textContent.replace(/\\s+/g, " ").trim().length,
      html: view.innerHTML.length,
      empty: view.querySelector(".boot-loader") !== null,
    });
  }

  location.hash = "#/home";
  await sleep(200);

  async function play(label, fn) {
    try {
      const res = await fn();
      const me = res && res.me ? res.me : null;
      out.actions.push({ label, ok: true, balance: me ? me.balance_cents : null });
      return res;
    } catch (err) {
      out.actions.push({ label, ok: false, error: err.message });
      return null;
    }
  }

  async function fund(min) {
    for (let i = 0; i < 12; i += 1) {
      const me = (await api.get("/me")).me;
      if (me.balance_cents >= min) return me.balance_cents;
      const tap = await api.post("/clicker/tap", { taps: 100 });
      if (tap.spent_energy === 0) return tap.me.balance_cents;
    }
    return (await api.get("/me")).me.balance_cents;
  }

  await fund(120);
  await play("clicker", () => api.post("/clicker/tap", { taps: 25 }));
  await play("slots", () => api.post("/slots/spin", { slot_id: "gates", amount_cents: 10 }));
  await play("plinko", () => api.post("/plinko/drop", { amount_cents: 10, rows: 12, risk: "medium" }));
  await play("roulette", () => api.post("/roulette/spin", { amount_cents: 10, bet_type: "red" }));
  await play("coinflip", () => api.post("/coinflip/flip", { amount_cents: 10, side: "heads" }));

  await fund(30);
  const shells = await play("shells-start", () => api.post("/shells/start", { amount_cents: 10, cups: 5 }));
  if (shells) {
    await play("shells-pick", () => api.post("/shells/pick", { game_id: shells.game.id, cup: 2 }));
  }

  await fund(40);
  const mines = await play("mines-start", () => api.post("/mines/start", { amount_cents: 10, mines: 2 }));
  if (mines) {
    let game = mines.game;
    for (let cell = 0; cell < 25 && game.status === "active"; cell += 1) {
      try {
        const res = await api.post("/mines/reveal", { game_id: game.id, cell });
        game = res.game;
        if (game.safe_picks >= 2) break;
      } catch {
        break;
      }
    }
    if (game.status === "active") {
      await play("mines-cashout", () => api.post("/mines/cashout", { game_id: game.id }));
    }
  }

  await fund(40);
  const stairs = await play("stairs-start", () => api.post("/stairs/start", { amount_cents: 10, lane: 2 }));
  if (stairs) {
    let game = stairs.game;
    for (let step = 0; step < 3 && game.status === "active"; step += 1) {
      const res = await api.post("/stairs/step", { game_id: game.id, lane: 1 + step });
      game = res.game;
    }
    if (game.status === "active") {
      await play("stairs-cashout", () => api.post("/stairs/cashout", { game_id: game.id }));
    }
  }

  await fund(620);
  await play("clicker-upgrade", () => api.post("/clicker/upgrade", { kind: "energy" }));

  const opened = await play("case-open", async () => {
    await fund(1350);
    return api.post("/cases/open", { case_id: "starter" });
  });
  if (opened) {
    await play("inventory", () => api.get("/inventory"));
  }

  return out;
})()`);

function fail(message) {
  console.error(`FAIL: ${message}`);
  process.exitCode = 1;
}

console.log(`Режим: ${report.mode}`);
if (report.mode !== "offline") fail("приложение не перешло в автономный режим");
if (!report.pill) fail("в шапке нет баланса");
if (report.balance !== 12500) fail(`стартовый баланс ${report.balance}, ожидался 12500`);

for (const route of report.routes) {
  const status = route.text > 60 && !route.empty ? "ok" : "FAIL";
  console.log(`  ${status.padEnd(4)} #/${route.route.padEnd(9)} текст ${route.text}, html ${route.html}`);
  if (status === "FAIL") fail(`экран #/${route.route} пустой`);
}

/* Новые кейсы и подарки должны быть доступны и в кейсах, и в апгрейде. */
const catalogCheck = await evaluate(`(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  location.hash = "#/cases";
  await sleep(500);
  const cases = Array.from(document.querySelectorAll(".case-card[data-open]")).map((el) => el.dataset.open);
  location.hash = "#/upgrade";
  await sleep(500);
  const targets = Array.from(document.querySelectorAll("[data-target]")).map((el) => el.dataset.target);
  location.hash = "#/slots";
  await sleep(500);
  const slots = Array.from(document.querySelectorAll(".slot-grid-item")).length;
  const names = Array.from(document.querySelectorAll(".slot-grid-item")).map((el) => el.textContent.trim());
  location.hash = "#/home";
  await sleep(200);
  return { cases, targets, slots, names };
})()`);
for (const id of ["sweet", "craft", "premium"]) {
  if (!catalogCheck.cases.includes(id)) fail(`кейс ${id} отсутствует в каталоге`);
}
for (const id of ["hypnolollipop", "artisanbrick", "preciouspeach"]) {
  if (!catalogCheck.targets.includes(id)) fail(`подарок ${id} недоступен как цель апгрейда`);
}
if (catalogCheck.slots !== 14) fail(`демо-автоматов ${catalogCheck.slots}, ожидалось 14`);
for (const name of ["The Dog House", "The Dog House Megaways", "The Dog House Multihold", "Gates of Olympus", "Sweet Bonanza", "Sweet Bonanza Xmas 2500", "Big Bass Bonanza", "Wolf Gold", "Sugar Rush", "Sweet Bonanza 1000", "Sugar Megarush", "Sugar Rush Super Scatter", "The Dog House Megaways 1000", "Gates of Olympus Super Scatter"]) {
  if (!catalogCheck.names.some((text) => text.includes(name))) fail(`демо ${name} отсутствует в каталоге`);
}
const notice = await evaluate(`document.querySelector(".pragmatic-notice")?.textContent || ""`);
if (!/не влия/i.test(notice)) fail("нет пометки, что демо не влияет на баланс");
console.log(`Каталог: кейсов ${catalogCheck.cases.length}, целей апгрейда ${catalogCheck.targets.length}, демо-автоматов ${catalogCheck.slots}`);

const decor = await evaluate(`(async () => {
  location.hash = "#/home";
  await new Promise((resolve) => setTimeout(resolve, 500));
  const art = document.querySelector(".game-card.theme-slots .game-art");
  const rect = art?.getBoundingClientRect();
  return {
    flags: document.querySelectorAll(".flag-btn, .mode-pill").length,
    garlands: document.querySelectorAll(".garland").length,
    winter: document.querySelectorAll(".ny-line").length,
    bottom: document.querySelectorAll("#bottomnav, .bottomnav").length,
    slotArt: rect ? { w: Math.round(rect.width), h: Math.round(rect.height) } : null,
  };
})()`);
if (decor.flags !== 0) fail(`в шапке остались зелёные флаги: ${decor.flags}`);
if (decor.garlands !== 0 || decor.winter !== 0) fail("зимние украшения не убраны");
if (decor.bottom !== 1) fail("нижняя панель не восстановлена");
if (!decor.slotArt || decor.slotArt.w <= decor.slotArt.h) fail("иконка слота не в форме обложки");

const demoModal = await evaluate(`(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  location.hash = "#/slots";
  await sleep(500);
  document.querySelector("[data-demo='doghouse']")?.click();
  await sleep(300);
  const frame = document.querySelector(".demo-slot-frame");
  const note = document.querySelector(".demo-slot-note")?.textContent || "";
  const fullscreen = Boolean(document.querySelector(".demo-fullscreen-overlay .modal-demo-slot"));
  const cover = (document.querySelector(".demo-slot-card .demo-slot-cover")?.naturalWidth || 0) > 0;
  const cards = Array.from(document.querySelectorAll(".demo-slot-card"));
  const posterUrls = cards.map((card) => card.querySelector(".demo-slot-cover")?.getAttribute("src") || "");
  const posterWidths = await Promise.all(posterUrls.map((url) => new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img.naturalWidth);
    img.onerror = () => resolve(0);
    img.src = url;
  })));
  const artRect = document.querySelector(".demo-slot-card .demo-slot-art")?.getBoundingClientRect();
  const portrait = Boolean(artRect && artRect.height > artRect.width);
  const closeX = Boolean(document.querySelector(".modal-demo-slot .modal-close"));
  const noReferrer = frame?.getAttribute("referrerpolicy") === "no-referrer";
  const hasExpand = Boolean(document.querySelector("[data-demo-expand]"));
  document.querySelector("[data-demo-expand]")?.click();
  const expanded = Boolean(document.querySelector(".demo-slot-expand .demo-slot-frame"));
  document.querySelector("[data-demo-exit]")?.click();
  const collapsed = !document.querySelector(".demo-slot-expand");
  document.querySelector("[data-demo-close]")?.click();
  return {
    url: frame?.src || "",
    note,
    fullscreen,
    cover,
    closeX,
    noReferrer,
    hasExpand,
    expanded,
    collapsed,
    cards: cards.length,
    postersOk: posterWidths.filter((w) => w > 0).length,
    allPosters: posterUrls.length > 0 && posterUrls.every((u) => u.includes("/assets/slots/posters/")),
    portrait,
  };
})()`);
if (!demoModal.url.includes("vs20doghouse")) fail(`демо-фрейм не открылся: ${demoModal.url}`);
if (!/не влияет/i.test(demoModal.note)) fail("в окне демо нет пометки про баланс");
if (!demoModal.fullscreen) fail("нет полноэкранного режима окна демо");
if (!demoModal.cover) fail("у демо-карточек не загрузилась обложка");
if (demoModal.cards !== 14) fail(`демо-карточек ${demoModal.cards}, ожидалось 14`);
if (!demoModal.allPosters) fail("не все демо-карточки используют постеры /assets/slots/posters/");
if (demoModal.postersOk !== 14) fail(`постеры загрузились не у всех: ${demoModal.postersOk}/14`);
if (!demoModal.portrait) fail("обложка демо-карточки не в портретном формате");
if (demoModal.closeX) fail("в окне демо остался крестик закрытия");
if (!demoModal.noReferrer) fail("iframe демо без referrerpolicy=no-referrer — игра не запустится");
if (!demoModal.hasExpand || !demoModal.expanded || !demoModal.collapsed) fail("кнопка «На весь экран» не переключает режим");

for (const action of report.actions) {
  console.log(
    `  ${action.ok ? "ok" : "FAIL"}  ${action.label.padEnd(16)} ${
      action.ok ? `баланс ${action.balance}` : action.error
    }`,
  );
  if (!action.ok) fail(`действие ${action.label}: ${action.error}`);
}
for (const error of report.errors) fail(`JS: ${error}`);

/* Crash: ждём фазу ставок, ставим с автовыводом, проверяем выплату. */
const crashResult = await evaluate(`(async () => {
  const mod = await import((() => { const u = new URL(document.querySelector('script[type="module"][src*="/js/app.js"]').src); return u.pathname.replace(/app\.js$/, "api.js") + u.search; })());
  const api = mod.api;
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const out = { events: 0, attempts: 0 };

  const socket = mod.openCrashSocket();
  const seen = [];
  socket.onmessage = (event) => {
    out.events += 1;
    try { seen.push(JSON.parse(event.data).state); } catch {}
  };
  await sleep(1200);
  out.socketStates = Array.from(new Set(seen));
  socket.close();

  for (let i = 0; i < 8; i += 1) {
    try { await api.post("/clicker/tap", { taps: 100 }); } catch { break; }
  }

  for (let attempt = 0; attempt < 3 && out.cashedOut == null; attempt += 1) {
    out.attempts = attempt + 1;
    let state = (await api.get("/crash/state")).state;
    const waitStart = Date.now();
    while (state !== "waiting" && Date.now() - waitStart < 20000) {
      await sleep(250);
      state = (await api.get("/crash/state")).state;
    }
    out.stateBeforeBet = state;
    if (state !== "waiting") return out;

    const before = (await api.get("/me")).me.balance_cents;
    const bet = await api.post("/crash/bet", { amount_cents: 50, auto_cashout: 1.02 });
    out.balanceBeforeBet = before;
    out.balanceAfterBet = bet.me.balance_cents;
    out.betsInRoom = bet.bets.length;

    const runStart = Date.now();
    while (state !== "running" && Date.now() - runStart < 15000) {
      await sleep(150);
      state = (await api.get("/crash/state")).state;
    }
    out.stateRunning = state;
    if (state !== "running") return out;

    const deadline = Date.now() + 9000;
    while (Date.now() < deadline) {
      const snap = await api.get("/crash/state");
      const mine = snap.bets.find((b) => !b.demo);
      if (mine && mine.cashed_out != null) {
        out.cashedOut = mine.cashed_out;
        out.balanceAfterCash = (await api.get("/me")).me.balance_cents;
        break;
      }
      if (snap.state === "crashed") break;
      await sleep(150);
    }
  }
  return out;
})()`);

console.log(
  `Crash: сокет ${crashResult.events} снимков (${(crashResult.socketStates || []).join(", ")}), фаза ${crashResult.stateBeforeBet}, попыток ${crashResult.attempts}, ставка ${crashResult.balanceBeforeBet} → ${crashResult.balanceAfterBet}, кэшаут ×${crashResult.cashedOut} → ${crashResult.balanceAfterCash}`,
);
if (!crashResult.events) fail("локальный сокет Crash не прислал снимков");
if (crashResult.stateBeforeBet !== "waiting") fail("Crash не перешёл в фазу ставок");
if (crashResult.stateRunning !== "running") fail("Crash не начал раунд");
if (!crashResult.cashedOut || crashResult.cashedOut <= 1) fail("кэшаут Crash не сработал");
if (!(crashResult.balanceAfterCash > crashResult.balanceBeforeBet)) {
  fail("кэшаут Crash не увеличил баланс");
}

/* Скриншоты «Напёрстков»: перемешивание, выбор чаши и открытый шарик. */
async function saveShot(file) {
  const data = await cdp.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(data.data, "base64"));
  console.log(`Скриншот: ${file}`);
}

const shellsUi = await evaluate(`(async () => {
  const mod = await import((() => { const u = new URL(document.querySelector('script[type="module"][src*="/js/app.js"]').src); return u.pathname.replace(/app\.js$/, "api.js") + u.search; })());
  const api = mod.api;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  location.hash = "#/shells";
  await sleep(600);
  document.querySelector('[data-cups="5"]').click();
  document.querySelector("#shellsAction").click();
  await sleep(340);
  return {
    cups: document.querySelectorAll(".shell-cup").length,
    shuffling: document.querySelectorAll(".shell-cup.is-shuffling").length,
    status: document.querySelector("#shellsStatus").textContent.trim(),
    balance: (await api.get("/me")).me.balance_cents,
  };
})()`);
if (shellsUi.cups !== 5) fail(`в напёрстках ${shellsUi.cups} чаш вместо 5`);
if (shellsUi.shuffling !== 5) fail("чаши не перемешиваются после старта");
console.log(`Напёрстки: чаш ${shellsUi.cups}, перемешивается ${shellsUi.shuffling}, статус «${shellsUi.status}»`);
await saveShot(path.resolve(path.dirname(SHOT), "offline-shells-shuffle.png"));

await evaluate(`(async () => { await new Promise((r) => setTimeout(r, 1900)); })()`);
const pickUi = await evaluate(`(async () => ({
  pickable: document.querySelectorAll(".shell-cup:not(:disabled)").length,
  status: document.querySelector("#shellsStatus").textContent.trim(),
}))()`);
if (pickUi.pickable !== 5) fail(`после перемешивания доступно ${pickUi.pickable} чаш вместо 5`);
console.log(`Напёрстки: выбор доступен (${pickUi.pickable}), статус «${pickUi.status}»`);
await saveShot(path.resolve(path.dirname(SHOT), "offline-shells-pick.png"));

const resultUi = await evaluate(`(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('[data-cup="2"]').click();
  await sleep(1500);
  return {
    lifted: document.querySelectorAll(".shell-cup.is-lifted").length,
    ball: document.querySelectorAll(".shell-ball.is-shown").length,
    status: document.querySelector("#shellsStatus").textContent.trim(),
    modal: Boolean(document.querySelector(".result-pop.show")),
  };
})()`);
if (resultUi.lifted < 1) fail("выбранная и выигрышная чаши не поднялись");
if (resultUi.ball !== 1) fail(`шарик показан ${resultUi.ball} раз вместо одного`);
console.log(
  `Напёрстки: поднято ${resultUi.lifted}, шарик ${resultUi.ball}, статус «${resultUi.status}», итог ${resultUi.modal}`,
);
await saveShot(path.resolve(path.dirname(SHOT), "offline-shells-result.png"));

/* NFT-кейс: клик по карточке открывает меню со списком подарков и выбором 1–10. */
await evaluate(`localStorage.clear()`);
await cdp.send("Page.navigate", { url: `http://127.0.0.1:${port}/#/cases` });
await new Promise((resolve) => setTimeout(resolve, 350));
const pickerUi = await evaluate(`(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const waitFor = async (fn, ms = 12000) => {
    const start = Date.now();
    while (!fn()) {
      if (Date.now() - start > ms) return false;
      await sleep(70);
    }
    return true;
  };
  const ready = await waitFor(() => document.querySelector('.case-card[data-open="starter"]'));
  if (!ready) return { error: "карточка кейса не появилась" };
  /* Сбрасываем офлайн-прогресс, чтобы баланс был ровно стартовым (12500). */
  const mod = await import((() => {
    const u = new URL(document.querySelector('script[type="module"][src*="/js/app.js"]').src);
    return u.pathname.replace(/app\.js$/, "api.js") + u.search;
  })());
  mod.offlineReset();
  await mod.api.get("/me");
  location.hash = "#/home";
  await sleep(160);
  location.hash = "#/cases";
  const readyFresh = await waitFor(() => document.querySelector('.case-card[data-open="starter"]'));
  if (!readyFresh) return { error: "кейсы не перерисовались после сброса" };
  const card = document.querySelector('.case-card[data-open="starter"]');
  card.click();
  const pickerShown = await waitFor(() => Boolean(document.querySelector(".modal-case-picker .case-picker")));
  const rows = Array.from(document.querySelectorAll(".case-pick-row"));
  const names = rows.map((r) => r.querySelector(".case-pick-info b")?.textContent.trim());
  const chances = rows.map((r) => r.querySelector(".case-pick-chance")?.textContent.trim());
  const qtyInput = document.querySelector("#pickerQty");
  const plus = document.querySelector('[data-qty-step="1"]');
  plus.click();
  const qtyAfterPlus = qtyInput.value;
  document.querySelector('[data-qty-set="10"]').click();
  const qtyAfterPreset = qtyInput.value;
  const label10 = document.querySelector("#pickerOpenLabel").textContent.trim();
  const total10 = document.querySelector("#pickerTotal").textContent.trim();
  const disabledAt10 = document.querySelector("#pickerOpenBtn").disabled;
  qtyInput.value = "99";
  qtyInput.dispatchEvent(new Event("input", { bubbles: true }));
  const clamped = qtyInput.value;
  document.querySelector('[data-qty-set="2"]').click();
  const label2 = document.querySelector("#pickerOpenLabel").textContent.trim();
  document.querySelector("#pickerOpenBtn").click();
  const reelInPicker = await waitFor(() => document.querySelectorAll(".modal-case-picker .case-reel-viewport").length === 2);
  const reelsVisible = document.querySelectorAll(".case-multi-reel-stage .case-reel-viewport").length;
  const listHidden =
    document.querySelector(".case-picker-list-wrap")?.hidden === true &&
    document.querySelector(".case-picker-side")?.hidden === true;
  const batchShown = await waitFor(
    () => document.querySelectorAll(".case-batch-card").length === 2 && document.querySelector(".case-batch-actions"),
  );
  const cards = document.querySelectorAll(".case-batch-card").length;
  const cardsInPicker = Boolean(document.querySelector(".modal-case-picker .case-batch-card"));
  const hasSell = Boolean(document.querySelector("[data-batch-sell]"));
  const hasKeep = Boolean(document.querySelector("[data-batch-keep]"));
  document.querySelector("[data-batch-keep]")?.click();
  await sleep(260);
  return {
    pickerShown, rowCount: rows.length, names, chances,
    qtyAfterPlus, qtyAfterPreset, label10, total10, disabledAt10, clamped, label2,
    reelInPicker, reelsVisible, listHidden, batchShown, cards, cardsInPicker, hasSell, hasKeep,
    modalClosed: !document.querySelector(".modal-case-picker"),
  };
})()`);
if (pickerUi.error) fail(`NFT-меню: ${pickerUi.error}`);
if (!pickerUi.pickerShown || pickerUi.rowCount !== 12) fail(`NFT-меню: строк подарков ${pickerUi.rowCount}, ожидалось 12`);
if (!pickerUi.chances.every((c) => /%$/.test(c))) fail("NFT-меню: у подарков нет шансов");
if (pickerUi.qtyAfterPlus !== "2") fail(`NFT-меню: + дал ${pickerUi.qtyAfterPlus}, ожидалось 2`);
if (pickerUi.qtyAfterPreset !== "10") fail(`NFT-меню: пресет 10 дал ${pickerUi.qtyAfterPreset}`);
if (!pickerUi.label10.includes("10 кейсов") || pickerUi.disabledAt10) fail(`NFT-меню: на 10 кейсов кнопка/подпись <${pickerUi.label10}>, disabled=${pickerUi.disabledAt10}`);
if (pickerUi.clamped !== "10") fail(`NFT-меню: ввод 99 ограничился значением ${pickerUi.clamped}`);
if (!pickerUi.reelInPicker || !pickerUi.listHidden) fail("NFT-меню: список не скрылся или ленты не появились в меню");
if (pickerUi.reelsVisible !== 2) fail(`NFT-меню: одновременных лент ${pickerUi.reelsVisible}, ожидалось 2`);
if (!pickerUi.batchShown || pickerUi.cards !== 2) fail(`NFT-меню: пакетное открытие показало ${pickerUi.cards} карточек`);
if (!pickerUi.cardsInPicker) fail("NFT-меню: результаты пакета показаны вне меню кейса");
if (!pickerUi.hasSell || !pickerUi.hasKeep) fail("NFT-меню: нет кнопок продажи/забора пакета");
if (!pickerUi.modalClosed) fail("NFT-меню: окно не закрылось после «Забрать всё»");
console.log(
  `NFT-меню: подарков ${pickerUi.rowCount}, шанс первого <${pickerUi.chances[0]}>, ` +
    `qty 2 → <${pickerUi.label2}>, 10 → <${pickerUi.label10}> (${pickerUi.total10}); ` +
    `лент в меню ${pickerUi.reelsVisible}, список скрыт ${pickerUi.listHidden}; ` +
    `пакет: карточек ${pickerUi.cards} в меню, закрыто ${pickerUi.modalClosed}`,
);

/* Одиночное открытие: лента и результат тоже показываются в том же меню. */
const singleUi = await evaluate(`(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const waitFor = async (fn, ms = 14000) => {
    const start = Date.now();
    while (!fn()) {
      if (Date.now() - start > ms) return false;
      await sleep(70);
    }
    return true;
  };
  document.querySelector('.case-card[data-open="starter"]')?.click();
  await sleep(300);
  document.querySelector("#pickerOpenBtn")?.click();
  const reel = await waitFor(() => Boolean(document.querySelector(".modal-case-picker .case-reel-viewport")));
  const loadingGone = !document.querySelector(".case-picker-stage .case-stage-loading");
  const result = await waitFor(() => Boolean(document.querySelector(".modal-case-picker .case-result")));
  const listHidden = document.querySelector(".case-picker-list-wrap")?.hidden === true;
  const singleModal = !document.querySelector(".modal-case:not(.modal-case-picker)");
  const hasActions = Boolean(document.querySelector("[data-reveal='sell']") && document.querySelector("[data-reveal='keep']"));
  document.querySelector("[data-reveal='keep']")?.click();
  await sleep(260);
  return { reel, loadingGone, result, listHidden, singleModal, hasActions,
    closed: !document.querySelector(".modal-case-picker") };
})()`);
if (!singleUi.reel || !singleUi.loadingGone) fail("NFT-меню: одиночная прокрутка не заменила список");
if (!singleUi.result || !singleUi.hasActions) fail("NFT-меню: результат одиночного открытия не появился в меню");
if (!singleUi.listHidden || !singleUi.singleModal) fail("NFT-меню: открылось второе окно вместо прокрутки в меню");
if (!singleUi.closed) fail("NFT-меню: меню не закрылось после «Забрать»");
console.log(`NFT-меню: одиночная лента → результат в том же окне, закрыто ${singleUi.closed}`);

/* Скриншоты меню кейса и результата пакетного открытия для визуальной проверки вёрстки. */
await evaluate(`(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('.case-card[data-open="starter"]')?.click();
  await sleep(500);
  document.querySelector('[data-qty-set="2"]')?.click();
  await sleep(200);
})()`);
await saveShot(path.resolve(path.dirname(SHOT), "offline-case-picker.png"));
await evaluate(`(async () => {
  document.querySelector("[data-picker-close]")?.click();
  await new Promise((r) => setTimeout(r, 300));
})()`);

const reelsShotState = await evaluate(`(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('.case-card[data-open="starter"]')?.click();
  await sleep(400);
  document.querySelector('[data-qty-set="2"]')?.click();
  await sleep(150);
  document.querySelector("#pickerOpenBtn")?.click();
  const start = Date.now();
  while (document.querySelectorAll(".case-multi-reel-stage .case-reel-viewport").length < 2 && Date.now() - start < 8000) await sleep(80);
  await sleep(900);
  return { reels: document.querySelectorAll(".case-multi-reel-stage .case-reel-viewport").length };
})()`);
if (reelsShotState.reels !== 2) fail(`NFT-меню: для скриншота одновременных лент ${reelsShotState.reels}`);
await saveShot(path.resolve(path.dirname(SHOT), "offline-case-batch-reels.png"));
const batchShotState = await evaluate(`(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const start = Date.now();
  while (document.querySelectorAll(".case-batch-card").length < 2 && Date.now() - start < 8000) await sleep(80);
  await sleep(650);
  return { cards: document.querySelectorAll(".case-batch-card").length };
})()`);
if (batchShotState.cards !== 2) fail(`NFT-меню: для скриншота пакета карточек ${batchShotState.cards}`);
/* Картинки подарков не должны обрезаться: высота gift-art равна высоте area. */
const artFit = await evaluate(`(() => {
  const art = document.querySelector(".case-batch-art");
  const gift = art?.querySelector(".gift-art");
  if (!art || !gift) return { error: "нет_area_подарка" };
  const a = art.getBoundingClientRect();
  const g = gift.getBoundingClientRect();
  return { artH: a.height, giftH: g.height, giftTop: g.top - a.top, giftBottom: a.bottom - g.bottom };
})()`);
if (artFit.error) fail(`NFT-меню: ${artFit.error}`);
if (artFit.giftH > artFit.artH + 1 || artFit.giftTop < -1 || artFit.giftBottom < -1) {
  fail(`NFT-меню: подарок обрезан: ${JSON.stringify(artFit)}`);
}
await saveShot(path.resolve(path.dirname(SHOT), "offline-case-batch.png"));
await evaluate(`(async () => {
  document.querySelector("[data-batch-keep]")?.click();
  await new Promise((r) => setTimeout(r, 300));
})()`);

/* Скриншоты ленты прокрутки и результата прямо в меню кейса. */
const reelShotState = await evaluate(`(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('.case-card[data-open="starter"]')?.click();
  await sleep(350);
  document.querySelector("#pickerOpenBtn")?.click();
  const start = Date.now();
  while (!document.querySelector(".modal-case-picker .case-reel-viewport") && Date.now() - start < 8000) await sleep(80);
  await sleep(1400);
  return { reel: Boolean(document.querySelector(".modal-case-picker .case-reel-viewport")) };
})()`);
if (!reelShotState.reel) fail("NFT-меню: лента для скриншота не появилась");
await saveShot(path.resolve(path.dirname(SHOT), "offline-case-picker-reel.png"));
const resultShotState = await evaluate(`(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const start = Date.now();
  while (!document.querySelector(".modal-case-picker .case-result") && Date.now() - start < 12000) await sleep(80);
  await sleep(450);
  return { result: Boolean(document.querySelector(".modal-case-picker .case-result")) };
})()`);
if (!resultShotState.result) fail("NFT-меню: результат для скриншота не появился");
await saveShot(path.resolve(path.dirname(SHOT), "offline-case-picker-result.png"));
await evaluate(`(async () => {
  document.querySelector("[data-reveal='keep']")?.click();
  await new Promise((r) => setTimeout(r, 300));
})()`);

/* Возвращаемся на главную и снимаем экран. */
await evaluate(`(async () => { location.hash = "#/home"; await new Promise((r) => setTimeout(r, 600)); })()`);
const shot = await cdp.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
fs.mkdirSync(path.dirname(SHOT), { recursive: true });
fs.writeFileSync(SHOT, Buffer.from(shot.data, "base64"));
console.log(`Скриншот: ${SHOT}`);

for (const error of pageErrors) fail(`console: ${error}`);

cdp.close();
edge.kill();
server.close();
await new Promise((resolve) => setTimeout(resolve, 300));
try {
  fs.rmSync(profile, { recursive: true, force: true });
} catch {
  /* профиль ещё занят — не критично */
}

if (process.exitCode) {
  console.error("\nOFFLINE BROWSER FAIL");
  process.exit(1);
}
console.log("\nOFFLINE BROWSER OK");
process.exit(0);
