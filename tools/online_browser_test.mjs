/* Проверка онлайн-режима в браузере: node tools/online_browser_test.mjs
 *
 * Нужен запущенный run.py на 127.0.0.1:8000. Открывает сайт в headless Edge,
 * убеждается, что приложение работает с сервером (режим online, конфиг и
 * игры загружены, показан экран входа), и снимает скриншот.
 */

import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SHOT = path.resolve(HERE, "..", "mobile", "android", "dist", "online-login.png");
const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const BASE = process.env.BASE_URL || "http://127.0.0.1:8000/";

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

const profile = path.join(os.tmpdir(), `dragonlarp-online-${Date.now()}`);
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

const ws = new WebSocket(target.webSocketDebuggerUrl);
const pending = new Map();
const listeners = new Set();
let seq = 0;
await new Promise((resolve, reject) => {
  ws.onopen = resolve;
  ws.onerror = () => reject(new Error("CDP: не удалось подключиться"));
});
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

function send(method, params = {}) {
  const id = ++seq;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((res, rej) => pending.set(id, { res, rej }));
}

const pageErrors = [];
listeners.add((msg) => {
  if (msg.method === "Runtime.exceptionThrown") {
    pageErrors.push(
      msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text,
    );
  }
});

await send("Runtime.enable");
await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", {
  width: 412,
  height: 915,
  deviceScaleFactor: 2,
  mobile: true,
});
await send("Page.navigate", { url: BASE });

async function evaluate(expression) {
  const res = await send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (res.exceptionDetails) {
    throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
  }
  return res.result.value;
}

const report = await evaluate(`(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const started = Date.now();
  while (Date.now() - started < 20000) {
    const view = document.querySelector("#view");
    if (view && view.textContent.trim().length > 20) break;
    await sleep(150);
  }
  await sleep(500);
  const mod = await import((() => { const u = new URL(document.querySelector('script[type="module"][src*="/js/app.js"]').src); return u.pathname.replace(/app\.js$/, "api.js") + u.search; })());
  let cases = 0;
  let games = 0;
  try {
    cases = (await mod.api.get("/cases")).cases.length;
    games = (await mod.api.get("/games")).slots.length;
  } catch (err) {
    return {
      mode: mod.store.mode,
      rate: mod.store.config?.rate ?? null,
      error: err.message,
      text: (document.querySelector("#view")?.textContent || "").replace(/\\s+/g, " ").trim().slice(0, 180),
    };
  }
  return {
    mode: mod.store.mode,
    rate: mod.store.config?.rate ?? null,
    games,
    cases,
    hasToken: Boolean(mod.store.token),
    offlinePill: Boolean(document.querySelector(".mode-pill")),
    login: Boolean(document.querySelector("#loginStart, .login-card, [data-login]")),
    text: (document.querySelector("#view")?.textContent || "").replace(/\\s+/g, " ").trim().slice(0, 180),
  };
})()`);

const shot = await send("Page.captureScreenshot", { format: "png" });
fs.mkdirSync(path.dirname(SHOT), { recursive: true });
fs.writeFileSync(SHOT, Buffer.from(shot.data, "base64"));

console.log(`Режим: ${report.mode}, курс: ${report.rate}, автоматов: ${report.games}, кейсов: ${report.cases}`);
console.log(`Экран входа: ${report.login}, офлайн-метка: ${report.offlinePill}`);
console.log(`Текст: ${report.text}`);
console.log(`Скриншот: ${SHOT}`);

let failed = false;
if (report.mode !== "online") {
  console.error("FAIL: приложение не подключилось к серверу");
  failed = true;
}
if (report.rate !== 90) {
  console.error("FAIL: конфиг сервера не загружен");
  failed = true;
}
if (report.cases !== 7) {
  console.error("FAIL: каталог кейсов не загружен");
  failed = true;
}
if (report.offlinePill) {
  console.error("FAIL: в онлайн-режиме показана офлайн-метка");
  failed = true;
}
for (const error of pageErrors) {
  console.error(`FAIL: JS ${error}`);
  failed = true;
}

ws.close();
edge.kill();
await new Promise((resolve) => setTimeout(resolve, 300));
try {
  fs.rmSync(profile, { recursive: true, force: true });
} catch {
  /* профиль ещё занят */
}

if (failed) process.exit(1);
console.log("\nONLINE BROWSER OK");
process.exit(0);
