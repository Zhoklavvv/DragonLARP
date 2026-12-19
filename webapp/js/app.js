/* Точка входа SPA: шапка, меню, роутер. */

import { api, AuthRequired, deviceLoginPoll, deviceLoginStart, fmtIn, initApi, onMe, saveSession, store } from "./api.js?v=20261217h";
import { isMuted, onSoundChange, play, toggleSound } from "./sound.js?v=20261217h";
import {
  avatarHtml,
  closeModal,
  escapeHtml,
  hideGameResult,
  icon,
  logo,
  openModal,
  setActiveNav,
  toast,
} from "./ui.js?v=20261217h";
import * as home from "./views/home.js?v=20261217h";
import * as slots from "./views/slots.js?v=20261217h";
import * as slot from "./views/slot.js?v=20261217h";
import * as plinko from "./views/plinko.js?v=20261217h";
import * as crash from "./views/crash.js?v=20261217h";
import * as mines from "./views/mines.js?v=20261217h";
import * as clicker from "./views/clicker.js?v=20261217h";
import * as profile from "./views/profile.js?v=20261217h";
import * as stairs from "./views/stairs.js?v=20261217h";
import * as roulette from "./views/roulette.js?v=20261217h";
import * as coinflip from "./views/coinflip.js?v=20261217h";
import * as shells from "./views/shells.js?v=20261217h";
import * as cases from "./views/cases.js?v=20261217h";
import * as upgrade from "./views/upgrade.js?v=20261217h";

const VIEWS = {
  home,
  slots,
  slot,
  plinko,
  crash,
  mines,
  stairs,
  roulette,
  coinflip,
  shells,
  cases,
  upgrade,
  clicker,
  profile,
};
let cleanup = null;
let currentKey = null;
let routeSeq = 0;

const NAV = [
  { id: "home", label: "Главная", icon: "home", href: "#/home" },
  { id: "slots", label: "Слоты", icon: "grid", href: "#/slots" },
  { id: "crash", label: "Crash", icon: "rocket", href: "#/crash" },
  { id: "clicker", label: "Кликер", icon: "coin", href: "#/clicker" },
  { id: "profile", label: "Профиль", icon: "user", href: "#/profile" },
];

const GAME_LINKS = [
  { id: "stairs", label: "Stairs", icon: "stairs", href: "#/stairs" },
  { id: "roulette", label: "Рулетка", icon: "wheel", href: "#/roulette" },
  { id: "coinflip", label: "Монетка", icon: "flip", href: "#/coinflip" },
  { id: "shells", label: "Напёрстки", icon: "shells", href: "#/shells" },
  { id: "plinko", label: "Plinko", icon: "plinko", href: "#/plinko" },
  { id: "mines", label: "Miner", icon: "bomb", href: "#/mines" },
  { id: "cases", label: "NFT-кейсы", icon: "case", href: "#/cases" },
  { id: "upgrade", label: "NFT-Апгрейд", icon: "upgrade", href: "#/upgrade" },
];

const TOP_NAV = [
  NAV[0],
  NAV[1],
  GAME_LINKS[0],
  GAME_LINKS[1],
  NAV[2],
  NAV[3],
];

function currencyFlag() {
  return store.me?.currency === "RUB" ? "🇷🇺" : "🇺🇸";
}

function soundGlyph() {
  return icon(isMuted() ? "mute" : "sound", 19);
}

