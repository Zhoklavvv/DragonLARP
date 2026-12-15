/* Иконки, логотип, тосты, модалки и мелкие помощники. */

const ICONS = {
  home: '<path d="M3 10.7 12 3l9 7.7"/><path d="M5.5 9.5V21h13V9.5"/><path d="M9.5 21v-6h5v6"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  rocket:
    '<path d="M13.5 4.6c3-2.1 6.2-1.6 6.2-1.6s.5 3.2-1.6 6.2l-6.7 6.7-4.6-4.6 6.7-6.7Z"/><path d="m9.2 14.8-4.4-3.5-1.2 4.3 4.8 4.8 4.3-1.2-3.5-4.4Z"/><circle cx="15.7" cy="8.3" r="1.7"/><path d="M4.2 20.2c1.4-1.3 2.9-1.4 2.9-1.4s-.1 1.5-1.4 2.9"/>',
  plinko:
    '<circle cx="12" cy="4" r="1.3"/><circle cx="8" cy="9.5" r="1.3"/><circle cx="16" cy="9.5" r="1.3"/><circle cx="4.7" cy="15" r="1.3"/><circle cx="12" cy="15" r="1.3"/><circle cx="19.3" cy="15" r="1.3"/><path d="M3 20.5h18"/><path d="M6 20.5v-2M12 20.5v-2M18 20.5v-2"/>',
  bomb: '<circle cx="10.5" cy="14.5" r="6.7"/><path d="m15.6 9.4 3.2-3.2"/><path d="M18.4 2.8 20 6l3-.9"/><path d="M7.6 12.2c.4-1.8 1.8-3 3.5-3.3"/>',
  coin: '<circle cx="12" cy="12" r="8.7"/><path d="M9.2 8.5h5.2M9.2 15.5h5.2M12 6.8v10.4"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 21c.8-4.2 3.8-6.5 7.5-6.5s6.7 2.3 7.5 6.5"/>',
  gift: '<path d="M4 10.5h16V21H4z"/><path d="M2.8 6.8h18.4v3.7H2.8z"/><path d="M12 6.8V21"/><path d="M12 6.8C10.8 3 7.8 2.6 7 4.2c-.7 1.5 1.2 2.6 5 2.6Zm0 0c1.2-3.8 4.2-4.2 5-2.6.7 1.5-1.2 2.6-5 2.6Z"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.4 9.2a2.7 2.7 0 1 1 3.7 2.5c-.8.3-1.1.9-1.1 1.8"/><path d="M12 17h.01"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  arrow: '<path d="M4 12h16"/><path d="m14 6 6 6-6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  spin: '<path d="M20.5 12a8.5 8.5 0 1 1-2.5-6"/><path d="M20.5 3.2v5.3h-5.3"/>',
  flag: '<path d="M5 21V4"/><path d="M5 4.5c4-2.2 8 2.2 14 0v9c-6 2.2-10-2.2-14 0"/>',
  bolt: '<path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z"/>',
  history: '<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1"/><path d="M3.5 4.2v4.8h4.8"/><path d="M12 8v4.5l3 1.8"/>',
  check: '<path d="m4 12.5 5 5L20 6.5"/>',
  wallet: '<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 9.5h18"/><path d="M16 14.5h2"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0V4Z"/><path d="M8 5H5v2a3 3 0 0 0 3 3M16 5h3v2a3 3 0 0 1-3 3"/><path d="M12 13v4M8.5 21h7M9.5 17h5"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4"/><path d="m5.6 5.6 2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8"/>',
  stairs: '<path d="M3 20h4v-4h4v-4h4V8h4V4"/><path d="M3 20h18"/>',
  shells: '<path d="M7 4h10l-1.2 9a3 3 0 0 1-3 2.6h-1.6a3 3 0 0 1-3-2.6L7 4Z"/><circle cx="12" cy="19" r="2"/><path d="M4 22h16"/>',
  wheel:
    '<circle cx="12" cy="12" r="8.7"/><circle cx="12" cy="12" r="2.1"/><path d="M12 3.3v6.6M12 14.1v6.6M3.3 12h6.6M14.1 12h6.6M5.9 5.9l4.7 4.7M13.4 13.4l4.7 4.7M18.1 5.9l-4.7 4.7M10.6 13.4l-4.7 4.7"/>',
  flip: '<circle cx="10" cy="12" r="6.2"/><path d="M16 7.6a6.2 6.2 0 0 1 0 8.8"/><path d="m14.6 4.8 2.4 2.4-2.4 2.4"/><path d="m9.4 19.2-2.4-2.4 2.4-2.4"/>',
  sound:
    '<path d="M4 9.5v5h3.4L12 18.6V5.4L7.4 9.5H4Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.2 6a8.5 8.5 0 0 1 0 12"/>',
  mute: '<path d="M4 9.5v5h3.4L12 18.6V5.4L7.4 9.5H4Z"/><path d="m16 9.5 4 5M20 9.5l-4 5"/>',
  case: '<path d="M4 8.5h16V21H4z"/><path d="M4 8.5 6.5 4h11L20 8.5"/><path d="M12 8.5V21"/><path d="M8.5 8.5 10 4M15.5 8.5 14 4"/>',
  upgrade: '<path d="M12 3v12"/><path d="m7.5 7.5 4.5-4.5 4.5 4.5"/><path d="M5 14v6h14v-6"/><path d="M9 17h6"/>',
};

