/* Официальные демо-слоты Pragmatic Play.
   Играют на стороне провайдера с его виртуальными кредитами:
   баланс Dragon LARP здесь не списывается и не пополняется. */

import { escapeHtml, icon, openModal } from "../ui.js?v=20261217j";

const GAME_URL = (symbol) =>
  `https://demogamesfree.pragmaticplay.net/gs2c/openGame.do?gameSymbol=${symbol}&websiteUrl=https%3A%2F%2Fdemogamesfree.pragmaticplay.net&jurisdiction=99&lobby_url=https%3A%2F%2Fwww.pragmaticplay.com%2Fru%2F&lang=ru&cur=RUB`;

const DEMOS = [
  {
    id: "doghouse",
    name: "The Dog House",
    subtitle: "Собаки · Pragmatic Play",
    emoji: "🐶",
    theme: "dogs",
    cover: "https://www.pragmaticplay.com/wp-content/uploads/2019/02/The-Dog-HouseT_339x180px-1-1.png",
    url: GAME_URL("vs20doghouse"),
  },
  {
    id: "doghouse-megaways",
    name: "The Dog House Megaways",
    subtitle: "Собаки · Megaways",
    emoji: "🐕",
    theme: "dogs",
    cover: "https://www.pragmaticplay.com/wp-content/uploads/2020/07/DOHO_MegawaysT_EN_339x180.png",
    url: GAME_URL("vswaysdogs"),
  },
  {
    id: "doghouse-multihold",
    name: "The Dog House Multihold",
    subtitle: "Собаки · Multihold",
    emoji: "🦮",
    theme: "dogs",
    cover: "/assets/slots/doghouse-multihold.png",
    url: GAME_URL("vs20doghousemh"),
  },
  {
    id: "olympus",
    name: "Gates of Olympus",
    subtitle: "Зевс · Pragmatic Play",
    emoji: "⚡",
    theme: "storm",
    cover: "/assets/slots/olympus.png",
    url: GAME_URL("vs20olympgate"),
  },
  {
    id: "bonanza",
    name: "Sweet Bonanza",
    subtitle: "Фрукты · Pragmatic Play",
    emoji: "🍇",
    theme: "fruit",
    cover: "https://www.pragmaticplay.com/wp-content/uploads/2019/03/Sweet-BonanzaT_Thumb_339x180-3.png",
    url: GAME_URL("vs20fruitsw"),
  },
  {
    id: "bonanza-xmas",
    name: "Sweet Bonanza Xmas 2500",
    subtitle: "Рождество · Pragmatic Play",
    emoji: "🎄",
    theme: "santa",
    cover: "/assets/slots/bonanza-xmas.png",
    url: GAME_URL("vs20swbxms2500"),
  },
];

export async function render(root) {
  root.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Слоты Pragmatic</h1>
        <p>6 официальных демо-автоматов · играют на виртуальные кредиты провайдера</p>
      </div>
    </div>

    <div class="pragmatic-notice" role="note">
      ${icon("bolt", 18)}
      <div>
        <b>Демо-режим — не влияет на игровой баланс.</b>
        <p>Ставки и выигрыши остаются внутри демо Pragmatic Play. Баланс Dragon LARP не списывается и не пополняется. Наши слоты с балансом убраны.</p>
      </div>
    </div>

    <div class="slots-grid" id="pragmaticGrid">
      ${DEMOS.map(
        (d) => `
        <article class="slot-grid-item demo-slot-card theme-${d.theme}" data-demo="${d.id}" role="button" tabindex="0">
          <div class="demo-slot-art">
            <span class="demo-slot-emoji">${d.emoji}</span>
            <img class="demo-slot-cover" src="${escapeHtml(d.cover)}" alt="" loading="lazy" onerror="this.remove()">
          </div>
          <h3>${escapeHtml(d.name)}</h3>
          <p>${escapeHtml(d.subtitle)}</p>
          <span class="demo-slot-open">${icon("spark", 15)} Открыть демо</span>
        </article>`,
      ).join("")}
    </div>

    <div class="catalog-footer">
      <div class="catalog-fact">
        <span class="catalog-fact-icon">🎮</span>
        <div><b>Как это работает</b><p>Игра открывается в окне на сайте Pragmatic Play и использует их демо-кредиты. Это не ставка из твоего баланса.</p></div>
      </div>
    </div>`;

  root.addEventListener("click", (event) => {
    const card = event.target.closest("[data-demo]");
    if (!card || !root.contains(card)) return;
    const demo = DEMOS.find((d) => d.id === card.dataset.demo);
    if (demo) openDemo(demo);
  });

  root.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const card = event.target.closest?.("[data-demo]");
    if (!card || !root.contains(card)) return;
    event.preventDefault();
    const demo = DEMOS.find((d) => d.id === card.dataset.demo);
    if (demo) openDemo(demo);
  });
}

function openDemo(demo) {
  const modal = openModal(
    `<div class="demo-slot-modal">
      <div class="demo-slot-head">
        <div>
          <span class="demo-slot-kicker">Pragmatic Play · демо</span>
          <h2>${escapeHtml(demo.name)}</h2>
        </div>
        <button class="btn btn-ghost btn-sm" type="button" data-demo-close>Закрыть</button>
      </div>
      <p class="demo-slot-note">Не влияет на игровой баланс. Ставки и выигрыши — виртуальные кредиты провайдера.</p>
      <div class="demo-slot-frame-wrap">
        <iframe class="demo-slot-frame" src="${escapeHtml(demo.url)}" title="${escapeHtml(demo.name)}" allow="fullscreen; autoplay" allowfullscreen loading="lazy"></iframe>
      </div>
    </div>`,
    { className: "modal-demo-slot" },
  );
  modal.overlay.classList.add("demo-fullscreen-overlay");
  modal.overlay.querySelector("[data-demo-close]")?.addEventListener("click", modal.close);
}
