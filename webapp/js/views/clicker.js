/* Кликер: тапы, энергия, автодоход и улучшения. */

import { api, fmt, haptic, onMe, store } from "../api.js?v=20261217h";
import { play } from "../sound.js?v=20261217h";
import { escapeHtml, icon, toast } from "../ui.js?v=20261217h";

const UPGRADE_ICONS = { tap: "👆", energy: "🔋", auto: "🤖" };

export async function render(root) {
  let me = store.me;
  let serverEnergy = Number(me.energy.current) || 0;
  let syncAt = performance.now();
  let pending = 0;
  let queue = [];
  let flushTimer = null;
  let flushing = false;
  let disposed = false;
  let rafId = null;

  root.innerHTML = `
    <div class="clicker-shell">
      <section class="clicker-hero">
        <div class="clicker-copy">
          <span class="promo-badge">${icon("bolt", 14)} Заработок без ставок</span>
          <h1>Dragon <span class="accent">Clicker</span></h1>
          <p>Каждый тап приносит виртуальные деньги. Прокачивай силу клика, ёмкость энергии и автоклик — и возвращайся в игры с новым балансом.</p>

          <div class="clicker-stats">
            <div class="clicker-stat">
              <span>Баланс</span>
              <b id="ckBalance">${fmt(me.balance_cents)}</b>
            </div>
            <div class="clicker-stat">
              <span>За тап</span>
              <b id="ckTap">${fmt(me.tap.value_cents)}</b>
            </div>
            <div class="clicker-stat">
              <span>Автодоход</span>
              <b id="ckAuto">${me.auto.rate_cents_per_hour ? fmt(me.auto.rate_cents_per_hour) + " / час" : "нет"}</b>
            </div>
            <div class="clicker-stat">
              <span>Всего заработано</span>
              <b id="ckTotal">${fmt(me.stats.total_earned_cents)}</b>
            </div>
          </div>

          <div class="clicker-hint">
            ${icon("history", 16)}
            <span>Автодоход копится до 8 часов офлайна и начисляется при следующем запросе.</span>
          </div>
        </div>

        <div class="clicker-arena" id="clickArena">
          <div class="clicker-orb">
            <span class="orb-ring ring-1"></span>
            <span class="orb-ring ring-2"></span>
            <button class="dragon-tap" id="dragonBtn" type="button" aria-label="Тапнуть по дракону">
              <span class="dragon-emoji">🐉</span>
              <span class="tap-label">ТАП</span>
            </button>
          </div>
          <div class="tap-floats" id="tapFloats" aria-hidden="true"></div>

          <div class="energy-box">
            <div class="energy-head">
              <span>${icon("bolt", 15)} Энергия</span>
              <b id="energyLabel">${Math.floor(serverEnergy)} / ${me.energy.max}</b>
            </div>
            <div class="energy-track"><div class="energy-fill" id="energyFill"></div></div>
            <span class="energy-regen">+${me.energy.regen_per_sec} в секунду</span>
          </div>
          <p class="clicker-tap-note">Тапай быстро — запросы уходят пачками, баланс обновляется автоматически.</p>
        </div>
      </section>

      <section class="section">
        <div class="section-head">
          <div>
            <h2>Улучшения</h2>
            <span class="meta" id="upgradeMeta">0 из 3 улучшений</span>
          </div>
          <span class="upgrade-balance">${icon("wallet", 16)} <b id="ckBalance2">${fmt(me.balance_cents)}</b></span>
        </div>
        <div class="upgrade-grid" id="upgradeGrid"></div>
      </section>

      <div class="clicker-note card">
        <span class="clicker-note-icon">💡</span>
        <div>
          <b>Как быстрее заработать</b>
          <p>Сначала прокачай силу клика — она окупается быстрее всего. Затем купи пару уровней энергии, чтобы тапать без пауз. Автоклик стоит дороже, но приносит доход, пока тебя нет в игре.</p>
        </div>
      </div>
    </div>`;

  const arena = root.querySelector("#clickArena");
  const dragonBtn = root.querySelector("#dragonBtn");
  const floats = root.querySelector("#tapFloats");
  const balanceEl = root.querySelector("#ckBalance");
  const balance2El = root.querySelector("#ckBalance2");
  const tapEl = root.querySelector("#ckTap");
  const autoEl = root.querySelector("#ckAuto");
  const totalEl = root.querySelector("#ckTotal");
  const energyLabel = root.querySelector("#energyLabel");
  const energyFill = root.querySelector("#energyFill");
  const upgradeGrid = root.querySelector("#upgradeGrid");
  const upgradeMeta = root.querySelector("#upgradeMeta");

  const maxEnergy = () => Number(me.energy.max) || 1000;
  const tapValue = () => Number(me.tap.value_cents) || 1;
  const regen = () => Number(me.energy.regen_per_sec) || 2;

  function estimatedEnergy(now = performance.now()) {
    const capped = Math.min(maxEnergy(), serverEnergy + ((now - syncAt) / 1000) * regen());
    return Math.max(0, capped - pending);
  }

  function paintEnergy(now = performance.now()) {
    const energy = estimatedEnergy(now);
    const max = maxEnergy();
    const percent = Math.max(0, Math.min(100, (energy / max) * 100));
    energyLabel.textContent = `${Math.floor(energy)} / ${max}`;
    energyFill.style.width = `${percent}%`;
    energyFill.classList.toggle("low", percent < 20);
    dragonBtn.classList.toggle("tired", energy < 1);
  }

  function paintBalance() {
    const optimistic = Number(me.balance_cents) + pending * tapValue();
    balanceEl.textContent = fmt(optimistic);
    balance2El.textContent = fmt(optimistic);
  }

  function paintUpgrades() {
    const upgrades = me.upgrades || [];
    const maxed = upgrades.filter((u) => u.cost_cents == null).length;
    upgradeMeta.textContent =
      maxed === upgrades.length
        ? "Все улучшения прокачаны до максимума"
        : `${upgrades.reduce((sum, u) => sum + u.level, 0)} уровней куплено`;

    upgradeGrid.innerHTML = upgrades
      .map((u, index) => {
        const maxedOut = u.cost_cents == null;
        const affordable = !maxedOut && Number(me.balance_cents) >= Number(u.cost_cents);
        const effect =
          u.id === "auto"
            ? `+${fmt(60)} / час за уровень`
            : escapeHtml(u.current_effect || u.desc);
        const next =
          u.id === "auto" && !maxedOut
            ? `Следующий: ${fmt(60 * (u.level + 1))} / час`
            : maxedOut
              ? "Максимальный уровень"
              : `Следующий: ${escapeHtml(u.next_effect || "—")}`;
        return `
          <article class="upgrade-card ${maxedOut ? "maxed" : ""}" data-kind="${u.id}">
            <div class="upgrade-head">
              <span class="upgrade-icon up-${u.id}">${UPGRADE_ICONS[u.id] || "✨"}</span>
              <span class="upgrade-level">ур. ${u.level}<small> / ${u.max_level}</small></span>
            </div>
            <h3>${escapeHtml(u.name)}</h3>
            <p class="upgrade-desc">${escapeHtml(u.desc)}</p>
            <div class="upgrade-effect">${effect}</div>
            <div class="upgrade-next">${next}</div>
            <button class="btn ${maxedOut ? "btn-ghost" : affordable ? "btn-primary" : "btn-muted"} btn-block upgrade-btn"
                    type="button" data-buy="${u.id}" ${maxedOut || !affordable ? "disabled" : ""}>
              ${maxedOut ? "Максимум" : `${icon("plus", 16)} ${fmt(u.cost_cents)}`}
            </button>
            <span class="upgrade-index">0${index + 1}</span>
          </article>`;
      })
      .join("");

    upgradeGrid.querySelectorAll("[data-buy]").forEach((btn) => {
      btn.addEventListener("click", () => buyUpgrade(btn.dataset.buy));
    });
  }

  function paintAll() {
    paintBalance();
    paintEnergy();
    tapEl.textContent = fmt(tapValue());
    autoEl.textContent = me.auto.rate_cents_per_hour
      ? `${fmt(me.auto.rate_cents_per_hour)} / час`
      : "нет";
    totalEl.textContent = fmt(me.stats.total_earned_cents);
    paintUpgrades();
  }

  function syncFromMe(next) {
    me = next;
    serverEnergy = Number(me.energy.current) || 0;
    syncAt = performance.now();
    paintAll();
  }

  /* --------------------------------------------------------------- тапы */

  function floatText(event) {
    const node = document.createElement("span");
    node.className = "tap-float";
    node.textContent = `+${fmt(tapValue())}`;
    const rect = arena.getBoundingClientRect();
    let x = rect.width / 2;
    let y = rect.height / 2;
    if (event && typeof event.clientX === "number" && event.clientX > 0) {
      x = event.clientX - rect.left + (Math.random() * 36 - 18);
      y = event.clientY - rect.top + (Math.random() * 24 - 12);
    } else {
      x += Math.random() * 60 - 30;
      y += Math.random() * 40 - 20;
    }
    node.style.left = `${x}px`;
    node.style.top = `${y}px`;
    floats.appendChild(node);
    setTimeout(() => node.remove(), 780);
  }

  function tap(event) {
    if (disposed) return;
    if (estimatedEnergy() < 1) {
      haptic("warning");
      energyFill.classList.add("shake");
      setTimeout(() => energyFill.classList.remove("shake"), 420);
      if (!tap._warned || Date.now() - tap._warned > 2200) {
        tap._warned = Date.now();
        toast("Энергия закончилась. Подожди или прокачай ёмкость", "warning");
      }
      return;
    }
    pending += 1;
    queue.push(1);
    if (queue.length > 400) queue = queue.slice(-400);
    floatText(event);
    haptic("light");
    play("tap");
    dragonBtn.classList.add("pressed");
    setTimeout(() => dragonBtn.classList.remove("pressed"), 110);
    paintEnergy();
    paintBalance();
    scheduleFlush();
  }

  function scheduleFlush() {
    if (flushTimer || flushing) return;
    flushTimer = setTimeout(flush, 280);
  }

  async function flush() {
    flushTimer = null;
    if (disposed || flushing) return;
    const batch = Math.min(100, queue.length);
    if (!batch) return;
    queue.splice(0, batch);
    flushing = true;
    try {
      const res = await api.post("/clicker/tap", { taps: batch });
      me = res.me;
      serverEnergy = Number(me.energy.current) || 0;
      syncAt = performance.now();
      pending = Math.max(0, pending - batch);
      paintAll();
    } catch (err) {
      pending = Math.max(0, pending - batch);
      paintAll();
      toast(err.message, "error");
    } finally {
      flushing = false;
      if (queue.length > 0) scheduleFlush();
    }
  }

  async function buyUpgrade(kind) {
    const btn = upgradeGrid.querySelector(`[data-buy="${kind}"]`);
    if (btn) {
      btn.disabled = true;
      btn.classList.add("loading");
    }
    try {
      const res = await api.post("/clicker/upgrade", { kind });
      me = res.me;
      serverEnergy = Number(me.energy.current) || 0;
      syncAt = performance.now();
      haptic("success");
      play("buy");
      paintAll();
      toast("Улучшение куплено", "success", 1800);
    } catch (err) {
      toast(err.message, "error");
      paintAll();
    }
  }

  /* --------------------------------------------------------------- события */

  dragonBtn.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    tap(event);
  });
  dragonBtn.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      tap(null);
    }
  });

  const unsubscribe = onMe((next) => {
    if (pending === 0) {
      syncFromMe(next);
      return;
    }
    me = next;
    // Сервер уже применил отправленную пачку; локальный pending вычитаем отдельно.
    serverEnergy = Number(me.energy.current) || 0;
    syncAt = performance.now();
    paintAll();
  });

  function frame(now) {
    paintEnergy(now);
    rafId = requestAnimationFrame(frame);
  }

  paintAll();
  rafId = requestAnimationFrame(frame);

  return () => {
    disposed = true;
    unsubscribe();
    clearTimeout(flushTimer);
    if (rafId) cancelAnimationFrame(rafId);
  };
}
