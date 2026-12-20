/* Профиль: валюта, статистика и история операций. */

import { api, fmt, fmtSigned, offlineProfile, offlineReset, store } from "../api.js?v=20261217p";
import { createGiftArtHydrator, giftArtHtml } from "../giftart.js?v=20261217p";
import { play } from "../sound.js?v=20261217p";
import storage from "../storage.js?v=20261217p";
import { avatarHtml, escapeHtml, icon, timeAgo, toast } from "../ui.js?v=20261217p";

const KIND_META = {
  bonus: { label: "Стартовый бонус", icon: "gift", tone: "plus" },
  auto: { label: "Автодоход", icon: "coin", tone: "plus" },
  upgrade: { label: "Улучшение", icon: "bolt", tone: "minus" },
  slots_bet: { label: "Ставка в слоте", icon: "spin", tone: "minus" },
  slots_win: { label: "Выигрыш в слоте", icon: "trophy", tone: "plus" },
  plinko_bet: { label: "Ставка в Plinko", icon: "plinko", tone: "minus" },
  plinko_win: { label: "Выигрыш в Plinko", icon: "trophy", tone: "plus" },
  mines_bet: { label: "Ставка в Miner", icon: "bomb", tone: "minus" },
  mines_win: { label: "Выигрыш в Miner", icon: "trophy", tone: "plus" },
  mines_cashout: { label: "Забрано в Miner", icon: "trophy", tone: "plus" },
  crash_bet: { label: "Ставка в Crash", icon: "rocket", tone: "minus" },
  crash_win: { label: "Выигрыш в Crash", icon: "trophy", tone: "plus" },
  stairs_bet: { label: "Ставка в Stairs", icon: "stairs", tone: "minus" },
  stairs_win: { label: "Выигрыш в Stairs", icon: "trophy", tone: "plus" },
  stairs_cashout: { label: "Забрано в Stairs", icon: "trophy", tone: "plus" },
  roulette_bet: { label: "Ставка в рулетке", icon: "wheel", tone: "minus" },
  roulette_win: { label: "Выигрыш в рулетке", icon: "trophy", tone: "plus" },
  coinflip_bet: { label: "Ставка в монетке", icon: "flip", tone: "minus" },
  coinflip_win: { label: "Выигрыш в монетке", icon: "trophy", tone: "plus" },
  case_open: { label: "Открытие NFT-кейса", icon: "case", tone: "minus" },
  nft_sell: { label: "Продажа подарка", icon: "coin", tone: "plus" },
  upgrade_play: { label: "NFT-Апгрейд", icon: "upgrade", tone: "minus" },
};