function renderHeader() {
  const topbar = document.getElementById("topbar");
  topbar.innerHTML = `
    <a class="brand" href="#/home" aria-label="Dragon LARP">
      <span class="brand-mark">${logo(46)}</span>
      <span class="brand-word"><span>DRAGON</span><span>LARP</span></span>
    </a>
    <nav class="topnav">
      ${TOP_NAV.map((n) => `<a href="${n.href}" data-nav="${n.id}">${n.label}</a>`).join("")}
    </nav>
    <div class="top-right">
      ${store.mode === "offline" ? `<button class="mode-pill" id="modePill" type="button" title="Автономный режим: игра идёт без сервера, прогресс хранится в телефоне" aria-label="Автономный режим"><span>офлайн</span></button>` : ""}
      <button class="balance-pill" id="balancePill" type="button" aria-label="Сменить валюту">
        <span class="balance-cur" id="balanceCur">${store.me?.currency === "RUB" ? "₽" : "$"}</span>
        <span class="balance-val" id="balanceVal">0</span>
        ${icon("down", 14)}
      </button>
      <a class="top-avatar" href="#/profile" id="topAvatar" aria-label="Профиль"></a>
      <button class="sound-btn" id="soundBtn" type="button" aria-label="${isMuted() ? "Включить звук" : "Выключить звук"}" title="Звук">${soundGlyph()}</button>
      <button class="flag-btn" id="flagBtn" type="button" aria-label="Валюта">${currencyFlag()}</button>
    </div>`;
  document.getElementById("balancePill").addEventListener("click", openCurrencyModal);
  document.getElementById("flagBtn").addEventListener("click", openCurrencyModal);
  document.getElementById("modePill")?.addEventListener("click", () => {
    toast(
      "Автономный режим: сервер не нужен, баланс и инвентарь хранятся в этом устройстве",
      "info",
      4000,
    );
  });
  document.getElementById("soundBtn").addEventListener("click", () => {
    const muted = toggleSound();
    if (!muted) play("click");
    toast(muted ? "Звук выключен" : "Звук включён", "info", 1500);
  });
  updateBalance();
}

function updateBalance() {
  const val = document.getElementById("balanceVal");
  const cur = document.getElementById("balanceCur");
  const av = document.getElementById("topAvatar");
  if (!val || !store.me) return;
  val.textContent = fmtIn(store.me.balance_cents, store.me.currency, { compact: true });
  cur.textContent = store.me.currency === "RUB" ? "₽" : "$";
  const flag = document.getElementById("flagBtn");
  if (flag) flag.textContent = currencyFlag();
  if (av) {
    av.innerHTML = avatarHtml(store.me.first_name, "avatar-top");
  }
}

function renderSidebar() {
  const items = [
    NAV[0],
    NAV[1],
    NAV[2],
    ...GAME_LINKS,
    NAV[4],
  ];
  document.getElementById("sidebar").innerHTML = `
    <a class="side-logo" href="#/home" aria-label="Dragon LARP">${logo(40)}</a>
    <div class="side-nav">
      ${items
        .map(
          (n) => `<a class="side-link" href="${n.href}" data-nav="${n.id}" aria-label="${n.label}">
            ${icon(n.icon, 22)}<span class="side-tip">${n.label}</span>
          </a>`,
        )
        .join("")}
    </div>
    <div class="side-bottom">
      <button class="side-link" id="sideHelp" type="button" aria-label="Правила">
        ${icon("help", 22)}<span class="side-tip">Правила</span>
      </button>
      <a class="side-link" href="#/clicker" data-nav="clicker" aria-label="Кликер">
        ${icon("coin", 22)}<span class="side-tip">Заработок</span>
      </a>
    </div>`;
  document.getElementById("sideHelp")?.addEventListener("click", openRules);
}

function renderBottomNav() {
  document.getElementById("bottomnav").innerHTML = NAV.map(
    (n) => `<a href="${n.href}" data-nav="${n.id}" class="bottom-link">
      ${icon(n.icon, 22)}<span>${n.label}</span>
    </a>`,
  ).join("");
}

function renderFooter() {
  document.getElementById("footer").innerHTML = `
    <div class="footer-inner">
      <span>© 2026 Dragon LARP · демо</span>
      <span class="footer-sep">•</span>
      <span>Виртуальная валюта, без реальных ставок</span>
      <span class="footer-sep">•</span>
      <button class="footer-link" id="footerRules" type="button">Правила и ответственная игра</button>
      <span class="age-badge">18+</span>
    </div>`;
  document.getElementById("footerRules")?.addEventListener("click", openRules);
}

