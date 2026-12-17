/* NFT-кейсы: каталог, открытие CS2-лентой в отдельном окне, инвентарь. */

import { api, fmt, haptic, onMe, store } from "../api.js?v=20261217e";
import { createGiftArtHydrator, giftArtHtml, giftPoster } from "../giftart.js?v=20261217e";
import { play } from "../sound.js?v=20261217e";
import storage from "../storage.js?v=20261217e";
import { escapeHtml, icon, openModal, sleep, toast } from "../ui.js?v=20261217e";

const RARITY_RANK = { common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4, mythic: 5 };
const REEL_CARDS = 56;
const REEL_WIN_INDEX = 46;
const REEL_DURATION = 5400;

function nextFrame() {
  return new Promise((resolve) => requestAnimationFrame(resolve));
}

function marketText(g) {
  if (!g?.market_avg_usd_cents) return "средняя цена недоступна";
  const ton = Number(g.market_avg_ton) || 0;
  const tonStr = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(ton);
  return `${g.market_source || "Fragment"} · ≈ ${fmt(g.market_avg_usd_cents)} (${tonStr} TON)`;
}

function marketShort(g) {
  if (!g?.market_avg_usd_cents) return "";
  return `Рынок ≈ ${fmt(g.market_avg_usd_cents)}`;
}

function chanceLabel(chance) {
  const pct = Math.max(0, Number(chance) || 0) * 100;
  if (pct >= 1) return `${pct.toFixed(1)}%`;
  if (pct >= 0.01) return `${pct.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")}%`;
  return `${pct.toFixed(3).replace(/0+$/, "").replace(/\.$/, "")}%`;
}

function itemCard(item) {
  const g = item.gift;
  return `
    <article class="nft-item rarity-${g.rarity}" data-item="${item.id}">
      <div class="nft-item-art">${giftArtHtml(g, { label: g.name })}</div>
      <div class="nft-item-name">${escapeHtml(g.name)}</div>
      <div class="nft-item-sub">${escapeHtml(g.rarity_ru)} · ${escapeHtml(g.collection)}</div>
      <div class="nft-item-value">${fmt(g.value_cents)} <small>в игре</small></div>
      <div class="nft-item-market" title="${escapeHtml(marketText(g))}">${escapeHtml(marketShort(g))}</div>
      <div class="nft-item-actions">
        <button class="btn btn-ghost" type="button" data-sell="${item.id}">Продать</button>
        <button class="btn btn-ghost" type="button" data-to-upgrade="${item.id}">Апгрейд</button>
      </div>
    </article>`;
}

function caseCard(c) {
  const top = c.drops.slice(-3).reverse();
  return `
    <article class="case-card theme-${c.theme}" data-open="${c.id}" role="button" tabindex="0" aria-label="Выбрать кейс ${escapeHtml(c.name)}">
      <div class="case-card-top">
        <span class="case-rtp">RTP ${c.rtp.toFixed(2)}%</span>
        <span class="case-price">${fmt(c.price_cents)}</span>
      </div>
      <div class="case-art" aria-hidden="true">${top.map((d) => giftArtHtml(d.gift, { className: "case-gift" })).join("")}</div>
      <h3>${escapeHtml(c.name)}</h3>
      <p>${escapeHtml(c.tagline)}</p>
      <div class="case-drops">
        ${top
          .map(
            (d) =>
              `<span class="case-drop" title="${escapeHtml(d.gift.name)} · ${chanceLabel(d.chance)}">${d.gift.emoji} ${chanceLabel(d.chance)}</span>`,
          )
          .join("")}
      </div>
      <button class="case-open-btn" type="button" data-open="${c.id}">
        ${icon("case", 16)} Открыть за ${fmt(c.price_cents)}
      </button>
    </article>`;
}

function pickDrop(drops) {
  const total = drops.reduce((sum, d) => sum + (Number(d.chance) || 0), 0);
  let roll = Math.random() * total;
  for (const d of drops) {
    roll -= Number(d.chance) || 0;
    if (roll <= 0) return d;
  }
  return drops[drops.length - 1];
}

function reelCard(gift, poster, isWinner) {
  const art = poster
    ? `<img class="reel-card-img" src="${poster}" alt="" draggable="false">`
    : `<span class="reel-card-emoji">${escapeHtml(gift.emoji || "🎁")}</span>`;
  return `
    <div class="reel-card rarity-${gift.rarity}"${isWinner ? " data-winner-card" : ""}>
      <span class="reel-card-rarity">${escapeHtml(gift.rarity_ru)}</span>
      <div class="reel-card-art">${art}</div>
      <b class="reel-card-name">${escapeHtml(gift.name)}</b>
      <small class="reel-card-value">${fmt(gift.value_cents)}</small>
    </div>`;
}