function historyDetail(item) {
  const meta = item.meta || {};
  if (item.kind.startsWith("slots")) {
    const slot = (store.games?.slots || []).find((s) => s.id === meta.slot);
    if (slot && meta.multiplier != null) return `${slot.name} · ×${Number(meta.multiplier).toFixed(2)}`;
    return slot?.name || "";
  }
  if (item.kind.startsWith("plinko")) {
    const risk = { low: "низкий", medium: "средний", high: "высокий" }[meta.risk] || "";
    return [meta.rows ? `${meta.rows} рядов` : "", risk ? `риск ${risk}` : "", meta.multiplier != null ? `×${meta.multiplier}` : ""]
      .filter(Boolean)
      .join(" · ");
  }
  if (item.kind.startsWith("mines")) {
    return [
      meta.mines ? `${meta.mines} мин` : "",
      meta.safe != null ? `открыто ${meta.safe}` : "",
    ]
      .filter(Boolean)
      .join(" · ");
  }
  if (item.kind.startsWith("crash")) {
    return meta.multiplier != null ? `×${Number(meta.multiplier).toFixed(2)}${meta.auto ? " · автовывод" : ""}` : "";
  }
  if (item.kind.startsWith("stairs")) {
    const steps = Number(meta.step) || 0;
    const mod10 = steps % 10;
    const mod100 = steps % 100;
    const stepsWord =
      mod10 === 1 && mod100 !== 11
        ? "шаг"
        : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)
          ? "шага"
          : "шагов";
    return [
      steps ? `${steps} ${stepsWord}` : meta.lane ? `дорожка ${meta.lane}` : "",
      meta.multiplier != null ? `×${Number(meta.multiplier).toFixed(2)}` : "",
    ]
      .filter(Boolean)
      .join(" · ");
  }
  if (item.kind.startsWith("roulette")) {
    const bet = meta.bet_type === "number" ? `число ${meta.number}` : meta.bet_type === "red" ? "красное" : "чёрное";
    return [
      bet || "",
      meta.sector != null ? `сектор ${meta.sector}` : "",
      meta.multiplier != null ? `×${Number(meta.multiplier).toFixed(2)}` : "",
    ]
      .filter(Boolean)
      .join(" · ");
  }
  if (item.kind.startsWith("coinflip")) {
    const names = { heads: "орёл", tails: "решка" };
    return [names[meta.side] ? `ставка: ${names[meta.side]}` : "", meta.result ? `выпало: ${names[meta.result]}` : ""]
      .filter(Boolean)
      .join(" · ");
  }
  if (item.kind === "upgrade") {
    const names = { tap: "Сила клика", energy: "Ёмкость энергии", auto: "Автоклик" };
    return meta.upgrade ? `${names[meta.upgrade] || meta.upgrade} · ур. ${meta.level}` : "";
  }
  if (item.kind === "case_open") {
    return [meta.case_name, meta.gift_name ? `${meta.emoji || "🎁"} ${meta.gift_name}` : "", meta.value_cents != null ? fmt(meta.value_cents) : ""]
      .filter(Boolean)
      .join(" · ");
  }
  if (item.kind === "nft_sell") {
    return [meta.gift_name ? `${meta.emoji || "🎁"} ${meta.gift_name}` : "", "подарок продан"].filter(Boolean).join(" · ");
  }
  if (item.kind === "upgrade_play") {
    const used = (meta.items || []).map((x) => x.emoji || x.name).join(" ") || (meta.cash_cents ? fmt(meta.cash_cents) : "");
    return [
      meta.won ? "успех" : "неудача",
      used ? `${used} → ${meta.target_emoji || "🎁"} ${meta.target_name || ""}`.trim() : "",
      meta.chance != null ? `шанс ${(Number(meta.chance) * 100).toFixed(2)}%` : "",
    ]
      .filter(Boolean)
      .join(" · ");
  }
  return meta.label || "";
}

function inventoryCard(item) {
  const g = item.gift;
  return `
    <article class="nft-item rarity-${g.rarity}">
      <div class="nft-item-art">${giftArtHtml(g, { label: g.name })}</div>
      <div class="nft-item-name">${escapeHtml(g.name)}</div>
      <div class="nft-item-sub">${escapeHtml(g.rarity_ru)} · ${escapeHtml(g.collection)}</div>
      <div class="nft-item-value">${fmt(g.value_cents)}</div>
      <div class="nft-item-actions">
        <button class="btn btn-ghost" type="button" data-prof-sell="${item.id}">Продать</button>
        <button class="btn btn-ghost" type="button" data-prof-upg="${item.id}">Апгрейд</button>
      </div>
    </article>`;
}

