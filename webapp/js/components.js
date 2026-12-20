/* Переиспользуемые карточки и контрол ставки. */

import {
  clampBet,
  currency,
  inputValue,
  maxBet,
  minBet,
  parseAmount,
  toCents,
} from "./api.js?v=20261217r";
import { escapeHtml, icon } from "./ui.js?v=20261217r";

export function slotCard(slot, { large = false } = {}) {
  const syms = slot.symbols;
  const art = [syms[8], syms[6], syms[7]];
  return `
    <a class="slot-card theme-${slot.theme} ${large ? "slot-card-lg" : ""}" href="#/slot/${slot.id}">
      <span class="rtp-badge">RTP ${slot.rtp.toFixed(2)}%</span>
      <div class="slot-art" aria-hidden="true">
        <span>${art[0]}</span><span>${art[1]}</span><span>${art[2]}</span>
      </div>
      <div class="slot-info">
        <h3>${escapeHtml(slot.name)}</h3>
        <p>${escapeHtml(slot.provider)}</p>
      </div>
    </a>`;
}

export const GAME_CARDS = [
  {
    id: "shells",
    name: "Напёрстки",
    desc: "3 / 5 / 8 чаш · угадай шарик · до ×7.76",
    href: "#/shells",
    theme: "shells",
    badge: "Новое",
    art: ["🥤", "⚪"],
  },
  {
    id: "cases",
    name: "NFT-кейсы",
    desc: "Подарки в инвентарь · RTP ≈ 97%",
    href: "#/cases",
    theme: "cases",
    badge: "Новое",
    art: ["🎁", "🐲"],
  },
  {
    id: "upgrade",
    name: "NFT-Апгрейд",
    desc: "Прокачай подарок до дорогого",
    href: "#/upgrade",
    theme: "upgrade",
    badge: "Новое",
    art: ["⬆️", "🎁"],
  },
  {
    id: "stairs",
    name: "Stairs",
    desc: "7 дорожек · 12 шагов · до ×6.17",
    href: "#/stairs",
    theme: "stairs",
    badge: "Новое",
    art: ["🪜", "🧗"],
  },
  {
    id: "roulette",
    name: "Рулетка",
    desc: "15 секторов · цвет или число",
    href: "#/roulette",
    theme: "roulette",
    badge: "Новое",
    art: ["🔴", "⚫"],
  },
  {
    id: "coinflip",
    name: "Монетка",
    desc: "Орёл или решка · ×1.94",
    href: "#/coinflip",
    theme: "coinflip",
    badge: "Новое",
    art: ["🪙", "🐉"],
  },
  {
    id: "plinko",
    name: "Plinko",
    desc: "8–16 рядов · RTP ≈ 97%",
    href: "#/plinko",
    theme: "plinko",
    badge: "Original",
    art: ["🟡", "🔴", "🟠"],
  },
  {
    id: "crash",
    name: "Crash Game",
    desc: "Общий раунд · до ×1000",
    href: "#/crash",
    theme: "crash",
    badge: "Original",
    art: ["🚀"],
  },
  {
    id: "mines",
    name: "Miner",
    desc: "5×5 · до 24 мин",
    href: "#/mines",
    theme: "mines",
    badge: "Original",
    art: ["💎", "💣"],
  },
  {
    id: "clicker",
    name: "Кликер Dragon",
    desc: "Заработок без ставок",
    href: "#/clicker",
    theme: "clicker",
    badge: "Заработок",
    art: ["🐉", "👆"],
  },
  {
    id: "slots",
    name: "Слоты Pragmatic",
    desc: "14 демо · не влияют на баланс",
    href: "#/slots",
    theme: "slots",
    badge: "Демо",
    art: ["🐶", "⚡"],
  },
  {
    id: "santa",
    name: "Book of Santa 2",
    desc: "Праздничный слот · до ×974 за символ",
    href: "#/slot/santa",
    theme: "santa",
    badge: "Сезон",
    art: ["🎅", "🎁"],
  },
];

export function gameCard(game) {
  const art = game.art
    .map((e, i) => `<span class="game-emoji game-emoji-${i + 1}">${e}</span>`)
    .join("");
  return `
    <a class="game-card theme-${game.theme}" href="${game.href}">
      <span class="badge-original">${escapeHtml(game.badge)}</span>
      <div class="game-art" aria-hidden="true">${art}</div>
      <div class="game-info">
        <h3>${escapeHtml(game.name)}</h3>
        <p>${escapeHtml(game.desc)}</p>
        <span class="btn btn-primary btn-sm">Играть ${icon("arrow", 15)}</span>
      </div>
    </a>`;
}

export class BetControl {
  constructor(root, { initial = null, onChange = () => {}, allowAll = true } = {}) {
    this.root = root;
    this.onChange = onChange;
    this.allowAll = allowAll;
    this.cents = clampBet(initial ?? 100);
    this.render();
  }

  render() {
    const cur = currency();
    const sym = cur === "RUB" ? "₽" : "$";
    const chips = [1, 10, 100];
    this.root.innerHTML = `
      <div class="bet-box">
        <span class="bet-sym">${sym}</span>
        <input class="bet-input" type="text" inputmode="decimal" autocomplete="off"
               value="${inputValue(this.cents)}" aria-label="Ставка">
        <button type="button" class="bet-mini" data-act="half">½</button>
        <button type="button" class="bet-mini" data-act="double">×2</button>
      </div>
      <div class="bet-chips">
        <button type="button" class="chip-btn chip-clear" data-act="clear" title="Очистить">${icon("close", 14)}</button>
        ${chips.map((u) => `<button type="button" class="chip-btn" data-add="${u}">+${u} ${sym}</button>`).join("")}
        ${this.allowAll ? `<button type="button" class="chip-btn" data-act="all">ALL</button>` : ""}
      </div>`;
    this.input = this.root.querySelector(".bet-input");
    this.input.addEventListener("focus", () => this.input.select());
    this.input.addEventListener("blur", () => this.commitInput());
    this.input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        this.commitInput();
        this.input.blur();
      }
    });
    this.root.querySelectorAll("[data-act]").forEach((btn) =>
      btn.addEventListener("click", () => this.action(btn.dataset.act)),
    );
    this.root.querySelectorAll("[data-add]").forEach((btn) =>
      btn.addEventListener("click", () => {
        this.setValue(this.cents + toCents(Number(btn.dataset.add)));
      }),
    );
  }

  commitInput() {
    const cents = parseAmount(this.input.value);
    this.setValue(cents <= 0 ? minBet() : clampBet(cents));
  }

  setValue(cents, silent = false) {
    this.cents = clampBet(cents);
    this.input.value = inputValue(this.cents);
    if (!silent) this.onChange(this.cents);
  }

  action(act) {
    if (act === "half") this.setValue(Math.floor(this.cents / 2));
    else if (act === "double") this.setValue(this.cents * 2);
    else if (act === "all") this.setValue(maxBet());
    else if (act === "clear") {
      this.input.value = "";
      this.input.focus();
    }
  }

  setDisabled(disabled) {
    this.root.querySelectorAll("button, input").forEach((el) => {
      el.disabled = disabled;
    });
  }
}
