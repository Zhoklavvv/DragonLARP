/* NFT-кейсы: каталог, открытие CS2-лентой в отдельном окне, инвентарь. */

import { api, fmt, haptic, onMe, store } from "../api.js?v=20261217c";
import { createGiftArtHydrator, giftArtHtml, giftPoster } from "../giftart.js?v=20261217c";
import { play } from "../sound.js?v=20261217c";
import storage from "../storage.js?v=20261217c";
import { escapeHtml, icon, openModal, sleep, toast } from "../ui.js?v=20261217c";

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
    <article class="case-card theme-${c.theme}">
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
              `<span class="case-drop" title="${escapeHtml(d.gift.name)} · ${Math.max(0.1, d.chance * 100).toFixed(1)}%">${d.gift.emoji} ${Math.max(0.1, d.chance * 100).toFixed(1)}%</span>`,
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
    root.querySelectorAll("[data-open]").forEach((b) => {
      b.disabled = disabled;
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

      const viewport = stage.querySelector("#caseReelViewport");
      const track = stage.querySelector("#caseReelTrack");
      const hint = stage.querySelector("#caseReelHint");
      const winnerCard = track.querySelector("[data-winner-card]");

      await nextFrame();
      await nextFrame();
      if (closed || disposed) return;

      const firstCard = track.firstElementChild;
      if (!firstCard) {
        fail("Не удалось построить ленту кейса");
        busy = false;
        setButtonsDisabled(false);
        return;
      }
      const styles = getComputedStyle(track);
      const gap = parseFloat(styles.columnGap || styles.gap) || 0;
      const cardWidth = firstCard.getBoundingClientRect().width;
      const step = cardWidth + gap;
      const viewportRect = viewport.getBoundingClientRect();
      const centerX = viewportRect.left + viewportRect.width / 2;
      const localCenter = viewport.clientWidth / 2;
      const targetX = localCenter - (REEL_WIN_INDEX * step + cardWidth / 2);

      track.style.transition = "none";
      track.style.transform = "translate3d(0px,0,0)";
      void track.offsetWidth;

      let stopped = false;
      let raf = 0;
      let lastIndex = -1;
      let lastTickAt = 0;
      let resolveCancel = null;
      const tick = () => {
        if (stopped) return;
        const left = track.getBoundingClientRect().left;
        const idx = Math.floor((centerX - left) / step);
        const now = performance.now();
        if (idx !== lastIndex && now - lastTickAt >= 70) {
          lastIndex = idx;
          lastTickAt = now;
          play("reel");
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);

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
        const fallback = setTimeout(finish, REEL_DURATION + 400);
        track.addEventListener("transitionend", onEnd);
        resolveCancel = finish;
      });
      cancelSpin = () => {
        stopped = true;
        cancelAnimationFrame(raf);
        resolveCancel?.();
      };

      track.style.willChange = "transform";
      track.style.transition = `transform ${REEL_DURATION}ms cubic-bezier(0.08, 0.7, 0.05, 1)`;
      requestAnimationFrame(() => {
        track.style.transform = `translate3d(${targetX.toFixed(2)}px,0,0)`;
      });

      await spinDone;
      stopped = true;
      cancelAnimationFrame(raf);
      if (closed || disposed) return;

      track.style.willChange = "auto";
      viewport.classList.add("is-done");
      winnerCard?.classList.add("is-win");
      hint.textContent = "Лента остановилась!";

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
      openCase(openBtn.dataset.open);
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

  const unsubscribe = onMe((me) => {
    if (balanceEl) balanceEl.textContent = fmt(me.balance_cents);
  });

  renderInventory();
  art.hydrate(root);

  return () => {
    disposed = true;
    unsubscribe();
    activeClose?.();
    art.destroy();
  };
}