export async function render(root) {
  let me = store.me;
  let items = [];
  let historyError = "";
  let inv = { items: [], count: 0, total_value_cents: 0 };
  const [historyRes, invRes] = await Promise.allSettled([
    api.get("/history?limit=40"),
    api.get("/inventory"),
  ]);
  if (historyRes.status === "fulfilled") {
    items = historyRes.value.items || [];
  } else {
    historyError = historyRes.reason?.message || "Не удалось загрузить историю";
  }
  if (invRes.status === "fulfilled") {
    inv = invRes.value || inv;
  }
  let invItems = inv.items || [];

  const cur = me.currency || "USD";
  const rate = store.config?.rate ?? 90;
  const stats = me.stats || {};
  const offline = store.mode === "offline";
  let off = null;
  if (offline) {
    try {
      off = offlineProfile();
    } catch {
      off = null;
    }
  }

  root.innerHTML = `
    <div class="profile-shell">
      <div class="page-head">
        <div>
          <h1>Профиль</h1>
          <p>Виртуальный счёт, валюта отображения и история операций</p>
        </div>
      </div>

      <section class="profile-hero">
        <div class="profile-id">
          ${avatarHtml(me.first_name, "avatar-profile")}
          <div>
            <h2>${escapeHtml(me.first_name || "Игрок")}</h2>
            <p>${me.username ? `@${escapeHtml(me.username)}` : offline ? "Локальный профиль" : "Telegram-аккаунт"} · ID ${escapeHtml(me.id)}</p>
            <span class="profile-badge">${icon("check", 13)} Демо-аккаунт · реальные деньги не используются</span>
          </div>
        </div>
        <div class="profile-balance">
          <span>Баланс</span>
          <b id="profileBalance">${fmt(me.balance_cents)}</b>
          <small>Курс: 1 $ = ${rate} ₽</small>
        </div>
        <div class="profile-art" aria-hidden="true">🐉</div>
      </section>

      <div class="profile-columns">
        <div class="profile-main">
          <section class="card profile-card">
            <div class="card-head">
              <div>
                <h3>Статистика</h3>
                <p>Твои успехи в демо-казино</p>
              </div>
            </div>
            <div class="stats-grid">
              <div class="stat-tile">
                <span class="stat-icon">${icon("coin", 20)}</span>
                <span>Всего заработано</span>
                <b>${fmt(stats.total_earned_cents || 0)}</b>
              </div>
              <div class="stat-tile">
                <span class="stat-icon">${icon("wallet", 20)}</span>
                <span>Всего поставлено</span>
                <b>${fmt(stats.total_wagered_cents || 0)}</b>
              </div>
              <div class="stat-tile">
                <span class="stat-icon">${icon("spark", 20)}</span>
                <span>Тапов в кликере</span>
                <b>${new Intl.NumberFormat("ru-RU").format(stats.clicks || 0)}</b>
              </div>
              <div class="stat-tile">
                <span class="stat-icon">${icon("bolt", 20)}</span>
                <span>Автодоход</span>
                <b>${me.auto.rate_cents_per_hour ? `${fmt(me.auto.rate_cents_per_hour)} / час` : "не подключён"}</b>
              </div>
            </div>
          </section>

          <section class="card profile-card nft-inv-card">
            <div class="card-head">
              <div>
                <h3>Мой инвентарь NFT</h3>
                <p id="profInvSub">${invItems.length} ${plural(invItems.length, "предмет", "предмета", "предметов")} · оцениваются в ${fmt(invItems.reduce((s, it) => s + it.gift.value_cents, 0))}</p>
              </div>
              <div class="nft-inventory-head-right">
                <a class="btn btn-ghost btn-sm" href="#/cases">${icon("case", 15)} Кейсы</a>
                <a class="btn btn-primary btn-sm" href="#/upgrade">${icon("upgrade", 15)} В апгрейд</a>
              </div>
            </div>
            <div class="nft-items" id="profInvList"></div>
          </section>

          <section class="card profile-card history-card">
            <div class="card-head">
              <div>
                <h3>История операций</h3>
                <p>Последние ${items.length ? items.length : 40} записей</p>
              </div>
              <button class="btn btn-ghost btn-sm" type="button" id="historyRefresh">${icon("spin", 15)} Обновить</button>
            </div>
            <div class="history-list" id="profileHistory">
              ${renderHistory(items, historyError)}
            </div>
          </section>
        </div>

        <aside class="profile-side">
          <section class="card profile-card">
            <div class="card-head">
              <div>
                <h3>Валюта отображения</h3>
                <p>Баланс хранится в долларах и пересчитывается по фиксированному курсу</p>
              </div>
            </div>
            <div class="currency-switch">
              <button class="currency-option ${cur === "USD" ? "active" : ""}" type="button" data-cur="USD">
                <span class="cur-flag">🇺🇸</span>
                <span class="cur-text"><b>Доллар</b><small>USD · $</small></span>
                <span class="cur-preview">${fmtSignedPreview(me.balance_cents, "USD")}</span>
              </button>
              <button class="currency-option ${cur === "RUB" ? "active" : ""}" type="button" data-cur="RUB">
                <span class="cur-flag">🇷🇺</span>
                <span class="cur-text"><b>Рубль</b><small>RUB · ₽</small></span>
                <span class="cur-preview">${fmtSignedPreview(me.balance_cents, "RUB")}</span>
              </button>
            </div>
            <p class="panel-note">Смена валюты не меняет баланс — только то, как он показывается. Ставки внутри игр всё равно считаются в центах доллара.</p>
          </section>

          <section class="card profile-card promo-small">
            <span class="promo-small-icon">🐉</span>
            <h3>Нужны виртуальные деньги?</h3>
            <p>Загляни в кликер: тапы, улучшения и автодоход пополнят баланс без реальных платежей.</p>
            <a class="btn btn-primary btn-block" href="#/clicker">${icon("coin", 17)} Заработать в кликере</a>
          </section>

          ${offline
            ? `<section class="card profile-card offline-card">
            <div class="card-head">
              <div>
                <h3>Автономный режим</h3>
                <p>Игра целиком в этом устройстве</p>
              </div>
            </div>
            <div class="offline-stats">
              <div><span>Предметов</span><b>${off ? off.items : 0}</b></div>
              <div><span>Их стоимость</span><b>${fmt(off ? off.value_cents : 0)}</b></div>
            </div>
            <p class="panel-note">Баланс, инвентарь и история лежат в памяти устройства и не синхронизируются с другими устройствами. Интернет для игры не нужен.</p>
            <button class="btn btn-ghost btn-block" type="button" id="offlineReset">Сбросить прогресс</button>
          </section>`
            : ""}

          <section class="card profile-card">
            <div class="card-head">
              <div>
                <h3>Правила</h3>
                <p>Коротко о том, как всё устроено</p>
              </div>
            </div>
            <ul class="mini-rules">
              <li><b>Только виртуальная валюта.</b> Пополнений, выводов и реальных ставок нет.</li>
              <li><b>RTP.</b> Слоты 96.03%, Plinko ≈ 97%, Miner 97%, Crash ≈ 97%, Stairs ≈ 97%, рулетка ≈ 97%, монетка 97%, кейсы ≈ 97%, апгрейд 97%.</li>
              <li><b>Честность раундов.</b> Результаты генерирует сервер, клиент только показывает их.</li>
              <li><b>18+.</b> Это развлекательная демо-игра, а не способ заработка.</li>
            </ul>
          </section>
        </aside>
      </div>
    </div>`;

  root.querySelectorAll("[data-cur]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const next = btn.dataset.cur;
      if (next === me.currency) return;
      root.querySelectorAll("[data-cur]").forEach((b) => {
        b.disabled = true;
      });
      try {
        await api.post("/currency", { currency: next });
        toast(next === "RUB" ? "Валюта: российский рубль" : "Валюта: доллар США", "success", 1800);
        window.dispatchEvent(new Event("dm:rerender"));
      } catch (err) {
        toast(err.message, "error");
        root.querySelectorAll("[data-cur]").forEach((b) => {
          b.disabled = false;
        });
      }
    });
  });

  root.querySelector("#historyRefresh")?.addEventListener("click", () => {
    window.dispatchEvent(new Event("dm:rerender"));
  });

  const resetBtn = root.querySelector("#offlineReset");
  if (resetBtn) {
    let armed = false;
    let timer = 0;
    resetBtn.addEventListener("click", () => {
      if (!armed) {
        armed = true;
        resetBtn.textContent = "Нажми ещё раз — прогресс обнулится";
        timer = setTimeout(() => {
          armed = false;
          resetBtn.textContent = "Сбросить прогресс";
        }, 5000);
        return;
      }
      clearTimeout(timer);
      try {
        offlineReset();
        play("coin");
        toast("Прогресс сброшен: снова $5.00 на балансе", "success", 2200);
        window.dispatchEvent(new Event("dm:rerender"));
      } catch (err) {
        toast(err.message || "Не удалось сбросить прогресс", "error");
      }
    });
  }

  const invList = root.querySelector("#profInvList");
  const invSub = root.querySelector("#profInvSub");
  const invArt = createGiftArtHydrator();
  function paintInv() {
    if (!invList || !invSub) return;
    const total = invItems.reduce((s, it) => s + it.gift.value_cents, 0);
    invSub.textContent = `${invItems.length} ${plural(invItems.length, "предмет", "предмета", "предметов")} · оцениваются в ${fmt(total)}`;
    invArt.release(invList);
    invList.innerHTML = invItems.length
      ? invItems.map(inventoryCard).join("")
      : `<div class="nft-empty">${icon("gift", 20)}<span>Инвентарь пуст. <a href="#/cases" style="color:var(--accent);font-weight:800">Открой NFT-кейс</a>, чтобы получить первый подарок.</span></div>`;
    invArt.hydrate(invList);
  }
  paintInv();

  invList?.addEventListener("click", async (event) => {
    const sellBtn = event.target.closest("[data-prof-sell]");
    if (sellBtn) {
      const id = Number(sellBtn.dataset.profSell);
      sellBtn.disabled = true;
      try {
        const res = await api.post("/inventory/sell", { item_id: id });
        invItems = invItems.filter((it) => it.id !== id);
        paintInv();
        play("coin");
        toast(`Подарок продан: +${fmt(res.value_cents)}`, "success", 2000);
      } catch (err) {
        sellBtn.disabled = false;
        play("error");
        toast(err.message, "error");
      }
      return;
    }
    const upBtn = event.target.closest("[data-prof-upg]");
    if (upBtn) {
      try {
        storage.setItem("dm_upgrade_item", String(upBtn.dataset.profUpg));
      } catch {
        /* хранилище недоступно */
      }
      location.hash = "#/upgrade";
    }
  });

  root.querySelector("#profileHistory")?.addEventListener("click", (event) => {
    const row = event.target.closest(".history-row");
    if (row) row.classList.toggle("expanded");
  });

  return () => {
    invArt.destroy();
  };
}