/* Общая лента прокрутки: используется и в окне открытия, и прямо в меню кейса. */
async function spinReel(stage, { drops, posterMap, winner, duration = REEL_DURATION, hydrate, onCancel, shouldAbort }) {
  const cards = [];
  for (let i = 0; i < REEL_CARDS; i += 1) {
    const gift = i === REEL_WIN_INDEX ? winner : pickDrop(drops).gift;
    cards.push(reelCard(gift, posterMap.get(gift.id) || "", i === REEL_WIN_INDEX));
  }
  stage.innerHTML = `
    <div class="case-reel-viewport" id="caseReelViewport">
      <div class="case-reel-marker" aria-hidden="true"></div>
      <div class="case-reel-track" id="caseReelTrack">${cards.join("")}</div>
      <div class="case-reel-fade left" aria-hidden="true"></div>
      <div class="case-reel-fade right" aria-hidden="true"></div>
    </div>
    <p class="case-reel-hint" id="caseReelHint">Лента замедляется и остановится на выигрыше…</p>`;
  hydrate?.();
  await nextFrame();
  await nextFrame();
  if (shouldAbort?.()) return false;

  const viewport = stage.querySelector("#caseReelViewport");
  const track = stage.querySelector("#caseReelTrack");
  const hint = stage.querySelector("#caseReelHint");
  const winnerCard = track?.querySelector("[data-winner-card]");
  const firstCard = track?.firstElementChild;
  if (!viewport || !track || !hint || !winnerCard || !firstCard) return false;

  const styles = getComputedStyle(track);
  const gap = parseFloat(styles.columnGap || styles.gap) || 0;
  const cardWidth = firstCard.getBoundingClientRect().width;
  const step = cardWidth + gap;
  const viewportRect = viewport.getBoundingClientRect();
  const centerX = viewportRect.left + viewportRect.width / 2;
  const targetX = viewport.clientWidth / 2 - (REEL_WIN_INDEX * step + cardWidth / 2);

  track.style.transition = "none";
  track.style.transform = "translate3d(0px,0,0)";
  void track.offsetWidth;

  let stopped = false;
  let raf = 0;
  let lastIndex = -1;
  let lastTickAt = 0;
  const tick = () => {
    if (stopped) return;
    const left = track.getBoundingClientRect().left;
    const idx = Math.floor((centerX - left) / step);
    const tickAt = performance.now();
    if (idx !== lastIndex && tickAt - lastTickAt >= 70) {
      lastIndex = idx;
      lastTickAt = tickAt;
      play("reel");
    }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  let resolveCancel = null;
  const spinDone = new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(fallback);
      track.removeEventListener("transitionend", onEnd);
      resolve();
    };
    const onEnd = (event) => {
      if (event.target === track && event.propertyName === "transform") finish();
    };
    const fallback = setTimeout(finish, duration + 400);
    track.addEventListener("transitionend", onEnd);
    resolveCancel = finish;
  });
  onCancel?.(() => {
    stopped = true;
    cancelAnimationFrame(raf);
    resolveCancel?.();
  });

  track.style.willChange = "transform";
  track.style.transition = `transform ${duration}ms cubic-bezier(0.08, 0.7, 0.05, 1)`;
  requestAnimationFrame(() => {
    track.style.transform = `translate3d(${targetX.toFixed(2)}px,0,0)`;
  });

  await spinDone;
  stopped = true;
  cancelAnimationFrame(raf);
  track.style.willChange = "auto";
  viewport.classList.add("is-done");
  winnerCard.classList.add("is-win");
  hint.textContent = "Лента остановилась!";
  return true;
}