export function icon(name, size = 22, cls = "") {
  const path = ICONS[name] || ICONS.spark;
  return `<svg class="ic ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
}

export function logo(size = 44) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true">
    <circle cx="32" cy="32" r="32" fill="#0b0b0e"/>
    <path d="M9 27C11 16 21 11 31 14l7 2-4 5c9 2 15 10 14 18-1 10-10 16-21 15C15 53 7 44 8 32c0-3 .6-4 1-5Z" fill="#f4f4f1"/>
    <path d="M18 17l-3-8 10 5Z" fill="#f4f4f1"/>
    <path d="M31 13l2-9 6 10Z" fill="#f4f4f1"/>
    <ellipse cx="37" cy="33" rx="8.4" ry="10.4" fill="#ffb000"/>
    <ellipse cx="37" cy="33" rx="2.5" ry="8.4" fill="#0b0b0e"/>
    <path d="M22 45c3.5 6 10.5 7.6 15.5 4.5" stroke="#0b0b0e" stroke-width="2.2" fill="none" stroke-linecap="round"/>
  </svg>`;
}

export function escapeHtml(text) {
  return String(text ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function toast(message, kind = "info", timeout = 2800) {
  const box = document.getElementById("toasts");
  if (!box) return;
  const el = document.createElement("div");
  el.className = `toast toast-${kind}`;
  const iconName = kind === "success" ? "check" : kind === "error" ? "close" : "spark";
  el.innerHTML = `<span class="toast-ic">${icon(iconName, 18)}</span><span>${escapeHtml(message)}</span>`;
  box.appendChild(el);
  requestAnimationFrame(() => el.classList.add("show"));
  setTimeout(() => {
    el.classList.remove("show");
    setTimeout(() => el.remove(), 260);
  }, timeout);
}

/* Всплывающее уведомление о результате игры: крупный выигрыш или проигрыш. */

let resultTimer = 0;

export function winKicker(mult) {
  const m = Number(mult) || 0;
  if (m >= 50) return "Mega Win";
  if (m >= 20) return "Super Win";
  if (m >= 8) return "Big Win";
  if (m >= 3) return "Отличный выигрыш";
  return "Выигрыш";
}

export function hideGameResult() {
  clearTimeout(resultTimer);
  const pop = document.querySelector(".result-pop");
  if (!pop) return;
  pop.classList.remove("show");
  pop.classList.add("hide");
  setTimeout(() => pop.remove(), 260);
}

export function showGameResult({ kind = "win", kicker = "", amount, sub = "", duration } = {}) {
  const win = kind === "win";
  let host = document.getElementById("result-root");
  if (!host) {
    host = document.createElement("div");
    host.id = "result-root";
    host.className = "result-root";
    host.setAttribute("aria-live", "polite");
    document.body.appendChild(host);
  }
  clearTimeout(resultTimer);
  const colors = ["#ffd34d", "#ff8f00", "#ff5b9d", "#4fd1ff", "#7cf27c", "#b388ff"];
  const confetti = win
    ? Array.from({ length: 18 }, (_, i) => {
        const angle = (Math.PI * 2 * i) / 18 + (i % 2) * 0.28;
        const dist = 86 + (i % 5) * 26;
        const dx = Math.round(Math.cos(angle) * dist);
        const dy = Math.round(Math.sin(angle) * dist * 0.72) - 18;
        const rot = (i % 2 ? 1 : -1) * (180 + i * 37);
        return `<i style="--dx:${dx}px;--dy:${dy}px;--rot:${rot}deg;--c:${colors[i % colors.length]};--d:${i * 12}ms"></i>`;
      }).join("")
    : "";

  host.innerHTML = `
    <div class="result-pop result-${win ? "win" : "lose"}" role="status">
      ${win ? '<div class="result-burst" aria-hidden="true"></div><div class="result-confetti" aria-hidden="true">' + confetti + "</div>" : ""}
      <div class="result-card">
        <span class="result-kicker">${escapeHtml(kicker || (win ? "Выигрыш" : "Не повезло"))}</span>
        <b class="result-amount">${escapeHtml(amount)}</b>
        ${sub ? `<span class="result-sub">${escapeHtml(sub)}</span>` : ""}
      </div>
    </div>`;

  const pop = host.firstElementChild;
  requestAnimationFrame(() => pop.classList.add("show"));
  const hide = () => {
    clearTimeout(resultTimer);
    if (!pop.isConnected) return;
    pop.classList.remove("show");
    pop.classList.add("hide");
    setTimeout(() => pop.remove(), 260);
  };
  pop.addEventListener("click", hide);
  resultTimer = setTimeout(hide, duration ?? (win ? 2500 : 1800));
}

let closeCurrent = null;

export function closeModal() {
  if (closeCurrent) closeCurrent();
}

export function openModal(content, { className = "", dismissible = true } = {}) {
  closeModal();
  const root = document.getElementById("modal-root");
  const overlay = document.createElement("div");
  overlay.className = "modal-overlay";
  overlay.innerHTML = `
    <div class="modal ${className}" role="dialog" aria-modal="true">
      ${dismissible ? `<button class="modal-close" type="button" aria-label="Закрыть">${icon("close", 20)}</button>` : ""}
      <div class="modal-body"></div>
    </div>`;
  const body = overlay.querySelector(".modal-body");
  if (typeof content === "string") body.innerHTML = content;
  else body.appendChild(content);
  root.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add("show"));

  const close = () => {
    if (!overlay.isConnected) return;
    overlay.classList.remove("show");
    document.removeEventListener("keydown", onKey);
    setTimeout(() => overlay.remove(), 220);
    closeCurrent = null;
  };
  const onKey = (e) => {
    if (e.key === "Escape" && dismissible) close();
  };
  overlay.querySelector(".modal-close")?.addEventListener("click", close);
  if (dismissible) {
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) close();
    });
  }
  document.addEventListener("keydown", onKey);
  closeCurrent = close;
  return { overlay, close };
}