function plural(n, one, few, many) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

function fmtSignedPreview(cents, currency) {
  const usd = (Number(cents) || 0) / 100;
  const rate = store.config?.rate ?? 90;
  const value = currency === "RUB" ? usd * rate : usd;
  const symbol = currency === "RUB" ? "₽" : "$";
  if (currency === "RUB") {
    return `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(value)} ${symbol}`;
  }
  return `${symbol}${new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)}`;
}

function renderHistory(items, error) {
  if (error) {
    return `<div class="history-empty-state">${icon("help", 22)}<span>${escapeHtml(error)}</span></div>`;
  }
  if (!items.length) {
    return `<div class="history-empty-state">${icon("history", 22)}<span>Пока нет операций. Сделай первый тап в кликере или сыграй в слот.</span></div>`;
  }
  return items
    .map((item) => {
      const meta = KIND_META[item.kind] || { label: item.kind, icon: "spark", tone: item.amount_cents >= 0 ? "plus" : "minus" };
      const detail = historyDetail(item);
      const positive = item.amount_cents >= 0;
      return `
        <div class="history-row">
          <span class="history-ic ${positive ? "plus" : "minus"}">${icon(meta.icon, 18)}</span>
          <div class="history-text">
            <b>${escapeHtml(meta.label)}</b>
            ${detail ? `<small>${escapeHtml(detail)}</small>` : ""}
          </div>
          <div class="history-amount ${positive ? "plus" : "minus"}">
            <b>${fmtSigned(item.amount_cents)}</b>
            <small>${timeAgo(item.created_at)}</small>
          </div>
        </div>`;
    })
    .join("");
}
