/* Главная страница: баннер, слоты, Dragon Games. */

import { fmt, store } from "../api.js?v=20261217h";
import { GAME_CARDS, gameCard, slotCard } from "../components.js?v=20261217h";
import { icon } from "../ui.js?v=20261217h";

const SLIDES = [
  {
    key: "santa",
    badge: "Сезонный хит",
    title: 'Book of <span class="accent">Santa</span> 2',
    text: "Праздничный scatter-pay 7×7. Собирай 10+ одинаковых символов в любом месте поля.",
    meta: "RTP 96.03% · макс. выплата символа ×974",
    cta: "Играть",
    href: "#/slot/santa",
    art: ["🎅", "🎁", "📖"],
  },
  {
    key: "sugar",
    badge: "Оригинальный слот",
    title: 'Sugar <span class="accent">Megarush</span>',
    text: "Карамельное поле 7×7: кластеры от 10 символов платят в любом месте. Более 60% спинов с выигрышем.",
    meta: "10 автоматов · scatter pays 10+",
    cta: "Крутить",
    href: "#/slot/sugar",
    art: ["🍬", "🍭", "🧸"],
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
  const slots = store.games?.slots || [];
  const topSlots = [...slots].reverse();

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

    <section class="section">
      <div class="section-head">
        <div>
          <h2>Слоты</h2>
          <span class="meta">${slots.length} автоматов · RTP 96.03% · scatter pays 10+</span>
        </div>
        <a class="btn btn-primary btn-sm" href="#/slots">Играть ${icon("arrow", 15)}</a>
      </div>
      <div class="hscroll">
        ${slots.map((s) => slotCard(s)).join("")}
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
          <h2>Топ автоматов</h2>
          <span class="meta">Все слоты с RTP 96.03%</span>
        </div>
        <a class="btn btn-ghost btn-sm" href="#/slots">Все слоты ${icon("arrow", 15)}</a>
      </div>
      <div class="hscroll">
        ${topSlots.map((s) => slotCard(s)).join("")}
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