export function initials(name) {
  const parts = String(name || "DM")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return "DM";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

const AVATARS = [
  ["#ff9a9e", "#fecfef"],
  ["#a1c4fd", "#c2e9fb"],
  ["#ffd86f", "#fc6262"],
  ["#84fab0", "#8fd3f4"],
  ["#d4a5ff", "#8e78ff"],
  ["#ffb199", "#ff0844"],
  ["#b7f8db", "#50a7c2"],
  ["#f6d365", "#fda085"],
];

export function avatarStyle(name) {
  let hash = 0;
  for (const ch of String(name || "Dragon")) hash = (hash * 31 + ch.charCodeAt(0)) % 997;
  const [a, b] = AVATARS[hash % AVATARS.length];
  return `background:linear-gradient(135deg,${a},${b})`;
}

export function avatarHtml(name, extraClass = "") {
  return `<span class="avatar-circle ${extraClass}" style="${avatarStyle(name)}">${escapeHtml(initials(name))}</span>`;
}

export function mult(value) {
  const n = Number(value) || 0;
  return `×${n.toFixed(2)}`;
}

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function timeAgo(ts) {
  const seconds = Math.max(1, Math.floor(Date.now() / 1000 - ts));
  if (seconds < 60) return "только что";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} мин назад`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} ч назад`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} дн назад`;
  return new Date(ts * 1000).toLocaleDateString("ru-RU");
}

export function pageHead(title, subtitle = "", right = "") {
  return `<div class="page-head"><div><h1>${escapeHtml(title)}</h1>${subtitle ? `<p>${subtitle}</p>` : ""}</div>${right ? `<div class="page-head-right">${right}</div>` : ""}</div>`;
}

export function errorBox(message) {
  return `<div class="empty-state"><div class="empty-icon">${icon("help", 28)}</div><h3>Не получилось</h3><p>${escapeHtml(message)}</p><button class="btn btn-primary" onclick="location.reload()">Попробовать снова</button></div>`;
}

export function setActiveNav(route) {
  document.querySelectorAll("[data-nav]").forEach((el) => {
    el.classList.toggle("active", el.dataset.nav === route);
  });
}