function openRules() {
  openModal(`
    <div class="rules-modal">
      <h2>Как это работает</h2>
      <p>Dragon LARP — демо-казино с виртуальными деньгами. Реальных ставок, депозитов и выплат здесь нет: весь баланс — игровая валюта.</p>
      <ul>
        <li><b>Кликер</b> — тапай по дракону, получай центы, покупай силу клика, энергию и автоклик. Это основной способ заработать.</li>
        <li><b>Слоты</b> — поле 7×7, выигрывают 10 и более одинаковых символов в любом месте. RTP 96.03%.</li>
        <li><b>Plinko</b> — шарик, ряды и множители. RTP около 97%.</li>
        <li><b>Crash</b> — общий раунд, множитель растёт; забери до краша. RTP около 97%.</li>
        <li><b>Miner</b> — открывай клетки, обходи мины, забирай множитель. RTP 97%.</li>
        <li><b>Stairs</b> — выбирай одну из 7 дорожек и поднимайся на 12 шагов; камень на твоей дорожке сжигает ставку. RTP около 97%.</li>
        <li><b>Рулетка</b> — 15 секторов: красное, чёрное и зеро. Ставки на цвет (×2.08) или точное число (×14.55). RTP около 97%.</li>
        <li><b>Монетка</b> — орёл или решка, выплата ×1.94. RTP 97%.</li>
        <li><b>Напёрстки</b> — 3, 5 или 8 чаш и шарик под одной. После перемешивания выбери чашу: угадал — выплата ×2.91, ×4.85 или ×7.76. RTP 97%.</li>
        <li><b>NFT-кейсы</b> — открывай кейсы и получай подарки Telegram с анимациями в инвентарь. Подарок можно продать в баланс или отправить в NFT-апгрейд. RTP кейсов 96.7–97.4%.</li>
        <li><b>NFT-Апгрейд</b> — выбери свои подарки и/или сумму баланса, затем цель подороже. Шанс = ставка × 0.97 / цена цели (не больше 95%; при большей ставке шанс фиксируется на 95%, лимита на сумму нет). Стрелка на статичном колесе показывает исход: при успехе предмет из цели падает в инвентарь, при неудаче ставка сгорает.</li>
        <li><b>Звук</b> — эффекты синтезируются прямо в браузере; переключатель слева от флага валюты (на мобильном — вместо флага).</li>
      </ul>
      <p>Валюта отображения переключается между долларом и рублём по фиксированному курсу ${store.config?.rate ?? 90} ₽ за 1 $. Баланс при этом не меняется — меняется только показ.</p>
      <p>Играй ответственно даже с виртуальными деньгами: это развлечение, а не способ заработка.</p>
    </div>
  `);
}

async function openCurrencyModal() {
  const rate = store.config?.rate ?? 90;
  const current = store.me?.currency || "USD";
  const content = document.createElement("div");
  content.className = "currency-modal";
  content.innerHTML = `
    <h2>Валюта</h2>
    <p class="modal-sub">Баланс хранится в долларах и конвертируется по курсу <b>1 $ = ${rate} ₽</b>.</p>
    <div class="currency-options">
      <button class="currency-option ${current === "USD" ? "active" : ""}" data-cur="USD">
        <span class="cur-flag">🇺🇸</span>
        <span class="cur-text"><b>Доллар США</b><small>USD · $</small></span>
        <span class="cur-preview">${fmtIn(store.me?.balance_cents || 0, "USD")}</span>
      </button>
      <button class="currency-option ${current === "RUB" ? "active" : ""}" data-cur="RUB">
        <span class="cur-flag">🇷🇺</span>
        <span class="cur-text"><b>Российский рубль</b><small>RUB · ₽</small></span>
        <span class="cur-preview">${fmtIn(store.me?.balance_cents || 0, "RUB")}</span>
      </button>
    </div>
    <p class="modal-note">Курс фиксированный и задаётся на сервере. Это демо-валюта, не связанная с реальными деньгами.</p>`;

  const { close } = openModal(content, { className: "modal-small" });
  content.querySelectorAll("[data-cur]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const next = btn.dataset.cur;
      if (next === current) {
        close();
        return;
      }
      btn.disabled = true;
      try {
        await api.post("/currency", { currency: next });
        close();
        toast(next === "RUB" ? "Валюта: российский рубль" : "Валюта: доллар США", "success");
        updateBalance();
        await renderRoute();
      } catch (err) {
        toast(err.message, "error");
        btn.disabled = false;
      }
    });
  });
}

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, "");
  const [name, param] = raw.split("/");
  return { name: name || "home", param: param || null };
}

function activeKey(name) {
  return name === "slot" ? "slots" : name;
}

