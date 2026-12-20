/* NFT-апгрейд: предметы и/или баланс против подарка подороже. */

import {
  api,
  currency,
  fmt,
  haptic,
  inputValue,
  maxBet,
  onMe,
  parseAmount,
  store,
  toCents,
} from "../api.js?v=20261217q";
import { createGiftArtHydrator, giftArtHtml } from "../giftart.js?v=20261217q";
import { play } from "../sound.js?v=20261217q";
import storage from "../storage.js?v=20261217q";
import { escapeHtml, icon, sleep, toast } from "../ui.js?v=20261217q";

export async function render(root) {
  let catalog;
  let inv;
  try {
    [catalog, inv] = await Promise.all([api.get("/cases"), api.get("/inventory")]);
  } catch (err) {
    root.innerHTML = `<div class="empty-state"><div class="empty-icon">${icon("upgrade", 30)}</div>
      <h3>Апгрейд недоступен</h3><p>${escapeHtml(err.message || "Ошибка сети")}</p>
      <button class="btn btn-primary" type="button" onclick="location.reload()">Попробовать снова</button></div>`;
    return;
  }

  const gifts = catalog.gifts || [];
  const maxChance = catalog.upgrade?.max_chance ?? 0.95;
  const minChance = catalog.upgrade?.min_chance ?? 0.001;
  const rtp = catalog.upgrade?.rtp ?? 0.97;
  const maxItems = catalog.upgrade?.max_items ?? 30;

  let items = inv.items || [];
  let selected = new Set();
  let cashCents = 0;
  let targetId = gifts.find((g) => g.value_cents >= 400)?.id || gifts[0]?.id || null;
  let spinning = false;
  let disposed = false;
  let needleAngle = 0;
  let spinRaf = 0;
  let outcomeTimer = 0;
  let frozenGreen = null;

  try {
    const pre = Number(storage.getItem("dm_upgrade_item")) || 0;
    storage.removeItem("dm_upgrade_item");
    if (pre && items.some((item) => item.id === pre)) selected.add(pre);
  } catch {
    /* хранилище недоступно — апгрейд откроется без выбранного предмета */
  }

  const symbol = () => (currency() === "RUB" ? "₽" : "$");

  root.innerHTML = `
    <div class="upgrader-shell">
      <div class="upg-top">
        <a class="upg-back" href="#/cases" aria-label="К кейсам">${icon("back", 20)}</a>
        <div class="upg-brand">
          <span class="upg-brand-mark">${icon("upgrade", 19)}</span>
          <span class="upg-title"><b>NFT-АПГРЕЙД</b><span>Dragon LARP · Telegram-подарки</span></span>
        </div>
        <div class="upg-top-right">
          <span class="upg-pill"><span>Баланс</span><b id="upgBalance">${fmt(store.me.balance_cents)}</b></span>
          <span class="upg-pill accent"><span>Инвентарь</span><b id="upgInvValue">${fmt(inv.total_value_cents)}</b></span>
        </div>
      </div>

      <div class="upg-grid">
        <section class="upg-panel upg-left">
          <h3>Выберите предметы и/или баланс для использования</h3>
          <div class="upg-selected" id="upgSelected"></div>
          <div class="upg-cash">
            <div class="upg-cash-label"><span>Сумма баланса</span><b id="upgCashMax">${fmt(store.me.balance_cents)}</b></div>
            <div class="upg-cash-input">
              <span>${symbol()}</span>
              <input id="upgCash" type="text" inputmode="decimal" autocomplete="off" value="0.00" aria-label="Сумма баланса из ставки">
            </div>
            <div class="upg-cash-chips" id="upgCashChips"></div>
          </div>
        </section>

        <section class="upg-stage">
          <div class="upg-wheel-wrap">
            <div class="upg-wheel" id="upgWheel" style="--green:0deg"></div>
            <div class="upg-needle" id="upgNeedle" aria-hidden="true"><span class="upg-needle-arm"></span></div>
            <div class="upg-wheel-center">
              <span class="upg-center-art" id="upgCenterArt">🎁</span>
              <span class="upg-center-mult" id="upgCenterMult">×—</span>
            </div>
            <div id="upgOutcome"></div>
          </div>
          <div class="upg-chance" id="upgChanceBox"><span>Шанс успеха</span><b id="upgChance">—</b></div>
          <button class="upg-btn" id="upgBtn" type="button" disabled>Добавь ставку</button>
          <p class="upg-note">Колесо статично: стрелка быстро раскручивается и медленно останавливается. Шанс = (стоимость предметов + сумма баланса) × 0.97 / цена цели, максимум 95% (при большей ставке шанс фиксируется на 95%, лимита на сумму нет). Успех — подарок цели падает в инвентарь, неудача — ставка сгорает.</p>
        </section>

        <section class="upg-panel upg-right">
          <h3>Выберите предмет для апгрейда</h3>
          <div class="upg-targets" id="upgTargets"></div>
        </section>
      </div>

      <section class="upg-below">
        <div class="upg-inventory-head">
          <h3>Мой инвентарь</h3>
          <span id="upgInvSub">${items.length} ${plural(items.length, "предмет", "предмета", "предметов")} · ${fmt(inv.total_value_cents)}</span>
        </div>
        <div class="upg-inv-grid" id="upgInvGrid"></div>
      </section>
    </div>`;

  const wheel = root.querySelector("#upgWheel");
  const needle = root.querySelector("#upgNeedle");
  const selectedEl = root.querySelector("#upgSelected");
  const targetsEl = root.querySelector("#upgTargets");
  const invEl = root.querySelector("#upgInvGrid");
  const invValueEl = root.querySelector("#upgInvValue");
  const invSubEl = root.querySelector("#upgInvSub");
  const chanceEl = root.querySelector("#upgChance");
  const chanceBox = root.querySelector("#upgChanceBox");
  const centerArt = root.querySelector("#upgCenterArt");
  const centerMult = root.querySelector("#upgCenterMult");
  const actionBtn = root.querySelector("#upgBtn");
  const cashInput = root.querySelector("#upgCash");
  const cashMax = root.querySelector("#upgCashMax");
  const cashChips = root.querySelector("#upgCashChips");
  const outcomeEl = root.querySelector("#upgOutcome");
  const balanceEl = root.querySelector("#upgBalance");
  const art = createGiftArtHydrator();

  function plural(n, one, few, many) {
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return one;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
    return many;
  }

  function targetGift() {
    return gifts.find((g) => g.id === targetId) || null;
  }

  function selectedItems() {
    return items.filter((item) => selected.has(item.id));
  }

  function itemsValue() {
    return selectedItems().reduce((sum, item) => sum + item.gift.value_cents, 0);
  }

  function stake() {
    return itemsValue() + cashCents;
  }

  function chanceFor(gift) {
    const total = stake();
    if (!gift || total <= 0) return 0;
    // Сумма ставки не ограничена; при расчётном шансе выше 95% он фиксируется на 95%.
    return Math.min(maxChance, (rtp * total) / gift.value_cents);
  }

  function currentChance() {
    return chanceFor(targetGift());
  }

  function validState() {
    const total = stake();
    const target = targetGift();
    if (!target) return { ok: false, reason: "Выбери цель" };
    if (total <= 0) return { ok: false, reason: "Добавь предметы или сумму" };
    const chance = chanceFor(target);
    if (chance < minChance) return { ok: false, reason: "Ставка слишком мала" };
    return { ok: true, chance };
  }

  function totalInventoryValue() {
    return items.reduce((sum, item) => sum + item.gift.value_cents, 0);
  }

  function renderCashChips() {
    const plus = [1, 5, 10];
    cashChips.innerHTML = `
      ${plus.map((v) => `<button type="button" data-cash="${toCents(v)}">+${v} ${symbol()}</button>`).join("")}
      <button type="button" data-cash="half">½</button>
      <button type="button" data-cash="double">×2</button>
      <button type="button" data-cash="max">MAX</button>
      <button type="button" data-cash="clear">Сброс</button>`;
  }

  function renderSelected() {
    const list = selectedItems();
    const rows = list.map(
      (item) => `
        <div class="upg-selected-row">
          <span class="upg-selected-art">${item.gift.emoji}</span>
          <span class="upg-selected-name">${escapeHtml(item.gift.name)}</span>
          <span class="upg-selected-val">${fmt(item.gift.value_cents)}</span>
          <button type="button" data-unpick="${item.id}" aria-label="Убрать предмет">${icon("close", 12)}</button>
        </div>`,
    );
    if (cashCents > 0) {
      rows.push(`
        <div class="upg-selected-row">
          <span class="upg-selected-art">${icon("coin", 18)}</span>
          <span class="upg-selected-name">Баланс</span>
          <span class="upg-selected-val">${fmt(cashCents)}</span>
          <button type="button" data-unpick="cash" aria-label="Убрать баланс">${icon("close", 12)}</button>
        </div>`);
    }
    selectedEl.innerHTML = rows.length ? rows.join("") : `<div class="upg-selected-empty">Пока ничего не выбрано.<br>Жми на предметы в инвентаре ниже.</div>`;
  }

  function renderInventory() {
    invValueEl.textContent = fmt(totalInventoryValue());
    invSubEl.textContent = `${items.length} ${plural(items.length, "предмет", "предмета", "предметов")} · ${fmt(totalInventoryValue())}`;
    art.release(invEl);
    if (!items.length) {
      invEl.innerHTML = `<div class="upg-empty">${icon("gift", 18)}<span>Инвентарь пуст. <a href="#/cases">Открой кейс</a>, чтобы получить первый подарок.</span></div>`;
      return;
    }
    invEl.innerHTML = items
      .map((item) => {
        const picked = selected.has(item.id);
        return `<button class="upg-item rarity-${item.gift.rarity}${picked ? " selected" : ""}" type="button" data-pick="${item.id}" aria-pressed="${picked}">
          <span class="upg-item-art">${giftArtHtml(item.gift, { label: item.gift.name })}</span>
          <b>${escapeHtml(item.gift.name)}</b>
          <small>${fmt(item.gift.value_cents)}</small>
        </button>`;
      })
      .join("");
    art.hydrate(invEl);
  }

  function renderTargets() {
    const total = stake();
    art.release(targetsEl);
    targetsEl.innerHTML = gifts
      .map((gift) => {
        const chance = total > 0 ? chanceFor(gift) : 0;
        const invalid = total > 0 && (chance > maxChance || chance < minChance);
        const picked = gift.id === targetId;
        return `<button class="upg-target rarity-${gift.rarity}${picked ? " selected" : ""}${invalid ? " invalid" : ""}" type="button" data-target="${gift.id}" aria-pressed="${picked}">
          <span class="upg-target-tone"></span>
          <span class="upg-target-art">${giftArtHtml(gift, { label: gift.name })}</span>
          <b>${escapeHtml(gift.name)}</b>
          <small>${fmt(gift.value_cents)}</small>
        </button>`;
      })
      .join("");
    art.hydrate(targetsEl);
  }

  function updateWheel() {
    const target = targetGift();
    const total = stake();
    const chance = currentChance();
    const liveGreen = total > 0 && target ? Math.max(0, Math.min(360, chance * 360)) : 0;
    const green = frozenGreen === null ? liveGreen : frozenGreen;
    wheel.style.setProperty("--green", `${green.toFixed(3)}deg`);
    centerArt.textContent = target ? target.emoji : "🎁";
    centerMult.textContent = target && total > 0 ? `×${(target.value_cents / total).toFixed(2)}` : "×—";

    if (!target || total <= 0) {
      chanceEl.textContent = "—";
      chanceBox.classList.remove("danger");
    } else {
      chanceEl.textContent = `${(chance * 100).toFixed(2)}%`;
      chanceBox.classList.toggle("danger", chance > maxChance || chance < minChance);
    }

    const state = validState();
    actionBtn.disabled = spinning || !state.ok;
    if (spinning) actionBtn.textContent = "Крутим…";
    else if (!state.ok) actionBtn.textContent = state.reason;
    else actionBtn.textContent = `Улучшить · ×${(target.value_cents / total).toFixed(2)}`;
  }

  function pickTargetForStake() {
    const total = stake();
    if (total <= 0) return;
    const current = currentChance();
    if (current >= Math.max(minChance, 0.02) && current <= Math.min(maxChance, 0.7)) return;
    let best = null;
    let bestDiff = Infinity;
    for (const gift of gifts) {
      const chance = chanceFor(gift);
      if (chance < 0.08 || chance > Math.min(maxChance, 0.7)) continue;
      const diff = Math.abs(chance - 0.3);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = gift;
      }
    }
    if (!best) {
      best = gifts.find((gift) => {
        const chance = chanceFor(gift);
        return chance >= minChance && chance <= maxChance;
      });
    }
    if (best) targetId = best.id;
  }

  function paint() {
    cashMax.textContent = fmt(store.me?.balance_cents || 0);
    if (!cashInput.matches(":focus")) cashInput.value = inputValue(cashCents);
    renderSelected();
    renderInventory();
    renderTargets();
    updateWheel();
  }

  function setCash(cents) {
    cashCents = Math.max(0, Math.min(Number(cents) || 0, store.me?.balance_cents || 0, maxBet()));
    cashInput.value = inputValue(cashCents);
    pickTargetForStake();
    paint();
  }

  function toggleItem(itemId) {
    if (spinning) return;
    if (selected.has(itemId)) {
      selected.delete(itemId);
    } else {
      if (!items.some((item) => item.id === itemId)) return;
      if (selected.size >= maxItems) {
        toast(`Не больше ${maxItems} предметов за один апгрейд`, "error");
        play("error");
        return;
      }
      selected.add(itemId);
      play("click");
    }
    pickTargetForStake();
    paint();
  }

  /* Стрелка: быстрое раскручивание до крейсерской скорости и долгое
     плавное торможение. Колесо при этом остаётся статичным. */
  const NEEDLE_PEAK = 1080; // градусов в секунду на крейсерской скорости
  const NEEDLE_RAMP_MS = 900; // раскручивание
  const NEEDLE_STOP_MS = 4800; // торможение

  function setNeedle(deg) {
    needleAngle = deg;
    needle.style.transform = `rotate(${needleAngle}deg)`;
  }

  function startNeedle() {
    cancelAnimationFrame(spinRaf);
    const started = performance.now();
    let last = started;
    const step = (now) => {
      const dt = Math.min(64, Math.max(0, now - last)) / 1000;
      last = now;
      // Кубический разгон скорости: к середине раскрутки уже 87% пика.
      const p = Math.min(1, (now - started) / NEEDLE_RAMP_MS);
      const speed = NEEDLE_PEAK * (1 - (1 - p) ** 3);
      setNeedle(needleAngle + speed * dt);
      spinRaf = requestAnimationFrame(step);
    };
    spinRaf = requestAnimationFrame(step);
  }

  function stopNeedle(won, chance) {
    cancelAnimationFrame(spinRaf);
    const green = Math.max(0.5, Math.min(359.5, chance * 360));
    let theta;
    if (won) {
      const margin = Math.min(5, green * 0.2);
      theta = margin + Math.random() * Math.max(0.1, green - margin * 2);
    } else {
      const red = Math.max(0.5, 360 - green);
      const margin = Math.min(5, red * 0.2);
      theta = green + margin + Math.random() * Math.max(0.1, red - margin * 2);
    }

    const currentMod = ((needleAngle % 360) + 360) % 360;
    const delta = (theta - currentMod + 360) % 360;
    const duration = NEEDLE_STOP_MS;
    // Кубическое затухание 1-(1-p)^a: начальная скорость равна крейсерской,
    // поэтому в момент торможения стрелка не дёргается, а дальше долго
    // замедляется и мягко замирает на секторе.
    const targetDistance = (NEEDLE_PEAK * duration) / 1000 / 3;
    const turns = Math.max(2, Math.round((targetDistance - delta) / 360));
    const distance = turns * 360 + delta;
    const curve = Math.max(1.6, Math.min(5, (NEEDLE_PEAK * duration) / 1000 / distance));
    const from = needleAngle;
    const t0 = performance.now();

    return new Promise((resolve) => {
      const frame = (now) => {
        const p = Math.min(1, (now - t0) / duration);
        const eased = 1 - (1 - p) ** curve;
        setNeedle(from + distance * eased);
        if (p < 1) {
          spinRaf = requestAnimationFrame(frame);
        } else {
          setNeedle(from + distance);
          resolve();
        }
      };
      spinRaf = requestAnimationFrame(frame);
    });
  }

  function clearOutcome() {
    clearTimeout(outcomeTimer);
    art.release(outcomeEl);
    outcomeEl.innerHTML = "";
    if (frozenGreen !== null) {
      frozenGreen = null;
      updateWheel();
    }
  }

  function showOutcome(res) {
    clearTimeout(outcomeTimer);
    art.release(outcomeEl);
    frozenGreen = Math.max(0.5, Math.min(359.5, (Number(res.chance) || 0) * 360));
    updateWheel();
    const won = res.won;
    const gift = res.item?.gift || res.target;
    const mult = Number(res.multiplier) || res.target.value_cents / Math.max(1, res.stake_cents);
    outcomeEl.innerHTML = `
      <div class="upg-outcome ${won ? "win" : "lose"}">
        <span class="upg-outcome-kicker">${won ? "Апгрейд успешен" : "Не повезло"}</span>
        <div class="upg-outcome-art">${giftArtHtml(gift, { live: true, label: gift.name })}</div>
        <b>${won ? escapeHtml(gift.name) : `${fmt(res.stake_cents)} сгорели`}</b>
        <small>${won ? `+${fmt(gift.value_cents)} · ×${mult.toFixed(2)}` : `Шанс был ${(res.chance * 100).toFixed(2)}% · цель ${escapeHtml(gift.name)}`}</small>
        <button type="button" data-outcome-close>Продолжить</button>
      </div>`;
    art.hydrate(outcomeEl);
    outcomeTimer = setTimeout(() => {
      clearOutcome();
    }, 7000);
  }

  async function refreshInventory() {
    try {
      const data = await api.get("/inventory");
      items = data.items || [];
      for (const id of [...selected]) {
        if (!items.some((item) => item.id === id)) selected.delete(id);
      }
    } catch {
      /* оставляем текущий список */
    }
  }

  async function runUpgrade() {
    if (spinning) return;
    const state = validState();
    const target = targetGift();
    if (!state.ok || !target) {
      play("error");
      toast(state.reason || "Выбери цель", "error");
      return;
    }

    spinning = true;
    clearOutcome();
    updateWheel();
    play("upgradeSpin");
    haptic("light");
    startNeedle();

    const started = performance.now();
    try {
      const res = await api.post("/upgrade", {
        item_ids: [...selected],
        cash_cents: cashCents,
        target_gift_id: targetId,
      });
      const wait = 850 - (performance.now() - started);
      if (wait > 0) await sleep(wait);
      if (disposed) return;
      await stopNeedle(res.won, res.chance);
      if (disposed) return;

      spinning = false;
      play(res.won ? (Number(res.multiplier) >= 5 ? "bigwin" : "win") : "lose");
      haptic(res.won ? "success" : "error");
      showOutcome(res);

      selected.clear();
      cashCents = 0;
      cashInput.value = inputValue(0);
      await refreshInventory();
      paint();
    } catch (err) {
      cancelAnimationFrame(spinRaf);
      spinning = false;
      play("error");
      toast(err.message, "error");
    } finally {
      spinning = false;
      if (!disposed) paint();
    }
  }

  cashInput.addEventListener("input", () => {
    if (spinning) return;
    cashCents = Math.max(0, Math.min(parseAmount(cashInput.value), store.me?.balance_cents || 0, maxBet()));
    pickTargetForStake();
    renderSelected();
    renderTargets();
    updateWheel();
  });
  cashInput.addEventListener("blur", () => {
    cashInput.value = inputValue(cashCents);
    pickTargetForStake();
    paint();
  });
  cashInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") cashInput.blur();
  });

  root.addEventListener("click", (event) => {
    const pickBtn = event.target.closest("[data-pick]");
    if (pickBtn) {
      toggleItem(Number(pickBtn.dataset.pick));
      return;
    }
    const unpickBtn = event.target.closest("[data-unpick]");
    if (unpickBtn) {
      if (unpickBtn.dataset.unpick === "cash") {
        cashCents = 0;
        cashInput.value = inputValue(0);
      } else {
        selected.delete(Number(unpickBtn.dataset.unpick));
      }
      pickTargetForStake();
      paint();
      return;
    }
    const targetBtn = event.target.closest("[data-target]");
    if (targetBtn) {
      if (spinning) return;
      targetId = targetBtn.dataset.target;
      play("click");
      paint();
      return;
    }
    const cashBtn = event.target.closest("[data-cash]");
    if (cashBtn) {
      const action = cashBtn.dataset.cash;
      if (action === "half") setCash(Math.floor(cashCents / 2));
      else if (action === "double") setCash(cashCents * 2);
      else if (action === "max") setCash(Math.min(store.me?.balance_cents || 0, maxBet()));
      else if (action === "clear") setCash(0);
      else setCash(cashCents + Number(action));
      return;
    }
    if (event.target.closest("[data-outcome-close]")) {
      clearOutcome();
      return;
    }
    if (event.target.closest("#upgBtn")) {
      runUpgrade();
    }
  });

  const unsubscribe = onMe((me) => {
    if (balanceEl) balanceEl.textContent = fmt(me.balance_cents);
    cashMax.textContent = fmt(me.balance_cents);
  });

  renderCashChips();
  pickTargetForStake();
  paint();

  return () => {
    disposed = true;
    cancelAnimationFrame(spinRaf);
    clearTimeout(outcomeTimer);
    unsubscribe();
    art.destroy();
  };
}
