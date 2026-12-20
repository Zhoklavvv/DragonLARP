/* Главная страница: баннер, слоты, Dragon Games. */

import { fmt, store } from "../api.js?v=20261217r";
import { GAME_CARDS, gameCard } from "../components.js?v=20261217r";
import { icon } from "../ui.js?v=20261217r";

const SLIDES = [
  {
    key: "doghouse",
    badge: "Демо Pragmatic",
    title: 'The <span class="accent">Dog House</span>',
    text: "Настоящий слот Pragmatic Play с собаками. Открывается в демо-режиме провайдера.",
    meta: "Не влияет на игровой баланс",
    cta: "Открыть",
    href: "#/slots",
    art: ["🐶", "🦴", "🏠"],
  },
  {
    key: "olympus",
    badge: "Демо Pragmatic",
    title: 'Gates of <span class="accent">Olympus</span>',
    text: "Зевс, молнии и множители в официальном демо Pragmatic Play.",
    meta: "Не влияет на игровой баланс",
    cta: "Открыть",
    href: "#/slots",
    art: ["⚡", "🔱", "🌟"],
  },
  {
    key: "bonanza",
    badge: "Демо Pragmatic",
    title: 'Sweet <span class="accent">Bonanza</span>',
    text: "Фруктовая бомба от Pragmatic Play — в демо-режиме, на виртуальные кредиты.",
    meta: "Не влияет на игровой баланс",
    cta: "Открыть",
    href: "#/slots",
    art: ["🍇", "🍓", "🍬"],
  },
  {
    key: "clicker",
    badge: "Заработок без ставок",
    title: 'Кликер <span class="accent">Dragon</span>',
    text: "Тапай по дракону, прокачивай силу клика, энергию и автоклик. Виртуальные деньги для игры — бесплатно.",
    meta: "Стартовый баланс уже на счету",
    cta: "Зарабатывать",
    href: "#/clicker",
    art: ["🐉", "🪙", "👆"],
  },
];

export async function render(root) {
  root.innerHTML = `
    <section class="hero" id="hero" aria-label="Промо-баннеры">
      <div class="hero-track">
        ${SLIDES.map(
          (s, i) => `
          <div class="hero-slide hero-${s.key} ${i === 0 ? "active" : ""}" data-slide="${i}">
            <div class="hero-content">
              <span class="hero-badge">${s.badge}</span>
              <h1>${s.title}</h1>
              <p>${s.text}</p>
              <div class="hero-meta">${s.meta}</div>
              <a class="btn btn-primary hero-cta" href="${s.href}">${s.cta} ${icon("arrow", 18)}</a>
            </div>
            <div class="hero-art" aria-hidden="true">
              ${s.art.map((e) => `<span>${e}</span>`).join("")}
            </div>
          </div>`,
        ).join("")}
      </div>
      <button class="hero-arrow hero-prev" type="button" aria-label="Предыдущий баннер">${icon("back", 22)}</button>
      <button class="hero-arrow hero-next" type="button" aria-label="Следующий баннер">${icon("back", 22)}</button>
      <div class="hero-dots">
        ${SLIDES.map((_, i) => `<button type="button" class="${i === 0 ? "active" : ""}" data-dot="${i}" aria-label="Слайд ${i + 1}"></button>`).join("")}
      </div>
    </section>

    <section class="promo">
      <div class="promo-text">
        <span class="promo-badge">${icon("bolt", 14)} Бесплатный заработок</span>
        <h2>Нет денег на ставку?<br>Заработай в кликере</h2>
        <p>Каждый тап приносит <b>${fmt(store.me?.tap.value_cents || 1)}</b>. Покупай улучшения, подключи автоклик и возвращайся в игру с новым балансом.</p>
        <a class="btn btn-primary" href="#/clicker">Открыть кликер ${icon("arrow", 18)}</a>
      </div>
      <div class="promo-art" aria-hidden="true">
        <span class="promo-coin">🪙</span>
        <span class="promo-dragon">🐉</span>
        <span class="promo-hand">👆</span>
      </div>
    </section>

    <section class="section">
      <div class="section-head">
        <div>
          <h2>Dragon Games</h2>
          <span class="meta">Оригинальные игры Dragon LARP</span>
        </div>
      </div>
      <div class="game-grid">
        ${GAME_CARDS.map(gameCard).join("")}
      </div>
    </section>

    <section class="section">
      <div class="section-head">
        <div>
          <h2>Демо-слоты Pragmatic</h2>
          <span class="meta">14 автоматов · не влияют на игровой баланс</span>
        </div>
        <a class="btn btn-ghost btn-sm" href="#/slots">Все демо ${icon("arrow", 15)}</a>
      </div>
      <div class="pragmatic-notice">
        ${icon("bolt", 18)}
        <div><b>Демо без ставок.</b><p>Слоты открываются на сайте провайдера, используют его виртуальные кредиты и не влияют на игровой баланс.</p></div>
      </div>
    </section>
  `;

  /* --- карусель --- */
  const hero = root.querySelector("#hero");
  const slides = [...hero.querySelectorAll(".hero-slide")];
  const dots = [...hero.querySelectorAll("[data-dot]")];
  let index = 0;
  let timer = null;

  const show = (next) => {
    index = (next + slides.length) % slides.length;
    slides.forEach((s, i) => s.classList.toggle("active", i === index));
    dots.forEach((d, i) => d.classList.toggle("active", i === index));
  };
  const restart = () => {
    clearInterval(timer);
    timer = setInterval(() => show(index + 1), 6500);
  };

  hero.querySelector(".hero-prev")?.addEventListener("click", () => {
    show(index - 1);
    restart();
  });
  hero.querySelector(".hero-next")?.addEventListener("click", () => {
    show(index + 1);
    restart();
  });
  dots.forEach((d) =>
    d.addEventListener("click", () => {
      show(Number(d.dataset.dot));
      restart();
    }),
  );
  restart();

  return () => clearInterval(timer);
}