async function renderRoute() {
  const seq = ++routeSeq;
  const { name, param } = parseHash();
  const key = VIEWS[name] ? name : "home";
  currentKey = key;
  store.route = key;
  setActiveNav(activeKey(key));

  if (cleanup) {
    try {
      cleanup();
    } catch (err) {
      console.error(err);
    }
    cleanup = null;
  }

  // Свой контейнер на каждый переход: медленный ответ старого экрана
  // не сможет перерисовать уже открытый новый.
  hideGameResult();
  const host = document.getElementById("view");
  const root = document.createElement("div");
  root.className = "view-stage";
  root.innerHTML = `<div class="view-loading"><span class="spinner"></span></div>`;
  host.replaceChildren(root);
  window.scrollTo({ top: 0, behavior: "instant" });

  const tg = window.Telegram?.WebApp;
  try {
    if (key !== "home" && key !== "profile" && tg?.BackButton) {
      tg.BackButton.show();
    } else {
      tg?.BackButton?.hide();
    }
  } catch {
    /* noop */
  }

  try {
    const result = await VIEWS[key].render(root, param);
    if (seq !== routeSeq) {
      if (typeof result === "function") {
        try {
          result();
        } catch (err) {
          console.error(err);
        }
      }
      return;
    }
    if (typeof result === "function") cleanup = result;
    setActiveNav(activeKey(key));
  } catch (err) {
    if (seq !== routeSeq) return;
    console.error(err);
    root.innerHTML = `<div class="empty-state"><div class="empty-icon">${icon("help", 30)}</div>
      <h3>Что-то пошло не так</h3><p>${escapeHtml(err.message || "Неизвестная ошибка")}</p>
      <button class="btn btn-primary" type="button" onclick="location.reload()">Перезагрузить</button></div>`;
  }
}

