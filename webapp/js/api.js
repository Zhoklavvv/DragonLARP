/* API-клиент, состояние пользователя и форматирование денег. */

import { offlineBoot, offlineCall, offlineCrashSocket, offlineProfile, offlineReset } from "./offline/api.js?v=20261217q";
import storage from "./storage.js?v=20261217q";

export const store = {
  config: null,
  games: null,
  me: null,
  token: null,
  route: "home",
  /* "online" — обычный сервер, "offline" — движок внутри приложения. */
  mode: "online",
};

const TOKEN_KEY = "dm_token";
const MODE_KEY = "dm_mode";
const listeners = new Set();

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

/* Автономное приложение (Android/iOS/PWA) открывается вне Telegram,
   поэтому подписанного initData там нет — нужен вход по коду через бота. */
export class AuthRequired extends Error {
  constructor() {
    super("Нужен вход через Telegram");
    this.name = "AuthRequired";
  }
}

export function onMe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function setMe(me) {
  if (!me) return;
  store.me = me;
  for (const fn of listeners) {
    try {
      fn(me);
    } catch (err) {
      console.error(err);
    }
  }
}

function readToken() {
  try {
    return storage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function saveToken(token) {
  try {
    if (token) storage.setItem(TOKEN_KEY, token);
    else storage.removeItem(TOKEN_KEY);
  } catch {
    /* приватный режим */
  }
}

/* Сохраняет сессию, полученную вне Telegram (вход по коду). */
export function saveSession(token, me) {
  store.token = token;
  saveToken(token);
  if (me) setMe(me);
}

const REQUEST_TIMEOUT_MS = 15000;

/* Автономный режим включается сам, когда сервер недоступен, либо вручную:
   ?offline=1 в адресе или dm_mode=offline в localStorage. */
export function setMode(mode) {
  try {
    if (mode === "offline") storage.setItem(MODE_KEY, "offline");
    else storage.removeItem(MODE_KEY);
  } catch {
    /* приватный режим */
  }
}

function storedMode() {
  try {
    return storage.getItem(MODE_KEY);
  } catch {
    return null;
  }
}

async function request(method, path, body, { timeoutMs = REQUEST_TIMEOUT_MS } = {}) {
  if (store.mode === "offline") {
    try {
      const data = await offlineCall(method, path, body);
      if (data && data.me) setMe(data.me);
      return data;
    } catch (err) {
      throw new ApiError(err?.message || "Ошибка автономного режима", err?.status || 400);
    }
  }
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (store.token) headers.Authorization = `Bearer ${store.token}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let res;
    try {
      res = await fetch("/api" + path, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
    } catch (err) {
      if (err?.name === "AbortError") {
        throw new ApiError("Сервер не ответил за 15 секунд. Проверь соединение и попробуй ещё раз.", 0);
      }
      throw new ApiError("Сервер недоступен. Проверь, что он запущен.", 0);
    }
    let data = null;
    try {
      data = await res.json();
    } catch {
      /* пустой ответ */
    }
    if (!res.ok) {
      if (res.status === 401 && store.token) {
        saveToken(null);
        store.token = null;
      }
      throw new ApiError(data?.detail || `Ошибка ${res.status}`, res.status);
    }
    if (data && data.me) setMe(data.me);
    return data;
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  get: (path) => request("GET", path),
  post: (path, body) => request("POST", path, body ?? {}),
};

function telegram() {
  return window.Telegram?.WebApp || null;
}

/* Telegram кладёт подписанный initData в launch-параметры URL
   (#tgWebAppData=...). Читаем их сами, чтобы вход не зависел от того,
   успел ли загрузиться внешний telegram-web-app.js. */
function launchInitData() {
  const parts = [location.hash.replace(/^#/, ""), location.search.replace(/^\?/, "")].filter(Boolean);
  if (!parts.length) return "";
  try {
    return new URLSearchParams(parts.join("&")).get("tgWebAppData") || "";
  } catch {
    return "";
  }
}

function insideTelegram() {
  return Boolean(
    launchInitData() ||
      window.TelegramWebviewProxy ||
      window.TelegramWebviewProxyProto ||
      /Telegram/i.test(navigator.userAgent || ""),
  );
}

async function waitForTelegram(timeoutMs = 4000) {
  if (window.Telegram?.WebApp) return window.Telegram.WebApp;
  if (!insideTelegram()) return null;
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    if (window.Telegram?.WebApp) return window.Telegram.WebApp;
  }
  return null;
}

/* --------------------------------------------------------- вход по коду (вне Telegram) */

function deviceLabel() {
  const ua = navigator.userAgent || "";
  const kind = /DragonLARPApp/.test(ua) ? "app" : "web";
  const platform = navigator.platform || navigator.userAgentData?.platform || "";
  return `${kind} ${platform}`.trim().slice(0, 100);
}

export async function deviceLoginStart() {
  return request("POST", "/auth/device/start", { device: deviceLabel() });
}

export async function deviceLoginPoll(code) {
  return request("POST", "/auth/device/poll", { code });
}

function clearLaunchHash() {
  if (!location.hash.includes("tgWebAppData=")) return;
  try {
    history.replaceState(null, "", location.pathname + location.search);
  } catch {
    /* старый WebView без history.replaceState */
  }
}

/* Локальный профиль: баланс, инвентарь и история лежат в памяти устройства. */
function enterOffline() {
  store.mode = "offline";
  store.token = "offline";
  const boot = offlineBoot();
  store.config = boot.config;
  store.games = boot.games;
  setMe(boot.me);
  clearLaunchHash();
}

export { offlineProfile, offlineReset };

export function openCrashSocket() {
  if (store.mode === "offline") return offlineCrashSocket();
  const proto = location.protocol === "https:" ? "wss:" : "ws:";
  return new WebSocket(
    `${proto}//${location.host}/api/ws/crash?token=${encodeURIComponent(store.token)}`,
  );
}

export async function initApi() {
  const forcedOffline =
    new URLSearchParams(location.search).get("offline") === "1" || storedMode() === "offline";
  if (forcedOffline) {
    enterOffline();
    return;
  }

  /* Сначала решаем, есть ли сервер. В APK и PWA без бэкенда ответ 404,
     и приложение сразу уходит в автономный режим — без ожидания Telegram. */
  try {
    store.config = await request("GET", "/config", undefined, { timeoutMs: 5000 });
  } catch (err) {
    /* 0 — сеть/таймаут, 404 — статическая сборка без бэкенда (APK, PWA). */
    if (err?.status === 0 || err?.status === 404) {
      enterOffline();
      return;
    }
    throw err;
  }

  const launchData = launchInitData();
  // Если launch-параметры уже в URL, вход не ждём внешний telegram-web-app.js.
  const tg = telegram() || (launchData ? null : await waitForTelegram());
  if (tg) {
    try {
      tg.ready();
      tg.expand();
      tg.setHeaderColor?.("#ededee");
      tg.setBackgroundColor?.("#ededee");
      tg.disableVerticalSwipes?.();
      tg.enableClosingConfirmation?.();
    } catch {
      /* старые клиенты Telegram */
    }
  }

  store.token = readToken();
  if (store.token) {
    try {
      const me = await api.get("/me");
      setMe(me.me);
    } catch {
      store.token = null;
      saveToken(null);
    }
  }

  if (!store.token) {
    const initData = tg?.initData || launchData;
    if (!initData) {
      if (insideTelegram()) {
        throw new ApiError(
          "Telegram не передал данные входа. Закрой мини-приложение и открой его заново.",
          0,
        );
      }
      if (!store.config.dev_mode) throw new AuthRequired();
    }
    const auth = await request("POST", "/auth", {
      init_data: initData,
      dev: !initData && Boolean(store.config.dev_mode),
    });
    store.token = auth.token;
    saveToken(auth.token);
    setMe(auth.me);
  }

  clearLaunchHash();
  store.games = await api.get("/games");
}

/* ---------------------------------------------------------------- деньги */

export function currency() {
  return store.me?.currency || "USD";
}

export function rate() {
  return store.config?.rate || 90;
}

export function fromCents(cents) {
  const usd = cents / 100;
  return currency() === "RUB" ? usd * rate() : usd;
}

export function toCents(value) {
  const usd = currency() === "RUB" ? value / rate() : value;
  return Math.round(usd * 100);
}

const nf = (min, max) =>
  new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: min,
    maximumFractionDigits: max,
  });