export async function render(root) {
  let catalog;
  let inv;
  try {
    [catalog, inv] = await Promise.all([api.get("/cases"), api.get("/inventory")]);
  } catch (err) {
    root.innerHTML = `<div class="empty-state"><div class="empty-icon">${icon("case", 30)}</div>
      <h3>Не получилось загрузить кейсы</h3><p>${escapeHtml(err.message || "Ошибка сети")}</p>
      <button class="btn btn-primary" type="button" onclick="location.reload()">Попробовать снова</button></div>`;
    return;
  }

  const cases = catalog.cases || [];
  let items = inv.items || [];
  let busy = false;
  let disposed = false;
  let activeClose = null;
  let activePicker = null;

  root.innerHTML = `
    <div class="nft-shell">
      <div class="game-head">
        <a class="icon-btn" href="#/home" aria-label="На главную">${icon("back")}</a>
        <div class="game-cover-mini theme-cases"><span>🎁</span></div>
        <div class="game-title">
          <h1>NFT-кейсы</h1>
          <p>Подарки Telegram с анимациями · RTP кейсов ≈ 97% · продажа и апгрейд</p>
        </div>
        <div class="game-balance"><span>Баланс</span><b id="casesBalance">${fmt(store.me.balance_cents)}</b></div>
      </div>

      <section class="nft-hero">
        <div class="nft-hero-copy">
          <span class="nft-hero-badge">${icon("spark", 13)} Подарки Telegram · живые анимации</span>
          <h2>Открывай кейсы. Собирай <span>подарки Telegram.</span></h2>
          <p>Настоящие коллекции Telegram — Plush Pepe, Durov's Cap, Genie Lamp и другие — с официальными Lottie-анимациями. Внутри — игровая оценка и справка по средней цене на Fragment. Подарок падает в инвентарь: продай его в баланс или отправь в NFT-апгрейд.</p>
        </div>
        <div class="nft-hero-art" aria-hidden="true"><span>🧸</span><span>🧞</span><span>🧢</span></div>
      </section>

      <div class="case-grid">
        ${cases.map(caseCard).join("")}
      </div>

      <section class="card nft-inventory-card">
        <div class="nft-inventory-head">
          <div>
            <h3>Мой инвентарь</h3>
            <p id="casesInvSub">${inv.count} ${plural(inv.count, "предмет", "предмета", "предметов")} · оцениваются в ${fmt(inv.total_value_cents)}</p>
          </div>
          <div class="nft-inventory-head-right">
            <span class="nft-inv-value">Стоимость: <b id="casesInvValue">${fmt(inv.total_value_cents)}</b></span>
            <a class="btn btn-primary btn-sm" href="#/upgrade">${icon("upgrade", 15)} В NFT-апгрейд</a>
          </div>
        </div>
        <div class="nft-items" id="casesInvList"></div>
      </section>
    </div>`;

  const listEl = root.querySelector("#casesInvList");
  const subEl = root.querySelector("#casesInvSub");
  const valueEl = root.querySelector("#casesInvValue");
  const balanceEl = root.querySelector("#casesBalance");
  const art = createGiftArtHydrator();

  function plural(n, one, few, many) {
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return one;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
    return many;
  }

  function totalValue() {
    return items.reduce((sum, item) => sum + item.gift.value_cents, 0);
  }

  function renderInventory() {
    const total = totalValue();
    subEl.textContent = `${items.length} ${plural(items.length, "предмет", "предмета", "предметов")} · оцениваются в ${fmt(total)}`;
    valueEl.textContent = fmt(total);
    art.release(listEl);
    if (!items.length) {
      listEl.innerHTML = `<div class="nft-empty">${icon("gift", 20)}<span>Инвентарь пуст. Открой первый кейс — подарок появится здесь.</span></div>`;
      return;
    }
    listEl.innerHTML = items.map(itemCard).join("");
    art.hydrate(listEl);
  }

  function goUpgrade(itemId) {
    try {
      storage.setItem("dm_upgrade_item", String(itemId));
    } catch {
      /* хранилище недоступно */
    }
    location.hash = "#/upgrade";
  }

  function setButtonsDisabled(disabled) {
    root.querySelectorAll("button[data-open]").forEach((b) => {
      b.disabled = disabled;
    });
    root.querySelectorAll(".case-card").forEach((card) => {
      card.classList.toggle("is-busy", disabled);
      if (disabled) card.setAttribute("aria-disabled", "true");
      else card.removeAttribute("aria-disabled");
    });
  }

  async function sellItem(itemId, button) {
    if (busy) return;
    busy = true;
    if (button) button.disabled = true;
    try {
      const res = await api.post("/inventory/sell", { item_id: Number(itemId) });
      items = items.filter((item) => item.id !== Number(itemId));
      renderInventory();
      haptic("success");
      play("coin");
      toast(`Подарок продан: +${fmt(res.value_cents)}`, "success", 2000);
    } catch (err) {
      play("error");
      toast(err.message, "error");
      if (button) button.disabled = false;
    } finally {
      busy = false;
    }
  }

  function openCaseMenu(caseId) {
    if (busy) return;
    const box = cases.find((c) => c.id === caseId);
    if (!box) return;
    const drops = (box.drops || []).slice().sort((a, b) => b.gift.value_cents - a.gift.value_cents);
    activePicker?.close();
    let quantity = 1;

    const modal = openModal(
      `<div class="case-picker">
        <div class="case-modal-head">
          <div>
            <span class="case-modal-kicker">${icon("case", 14)} NFT-кейс · ${drops.length} ${plural(drops.length, "подарок", "подарка", "подарков")}</span>
            <h2>${escapeHtml(box.name)}</h2>
            <p class="case-picker-tagline">${escapeHtml(box.tagline)}</p>
          </div>
          <button class="case-modal-close" type="button" data-picker-close aria-label="Закрыть">${icon("close", 20)}</button>
        </div>
        <div class="case-picker-meta">
          <span class="case-picker-badge">Цена: <b>${fmt(box.price_cents)}</b></span>
          <span class="case-picker-badge">RTP: <b>${box.rtp.toFixed(2)}%</b></span>
        </div>
        <div class="case-picker-body">
          <div class="case-picker-list-wrap">
            <div class="case-picker-list-title">Что может выпасть</div>
            <div class="case-picker-list" role="list">
              ${drops
                .map((d) => {
                  const g = d.gift;
                  return `<div class="case-pick-row rarity-${g.rarity}" role="listitem">
                    <span class="case-pick-art-wrap">${giftArtHtml(g, { label: g.name })}</span>
                    <span class="case-pick-info">
                      <b>${escapeHtml(g.name)}</b>
                      <small>${escapeHtml(g.rarity_ru)} · ${escapeHtml(g.collection)}</small>
                    </span>
                    <span class="case-pick-chance" title="Шанс выпадения за один кейс">${chanceLabel(d.chance)}</span>
                    <span class="case-pick-value">${fmt(g.value_cents)}</span>
                  </div>`;
                })
                .join("")}
            </div>
            <p class="case-picker-note">Шансы указаны на один кейс. Все подарки попадают в инвентарь.</p>
          </div>
          <aside class="case-picker-side">
            <div class="case-picker-side-title">Сколько кейсов открыть?</div>
            <div class="case-qty-stepper">
              <button class="case-qty-btn" type="button" data-qty-step="-1" aria-label="Уменьшить количество">−</button>
              <input class="case-qty-input" id="pickerQty" type="number" min="1" max="10" step="1" value="1" inputmode="numeric" aria-label="Количество кейсов от 1 до 10">
              <button class="case-qty-btn" type="button" data-qty-step="1" aria-label="Увеличить количество">+</button>
            </div>
            <div class="case-qty-presets" aria-label="Быстрый выбор количества">
              ${[1, 2, 5, 10]
                .map((n) => `<button class="case-qty-preset" type="button" data-qty-set="${n}">${n}</button>`)
                .join("")}
            </div>
            <div class="case-picker-summary">
              <div><span>Цена за кейс</span><b>${fmt(box.price_cents)}</b></div>
              <div><span>Кейсов</span><b id="pickerQtyLabel">1</b></div>
              <div class="case-picker-total"><span>Итого</span><b id="pickerTotal">${fmt(box.price_cents)}</b></div>
            </div>
            <p class="case-picker-balance" id="pickerHint"></p>
            <button class="case-picker-open-btn" id="pickerOpenBtn" type="button" data-picker-open>
              ${icon("case", 17)} <span id="pickerOpenLabel">Открыть 1 кейс</span>
            </button>
          </aside>
        </div>
      </div>`,
      { className: "modal-case modal-case-picker", dismissible: false },
    );

    const { overlay } = modal;
    const pickerArt = createGiftArtHydrator();
    pickerArt.hydrate(overlay);
    const qtyInput = overlay.querySelector("#pickerQty");
    const qtyLabel = overlay.querySelector("#pickerQtyLabel");
    const totalEl = overlay.querySelector("#pickerTotal");
    const hintEl = overlay.querySelector("#pickerHint");
    const openBtn = overlay.querySelector("#pickerOpenBtn");
    const openLabel = overlay.querySelector("#pickerOpenLabel");
    let closed = false;
    let spinning = false;
    let cancelSpin = null;

    function refresh() {
      if (spinning) return;
      const balance = Math.max(0, Math.floor(Number(store.me?.balance_cents) || 0));
      const total = box.price_cents * quantity;
      qtyLabel.textContent = String(quantity);
      totalEl.textContent = fmt(total);
      const short = balance < total;
      hintEl.textContent = short
        ? `Не хватает ${fmt(total - balance)} · баланс ${fmt(balance)}`
        : `Баланс: ${fmt(balance)}`;
      hintEl.classList.toggle("is-short", short);
      openBtn.disabled = short;
      openLabel.textContent = `Открыть ${quantity} ${plural(quantity, "кейс", "кейса", "кейсов")} · ${fmt(total)}`;
      openBtn.dataset.quantity = String(quantity);
      overlay.querySelectorAll("[data-qty-step]").forEach((btn) => {
        const step = Number(btn.dataset.qtyStep);
        btn.disabled = step < 0 ? quantity <= 1 : quantity >= 10;
      });
      overlay.querySelectorAll("[data-qty-set]").forEach((btn) => {
        btn.classList.toggle("is-active", Number(btn.dataset.qtySet) === quantity);
      });
    }

    const setQty = (value, { syncInput = true } = {}) => {
      const n = Math.trunc(Number(value));
      quantity = Math.max(1, Math.min(10, Number.isFinite(n) ? n : 1));
      if (syncInput) qtyInput.value = String(quantity);
      refresh();
    };

    const close = () => {
      if (closed) return;
      closed = true;
      cancelSpin?.();
      document.removeEventListener("keydown", onKey);
      pickerArt.destroy();
      modal.close();
      if (activePicker === picker) activePicker = null;
    };
    const onKey = (event) => {
      if (event.key === "Escape" && !spinning) close();
    };
    const picker = { close, refresh };
    activePicker = picker;
    document.addEventListener("keydown", onKey);
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay && !spinning) close();
    });
    const closeBtn = overlay.querySelector("[data-picker-close]");
    closeBtn?.addEventListener("click", () => {
      if (!spinning) close();
    });
    overlay.querySelectorAll("[data-qty-step]").forEach((btn) => {
      btn.addEventListener("click", () => setQty(quantity + Number(btn.dataset.qtyStep)));
    });
    overlay.querySelectorAll("[data-qty-set]").forEach((btn) => {
      btn.addEventListener("click", () => setQty(Number(btn.dataset.qtySet)));
    });
    qtyInput.addEventListener("input", () => {
      if (qtyInput.value === "") return;
      const n = Math.trunc(Number(qtyInput.value));
      if (!Number.isFinite(n)) return;
      const next = Math.max(1, Math.min(10, n));
      if (String(next) !== qtyInput.value) qtyInput.value = String(next);
      quantity = next;
      refresh();
    });
    qtyInput.addEventListener("blur", () => {
      qtyInput.value = String(quantity);
    });
    qtyInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        openBtn.click();
      }
    });
    openBtn.addEventListener("click", () => {
      if (openBtn.disabled || busy || spinning) return;
      const chosen = quantity;
      spinning = true;
      runPickerOpen(chosen);
    });

    /* Прокрутка и результат показываются в самом меню, без открытия второго окна. */
    async function runPickerOpen(chosen) {
      busy = true;
      setButtonsDisabled(true);
      if (closeBtn) closeBtn.disabled = true;
      play("caseOpen");
      haptic("light");

      const body = overlay.querySelector(".case-picker-body");
      const listWrap = overlay.querySelector(".case-picker-list-wrap");
      const side = overlay.querySelector(".case-picker-side");
      if (listWrap) listWrap.hidden = true;
      if (side) side.hidden = true;
      const stage = document.createElement("div");
      stage.className = "case-stage case-picker-stage";
      stage.innerHTML = `<div class="case-stage-loading"><span class="spinner"></span><p>${chosen === 1 ? "Достаём подарок из кейса…" : `Открываем ${chosen} ${plural(chosen, "кейс", "кейса", "кейсов")}…`}</p></div>`;
      const resultHost = document.createElement("div");
      resultHost.className = "case-result-host";
      body.append(stage, resultHost);

      const fail = (message) => {
        if (closed || disposed) return;
        stage.innerHTML = `
          <div class="case-stage-error">
            <div class="case-stage-emoji">😿</div>
            <p>${escapeHtml(message || "Не удалось открыть кейс")}</p>
            <button class="btn btn-primary" type="button" data-picker-retry-close>Закрыть</button>
          </div>`;
        resultHost.innerHTML = "";
        pickerArt.hydrate(stage);
        stage.querySelector("[data-picker-retry-close]")?.addEventListener("click", close);
        play("error");
        haptic("error");
        spinning = false;
        busy = false;
        if (closeBtn) closeBtn.disabled = false;
        setButtonsDisabled(false);
      };

      const drops = box.drops || [];
      let posters = [];
      try {
        posters = await Promise.all(drops.map((d) => giftPoster(d.gift).catch(() => "")));
      } catch {
        posters = [];
      }
      const posterMap = new Map();
      drops.forEach((d, idx) => posterMap.set(d.gift.id, posters[idx] || ""));

      let res;
      try {
        res = await api.post("/cases/open", { case_id: box.id, quantity: chosen });
      } catch (err) {
        if (!disposed) setButtonsDisabled(false);
        fail(err?.message);
        return;
      }

      const newItems = Array.isArray(res.items) ? res.items.slice() : res.item ? [res.item] : [];
      items = [...newItems.slice().reverse(), ...items];
      if (closed || disposed) {
        if (!disposed) renderInventory();
        busy = false;
        if (!disposed) setButtonsDisabled(false);
        return;
      }
      if (!newItems.length) {
        fail("Не удалось получить результаты открытия");
        return;
      }
      renderInventory();

      const best = newItems.reduce((a, b) => (b.gift.value_cents > a.gift.value_cents ? b : a), newItems[0]);
      const spun = await spinReel(stage, {
        drops,
        posterMap,
        winner: best.gift,
        duration: chosen === 1 ? REEL_DURATION : Math.min(REEL_DURATION, 2200 + chosen * 180),
        hydrate: () => pickerArt.hydrate(stage),
        onCancel: (cancel) => {
          cancelSpin = cancel;
        },
        shouldAbort: () => closed || disposed,
      });
      if (!spun) {
        if (!closed && !disposed) fail("Не удалось построить ленту кейса");
        return;
      }
      if (closed || disposed) return;

      const rank = RARITY_RANK[best.gift.rarity] ?? 0;
      play("reveal", { rank });
      haptic(rank >= 3 ? "success" : "light");
      await sleep(chosen === 1 ? 620 : 360);
      if (closed || disposed) return;

      if (chosen === 1) {
        const winner = best.gift;
        resultHost.innerHTML = `
          <div class="case-result rarity-${winner.rarity}">
            <div class="case-result-art">${giftArtHtml(winner, { live: true, label: winner.name })}</div>
            <div class="case-result-body">
              <span class="case-result-kicker">${escapeHtml(winner.rarity_label)} · ${escapeHtml(winner.rarity_ru)}</span>
              <h3>${escapeHtml(winner.name)}</h3>
              <p>${escapeHtml(winner.collection)} · уже в инвентаре</p>
              <div class="case-result-value">${fmt(winner.value_cents)} <small>игровая оценка</small></div>
              <p class="case-result-market">${icon("spark", 12)} Средняя цена: ${escapeHtml(marketText(winner))}</p>
              <div class="case-result-actions">
                <button class="btn btn-ghost" type="button" data-reveal="sell">${icon("coin", 15)} Продать за ${fmt(winner.value_cents)}</button>
                <button class="btn btn-primary" type="button" data-reveal="upgrade">${icon("upgrade", 15)} В NFT-апгрейд</button>
                <button class="btn btn-ghost" type="button" data-reveal="keep">Забрать</button>
              </div>
            </div>
          </div>`;
        pickerArt.hydrate(resultHost);
        resultHost.querySelector("[data-reveal='keep']")?.addEventListener("click", close);
        resultHost.querySelector("[data-reveal='upgrade']")?.addEventListener("click", () => {
          const itemId = best.id;
          close();
          goUpgrade(itemId);
        });
        resultHost.querySelector("[data-reveal='sell']")?.addEventListener("click", async (event) => {
          const button = event.currentTarget;
          resultHost.querySelectorAll("[data-reveal]").forEach((b) => {
            b.disabled = true;
          });
          try {
            const sold = await api.post("/inventory/sell", { item_id: best.id });
            items = items.filter((item) => item.id !== best.id);
            renderInventory();
            close();
            play("coin");
            haptic("success");
            toast(`Подарок продан: +${fmt(sold.value_cents)}`, "success", 2000);
          } catch (err) {
            resultHost.querySelectorAll("[data-reveal]").forEach((b) => {
              b.disabled = false;
            });
            button.disabled = false;
            play("error");
            toast(err.message, "error");
          }
        });
      } else {
        const totalValue = newItems.reduce((sum, it) => sum + it.gift.value_cents, 0);
        stage.innerHTML = `
          <div class="case-batch-summary">
            <div><span>Открыто</span><b>${newItems.length} ${plural(newItems.length, "кейс", "кейса", "кейсов")}</b></div>
            <div><span>Стоимость дропа</span><b>${fmt(totalValue)}</b></div>
            <div><span>Лучший подарок</span><b>${escapeHtml(best.gift.name)} · ${fmt(best.gift.value_cents)}</b></div>
          </div>
          <div class="case-batch-grid">
            ${newItems
              .map((it, idx) => {
                const g = it.gift;
                return `<article class="case-batch-card rarity-${g.rarity}" style="--i:${idx}">
                  <span class="case-batch-rarity">${escapeHtml(g.rarity_ru)}</span>
                  <div class="case-batch-art">${giftArtHtml(g, { live: true, label: g.name })}</div>
                  <b class="case-batch-name">${escapeHtml(g.name)}</b>
                  <small class="case-batch-value">${fmt(g.value_cents)}</small>
                </article>`;
              })
              .join("")}
          </div>`;
        pickerArt.hydrate(stage);
        resultHost.innerHTML = `
          <div class="case-batch-total">Получено ${newItems.length} ${plural(newItems.length, "подарок", "подарка", "подарков")} на <b>${fmt(totalValue)}</b> · списано <b>${fmt(res.total_cost_cents ?? box.price_cents * chosen)}</b></div>
          <div class="case-batch-actions">
            <button class="btn btn-ghost" type="button" data-batch-sell>${icon("coin", 15)} Продать всё · +${fmt(totalValue)}</button>
            <button class="btn btn-primary" type="button" data-batch-keep>Забрать всё</button>
          </div>`;
        resultHost.querySelector("[data-batch-keep]")?.addEventListener("click", close);
        let selling = false;
        resultHost.querySelector("[data-batch-sell]")?.addEventListener("click", async (event) => {
          if (selling) return;
          selling = true;
          const sellBtn = event.currentTarget;
          const keepBtn = resultHost.querySelector("[data-batch-keep]");
          sellBtn.disabled = true;
          if (keepBtn) keepBtn.disabled = true;
          if (closeBtn) closeBtn.disabled = true;
          let soldCount = 0;
          let soldValue = 0;
          let failed = 0;
          let lastError = "";
          for (const it of newItems) {
            try {
              const sold = await api.post("/inventory/sell", { item_id: it.id });
              soldCount += 1;
              soldValue += Number(sold.value_cents) || 0;
              items = items.filter((entry) => entry.id !== it.id);
            } catch (err) {
              failed += 1;
              lastError = err?.message || "ошибка";
            }
          }
          selling = false;
          if (disposed || closed) return;
          renderInventory();
          if (failed === 0) {
            play("coin");
            haptic("success");
            toast(`Продано ${soldCount} ${plural(soldCount, "подарок", "подарка", "подарков")}: +${fmt(soldValue)}`, "success", 2200);
          } else {
            play("error");
            toast(`Продано ${soldCount} из ${newItems.length}, остальные остались в инвентаре: ${lastError}`, "error", 2600);
          }
          close();
        });
      }

      spinning = false;
      busy = false;
      if (closeBtn) closeBtn.disabled = false;
      setButtonsDisabled(false);
    }

    refresh();
  }

  function openBatchCases(box, quantity) {
    if (busy) return;
    const totalCost = box.price_cents * quantity;
    if ((store.me?.balance_cents || 0) < totalCost) {
      play("error");
      toast("Недостаточно средств для выбранного количества кейсов", "error");
      return;
    }

    busy = true;
    setButtonsDisabled(true);
    play("caseOpen");
    haptic("light");

    const modal = openModal(
      `<div class="case-modal case-batch">
        <div class="case-modal-head">
          <div>
            <span class="case-modal-kicker">${icon("case", 14)} Открытие ${quantity} ${plural(quantity, "кейса", "кейсов", "кейсов")}</span>
            <h2>${escapeHtml(box.name)} × ${quantity}</h2>
          </div>
          <button class="case-modal-close" type="button" data-batch-close aria-label="Закрыть" disabled>${icon("close", 20)}</button>
        </div>
        <div class="case-stage case-batch-stage" id="caseBatchStage">
          <div class="case-stage-loading"><span class="spinner"></span><p>Открываем ${quantity} ${plural(quantity, "кейс", "кейса", "кейсов")}…</p></div>
        </div>
        <div class="case-batch-footer" id="caseBatchFooter"></div>
      </div>`,
      { className: "modal-case modal-case-batch", dismissible: false },
    );

    const { overlay } = modal;
    const modalArt = createGiftArtHydrator();
    const closeBtn = overlay.querySelector("[data-batch-close]");
    const stage = overlay.querySelector("#caseBatchStage");
    const footer = overlay.querySelector("#caseBatchFooter");
    let closed = false;
    let finished = false;
    let selling = false;

    const closeBatch = () => {
      if (closed) return;
      closed = true;
      modalArt.destroy();
      modal.close();
      if (activeClose === closeBatch) activeClose = null;
    };
    activeClose = closeBatch;
    closeBtn.addEventListener("click", () => {
      if (finished) closeBatch();
    });

    const fail = (message) => {
      if (closed) return;
      finished = true;
      closeBtn.disabled = false;
      stage.innerHTML = `
        <div class="case-stage-error">
          <div class="case-stage-emoji">😿</div>
          <p>${escapeHtml(message || "Не удалось открыть кейсы")}</p>
          <button class="btn btn-primary" type="button" data-batch-keep>Закрыть</button>
        </div>`;
      footer.innerHTML = "";
      stage.querySelector("[data-batch-keep]")?.addEventListener("click", closeBatch);
      play("error");
      haptic("error");
    };

    (async () => {
      let res;
      try {
        res = await api.post("/cases/open", { case_id: box.id, quantity });
      } catch (err) {
        busy = false;
        if (!disposed) setButtonsDisabled(false);
        fail(err?.message);
        return;
      }

      const newItems = Array.isArray(res.items) ? res.items.slice() : res.item ? [res.item] : [];
      if (closed || disposed) {
        items = [...newItems.slice().reverse(), ...items];
        busy = false;
        if (!disposed) {
          renderInventory();
          setButtonsDisabled(false);
        }
        return;
      }
      if (!newItems.length) {
        busy = false;
        setButtonsDisabled(false);
        fail("Не удалось получить результаты открытия");
        return;
      }

      items = [...newItems.slice().reverse(), ...items];
      renderInventory();
      const totalValue = newItems.reduce((sum, it) => sum + it.gift.value_cents, 0);
      const best = newItems.reduce((a, b) => (b.gift.value_cents > a.gift.value_cents ? b : a), newItems[0]);

      stage.innerHTML = `
        <div class="case-batch-summary">
          <div><span>Открыто</span><b>${newItems.length} ${plural(newItems.length, "кейс", "кейса", "кейсов")}</b></div>
          <div><span>Стоимость дропа</span><b>${fmt(totalValue)}</b></div>
          <div><span>Лучший подарок</span><b>${escapeHtml(best.gift.name)} · ${fmt(best.gift.value_cents)}</b></div>
        </div>
        <div class="case-batch-grid">
          ${newItems
            .map((it, idx) => {
              const g = it.gift;
              return `<article class="case-batch-card rarity-${g.rarity}" style="--i:${idx}">
                <span class="case-batch-rarity">${escapeHtml(g.rarity_ru)}</span>
                <div class="case-batch-art">${giftArtHtml(g, { live: true, label: g.name })}</div>
                <b class="case-batch-name">${escapeHtml(g.name)}</b>
                <small class="case-batch-value">${fmt(g.value_cents)}</small>
              </article>`;
            })
            .join("")}
        </div>`;
      modalArt.hydrate(stage);
      footer.innerHTML = `
        <div class="case-batch-total">Получено ${newItems.length} ${plural(newItems.length, "подарок", "подарка", "подарков")} на <b>${fmt(totalValue)}</b> · списано <b>${fmt(res.total_cost_cents ?? totalCost)}</b></div>
        <div class="case-batch-actions">
          <button class="btn btn-ghost" type="button" data-batch-sell>${icon("coin", 15)} Продать всё · +${fmt(totalValue)}</button>
          <button class="btn btn-primary" type="button" data-batch-keep>Забрать всё</button>
        </div>`;
      finished = true;
      closeBtn.disabled = false;
      busy = false;
      setButtonsDisabled(false);

      const rank = RARITY_RANK[best.gift.rarity] ?? 0;
      play("reveal", { rank });
      haptic(rank >= 3 ? "success" : "light");

      footer.querySelector("[data-batch-keep]")?.addEventListener("click", closeBatch);
      footer.querySelector("[data-batch-sell]")?.addEventListener("click", async (event) => {
        if (selling) return;
        selling = true;
        const sellBtn = event.currentTarget;
        const keepBtn = footer.querySelector("[data-batch-keep]");
        sellBtn.disabled = true;
        if (keepBtn) keepBtn.disabled = true;
        closeBtn.disabled = true;
        let soldCount = 0;
        let soldValue = 0;
        let failed = 0;
        let lastError = "";
        for (const it of newItems) {
          try {
            const sold = await api.post("/inventory/sell", { item_id: it.id });
            soldCount += 1;
            soldValue += Number(sold.value_cents) || 0;
            items = items.filter((entry) => entry.id !== it.id);
          } catch (err) {
            failed += 1;
            lastError = err?.message || "ошибка";
          }
        }
        selling = false;
        if (disposed || closed) return;
        renderInventory();
        if (failed === 0) {
          play("coin");
          haptic("success");
          toast(`Продано ${soldCount} ${plural(soldCount, "подарок", "подарка", "подарков")}: +${fmt(soldValue)}`, "success", 2200);
        } else {
          play("error");
          toast(`Продано ${soldCount} из ${newItems.length}, остальные остались в инвентаре: ${lastError}`, "error", 2600);
        }
        closeBatch();
      });
    })();
  }

  function openCase(caseId) {
    if (busy) return;
    const box = cases.find((c) => c.id === caseId);
    if (!box) return;
    const price = box.price_cents;
    if ((store.me?.balance_cents || 0) < price) {
      play("error");
      toast("Недостаточно средств — попробуй кейс подешевле или заработай в кликере", "error");
      return;
    }

    busy = true;
    setButtonsDisabled(true);
    play("caseOpen");
    haptic("light");

    const modal = openModal(
      `<div class="case-modal">
        <div class="case-modal-head">
          <div>
            <span class="case-modal-kicker">${icon("case", 14)} Открытие кейса</span>
            <h2>${escapeHtml(box.name)}</h2>
          </div>
          <button class="case-modal-close" type="button" data-case-close aria-label="Закрыть" disabled>${icon("close", 20)}</button>
        </div>
        <div class="case-stage" id="caseStage">
          <div class="case-stage-loading"><span class="spinner"></span><p>Достаём подарок из кейса…</p></div>
        </div>
        <div class="case-result-host" id="caseResult"></div>
      </div>`,
      { className: "modal-case", dismissible: false },
    );

    const modalArt = createGiftArtHydrator();
    const closeBtn = modal.overlay.querySelector("[data-case-close]");
    const stage = modal.overlay.querySelector("#caseStage");
    const resultHost = modal.overlay.querySelector("#caseResult");
    let closed = false;
    let finished = false;
    let cancelSpin = null;

    const closeCase = () => {
      if (closed) return;
      closed = true;
      cancelSpin?.();
      modalArt.destroy();
      modal.close();
      if (activeClose === closeCase) activeClose = null;
    };
    activeClose = closeCase;
    closeBtn.addEventListener("click", () => {
      if (finished) closeCase();
    });

    const fail = (message) => {
      if (closed) return;
      finished = true;
      closeBtn.disabled = false;
      stage.innerHTML = `
        <div class="case-stage-error">
          <div class="case-stage-emoji">😔</div>
          <p>${escapeHtml(message || "Кейс не открылся")}</p>
          <button class="btn btn-primary" type="button" data-reveal="keep">Понятно</button>
        </div>`;
      resultHost.innerHTML = "";
      stage.querySelector("[data-reveal='keep']")?.addEventListener("click", closeCase);
      play("error");
      haptic("error");
    };

    const drops = box.drops || [];
    const postersPromise = Promise.all(drops.map((d) => giftPoster(d.gift).catch(() => "")));

    (async () => {
      let res;
      let posters;
      try {
        [res, posters] = await Promise.all([
          api.post("/cases/open", { case_id: caseId }),
          postersPromise,
        ]);
      } catch (err) {
        busy = false;
        if (!disposed) setButtonsDisabled(false);
        fail(err?.message);
        return;
      }

      if (closed || disposed) {
        items = [res.item, ...items];
        if (!disposed) renderInventory();
        busy = false;
        if (!disposed) setButtonsDisabled(false);
        return;
      }

      const posterMap = new Map();
      drops.forEach((d, idx) => posterMap.set(d.gift.id, posters[idx] || ""));

      const winner = res.gift;
      const spun = await spinReel(stage, {
        drops,
        posterMap,
        winner,
        hydrate: () => modalArt.hydrate(stage),
        onCancel: (cancel) => {
          cancelSpin = cancel;
        },
        shouldAbort: () => closed || disposed,
      });
      if (!spun) {
        if (!closed && !disposed) {
          fail("Не удалось построить ленту кейса");
          busy = false;
          setButtonsDisabled(false);
        }
        return;
      }
      if (closed || disposed) return;

      const rank = RARITY_RANK[winner.rarity] ?? 0;
      items = [res.item, ...items];
      renderInventory();
      play("reveal", { rank });
      haptic(rank >= 3 ? "success" : "light");

      await sleep(620);
      if (closed || disposed) return;

      resultHost.innerHTML = `
        <div class="case-result rarity-${winner.rarity}">
          <div class="case-result-art">${giftArtHtml(winner, { live: true, label: winner.name })}</div>
          <div class="case-result-body">
            <span class="case-result-kicker">${escapeHtml(winner.rarity_label)} · ${escapeHtml(winner.rarity_ru)}</span>
            <h3>${escapeHtml(winner.name)}</h3>
            <p>${escapeHtml(winner.collection)} · уже в инвентаре</p>
            <div class="case-result-value">${fmt(winner.value_cents)} <small>игровая оценка</small></div>
            <p class="case-result-market">${icon("spark", 12)} Средняя цена: ${escapeHtml(marketText(winner))}</p>
            <div class="case-result-actions">
              <button class="btn btn-ghost" type="button" data-reveal="sell">${icon("coin", 15)} Продать за ${fmt(winner.value_cents)}</button>
              <button class="btn btn-primary" type="button" data-reveal="upgrade">${icon("upgrade", 15)} В NFT-апгрейд</button>
              <button class="btn btn-ghost" type="button" data-reveal="keep">Забрать</button>
            </div>
          </div>
        </div>`;
      modalArt.hydrate(resultHost);
      finished = true;
      closeBtn.disabled = false;
      busy = false;
      setButtonsDisabled(false);

      resultHost.querySelector("[data-reveal='keep']")?.addEventListener("click", closeCase);
      resultHost.querySelector("[data-reveal='upgrade']")?.addEventListener("click", () => {
        const itemId = res.item.id;
        closeCase();
        goUpgrade(itemId);
      });
      resultHost.querySelector("[data-reveal='sell']")?.addEventListener("click", async (event) => {
        const btn = event.currentTarget;
        btn.disabled = true;
        resultHost.querySelectorAll("[data-reveal]").forEach((b) => {
          b.disabled = true;
        });
        try {
          const sold = await api.post("/inventory/sell", { item_id: res.item.id });
          items = items.filter((item) => item.id !== res.item.id);
          renderInventory();
          closeCase();
          play("coin");
          haptic("success");
          toast(`Подарок продан: +${fmt(sold.value_cents)}`, "success", 2000);
        } catch (err) {
          resultHost.querySelectorAll("[data-reveal]").forEach((b) => {
            b.disabled = false;
          });
          play("error");
          toast(err.message, "error");
        }
      });
    })();
  }

  root.addEventListener("click", (event) => {
    const openBtn = event.target.closest("[data-open]");
    if (openBtn && root.contains(openBtn)) {
      openCaseMenu(openBtn.dataset.open);
      return;
    }
    const sellBtn = event.target.closest("[data-sell]");
    if (sellBtn && root.contains(sellBtn)) {
      sellItem(sellBtn.dataset.sell, sellBtn);
      return;
    }
    const upBtn = event.target.closest("[data-to-upgrade]");
    if (upBtn && root.contains(upBtn)) {
      goUpgrade(Number(upBtn.dataset.toUpgrade));
    }
  });

  root.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const card = event.target?.closest?.(".case-card[data-open]");
    if (!card || !root.contains(card)) return;
    if (event.target.closest("button, a, input, textarea, select")) return;
    event.preventDefault();
    openCaseMenu(card.dataset.open);
  });

  const unsubscribe = onMe((me) => {
    if (balanceEl) balanceEl.textContent = fmt(me.balance_cents);
    activePicker?.refresh();
  });

  renderInventory();
  art.hydrate(root);

  return () => {
    disposed = true;
    unsubscribe();
    activePicker?.close();
    activeClose?.();
    art.destroy();
  };
}