function showFatal(err) {
  const root = document.getElementById("view");
  const dev = store.config?.dev_mode;
  root.innerHTML = `
    <div class="fatal-screen">
      <div class="fatal-logo">${logo(72)}</div>
      <h1>Dragon LARP</h1>
      <p>${escapeHtml(err.message || "Не удалось подключиться")}</p>
      ${dev ? `<p class="fatal-hint">DEV-режим включён. Открой <b>http://localhost:8000</b> в браузере или запусти игру через Telegram-бота.</p>` : `<p class="fatal-hint">Открой мини-приложение через кнопку в Telegram-боте.</p>`}
      <button class="btn btn-primary" type="button" onclick="location.reload()">Попробовать снова</button>
    </div>`;
}

/* Вход вне Telegram: автономное приложение показывает код, игрок подтверждает
   его в боте, страница сама получает сессию и перезагружается. */
let loginPoll = 0;
let loginDeadline = 0;

function clearLoginPoll() {
  if (loginPoll) {
    clearInterval(loginPoll);
    loginPoll = 0;
  }
}

function formatLeft(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function showDeviceLogin() {
  clearLoginPoll();
  const root = document.getElementById("view");
  root.innerHTML = `
    <div class="fatal-screen login-screen">
      <div class="fatal-logo">${logo(72)}</div>
      <h1>Вход в Dragon LARP</h1>
      <p>Приложение работает через твой Telegram-аккаунт. Открой бота, нажми «Подтвердить вход» — и вернёшься сюда автоматически.</p>
      <div class="login-code" id="loginCode" aria-live="polite">……</div>
      <a class="btn btn-primary btn-lg btn-block" id="loginOpen" href="#" target="_self" aria-disabled="true">Открыть Telegram</a>
      <button class="btn btn-ghost btn-block" type="button" id="loginCopy" hidden>Скопировать код</button>
      <p class="fatal-hint" id="loginStatus">Готовлю код…</p>
      <button class="btn btn-ghost" type="button" id="loginNew" hidden>Новый код</button>
    </div>`;

  const codeEl = document.getElementById("loginCode");
  const openEl = document.getElementById("loginOpen");
  const copyEl = document.getElementById("loginCopy");
  const statusEl = document.getElementById("loginStatus");
  const newEl = document.getElementById("loginNew");
  let current = "";
  let botUrl = "";

  async function tick() {
    if (!current) return;
    const left = loginDeadline - Date.now();
    if (left <= 0) {
      clearLoginPoll();
      statusEl.textContent = "Код истёк. Запроси новый.";
      newEl.hidden = false;
      return;
    }
    statusEl.textContent = `Жду подтверждение… ${formatLeft(left)}`;
    try {
      const res = await deviceLoginPoll(current);
      if (res.status === "ok" && res.token) {
        clearLoginPoll();
        saveSession(res.token, res.me);
        statusEl.textContent = "Вход подтверждён. Загружаю…";
        location.reload();
        return;
      }
      if (res.status === "used") {
        clearLoginPoll();
        statusEl.textContent = "Код уже использован. Запроси новый.";
        newEl.hidden = false;
      }
    } catch (err) {
      if (err.status === 404 || err.status === 410) {
        clearLoginPoll();
        statusEl.textContent =
          err.status === 410 ? "Код истёк. Запроси новый." : "Код не найден. Запроси новый.";
        newEl.hidden = false;
      } else if (err.status === 429) {
        statusEl.textContent = err.message;
      }
      /* остальные ошибки — сеть: продолжаем опрос */
    }
  }

  async function begin() {
    clearLoginPoll();
    current = "";
    botUrl = "";
    newEl.hidden = true;
    copyEl.hidden = true;
    openEl.setAttribute("aria-disabled", "true");
    codeEl.textContent = "……";
    statusEl.textContent = "Готовлю код…";
    let start;
    try {
      start = await deviceLoginStart();
    } catch (err) {
      statusEl.textContent = err.message || "Сервер недоступен.";
      newEl.hidden = false;
      return;
    }
    current = start.code || "";
    botUrl = start.bot_url || "";
    const ttl = Number(start.expires_in) || 600;
    loginDeadline = Date.now() + ttl * 1000;
    codeEl.textContent = current.replace(/(.{4})/g, "$1 ").trim();
    openEl.setAttribute("aria-disabled", "false");
    copyEl.hidden = false;
    statusEl.textContent = `Открой бота и подтверди вход · ${formatLeft(ttl * 1000)}`;
    openEl.onclick = (event) => {
      event.preventDefault();
      if (botUrl) location.href = botUrl;
    };
    copyEl.onclick = async () => {
      try {
        await navigator.clipboard.writeText(current);
        statusEl.textContent = `Код ${current} скопирован. Можно отправить боту: /login ${current}`;
      } catch {
        statusEl.textContent = `Код: ${current}`;
      }
    };
    const interval = Math.max(1500, (Number(start.poll_interval) || 2) * 1000);
    loginPoll = setInterval(tick, interval);
  }

  newEl.onclick = () => begin();
  begin();
}

let telegramBound = false;

/* telegram-web-app.js грузится асинхронно: если он пришёл позже приложения,
   подхватываем его и вызываем ready(), чтобы Telegram убрал свой лоадер. */
function bindTelegramUi() {
  const tg = window.Telegram?.WebApp;
  if (!tg) return false;
  try {
    tg.ready();
    tg.expand();
    tg.setHeaderColor?.("#ededee");
    tg.setBackgroundColor?.("#ededee");
    tg.disableVerticalSwipes?.();
    tg.enableClosingConfirmation?.();
    if (!telegramBound) {
      telegramBound = true;
      tg.BackButton?.onClick(() => {
        if (location.hash && location.hash !== "#/home") {
          location.hash = "#/home";
        }
      });
    }
  } catch {
    /* старые клиенты Telegram */
  }
  return true;
}

async function boot() {
  // Telegram убирает свой оверлей загрузки после ready(); зовём его сразу,
  // не дожидаясь /api/config, /api/auth и /api/games.
  bindTelegramUi();
  const tgTimer = setInterval(() => {
    if (bindTelegramUi()) clearInterval(tgTimer);
  }, 250);
  setTimeout(() => clearInterval(tgTimer), 15000);

  try {
    await initApi();
  } catch (err) {
    console.error(err);
    if (err instanceof AuthRequired) showDeviceLogin();
    else showFatal(err);
    return;
  }

  console.info(`[DragonLARP] boot: ${store.mode === "offline" ? "offline" : "online"}`);

  renderHeader();
  renderSidebar();
  renderBottomNav();
  renderFooter();
  updateBalance();

  onMe(() => {
    updateBalance();
    setActiveNav(activeKey(parseHash().name));
  });

  onSoundChange(() => {
    const btn = document.getElementById("soundBtn");
    if (!btn) return;
    btn.innerHTML = soundGlyph();
    btn.setAttribute("aria-label", isMuted() ? "Включить звук" : "Выключить звук");
  });

  window.addEventListener("hashchange", () => renderRoute());
  window.addEventListener("dm:rerender", () => renderRoute());

  if (!location.hash) {
    location.hash = "#/home";
  } else {
    await renderRoute();
  }
}

boot();