export function fmtIn(cents, cur, { compact = false } = {}) {
  const usd = (Number(cents) || 0) / 100;
  const value = cur === "RUB" ? usd * rate() : usd;
  const symbol = cur === "RUB" ? "₽" : "$";
  const digits = cur === "RUB" ? 0 : 2;
  let text;
  if (compact && Math.abs(value) >= 100_000) {
    text = new Intl.NumberFormat("ru-RU", {
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(value);
  } else {
    text = nf(digits, digits).format(value);
  }
  return cur === "RUB" ? `${text} ${symbol}` : `${symbol}${text}`;
}

export function fmt(cents, opts = {}) {
  return fmtIn(cents, currency(), opts);
}

export function fmtSigned(cents) {
  const value = Number(cents) || 0;
  const sign = value > 0 ? "+" : "";
  return sign + fmt(value);
}

export function inputValue(cents) {
  const value = fromCents(Number(cents) || 0);
  return currency() === "RUB" ? String(Math.round(value)) : value.toFixed(2);
}

export function parseAmount(raw) {
  if (typeof raw === "number") raw = String(raw);
  const cleaned = String(raw)
    .replace(/\s/g, "")
    .replace(",", ".")
    .replace(/[^\d.]/g, "");
  const value = Number.parseFloat(cleaned);
  if (!Number.isFinite(value) || value < 0) return 0;
  return toCents(value);
}

export function minBet() {
  return store.config?.min_bet_cents || 1;
}

export function maxBet() {
  // Верхнего лимита ставки нет: максимум ограничен только балансом игрока.
  return Math.max(0, Math.floor(Number(store.me?.balance_cents) || 0));
}

export function clampBet(cents) {
  return Math.max(minBet(), Math.min(Math.round(cents), maxBet()));
}

export function chipAmounts() {
  return currency() === "RUB" ? [1, 10, 100] : [1, 10, 100];
}

export function haptic(kind = "light") {
  const h = telegram()?.HapticFeedback;
  if (!h) return;
  try {
    if (kind === "success" || kind === "error" || kind === "warning") {
      h.notificationOccurred(kind);
    } else {
      h.impactOccurred(kind);
    }
  } catch {
    /* noop */
  }
}

export function telegramUser() {
  try {
    return telegram()?.initDataUnsafe?.user || null;
  } catch {
    return null;
  }
}
