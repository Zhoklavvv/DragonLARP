/* Каталог слотов. */

import { store } from "../api.js?v=20261217g";
import { slotCard } from "../components.js?v=20261217g";
import { escapeHtml, icon } from "../ui.js?v=20261217g";

export async function render(root) {
  const slots = store.games?.slots || [];

  root.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Слоты</h1>
        <p>${slots.length} автоматов · scatter pays 10+ · RTP 96.03% · виртуальная валюта</p>
      </div>
    </div>

    <div class="catalog-tools">
      <label class="search-box">
        ${icon("spark", 18)}
        <input type="search" placeholder="Найти автомат" id="slotSearch" autocomplete="off">
      </label>
      <span class="catalog-note">${icon("bolt", 16)} Выигрыш — 10+ одинаковых символов в любом месте поля 7×7</span>
    </div>

    <div class="slots-grid" id="slotsGrid">
      ${slots.map((s) => `<div class="slot-grid-item" data-name="${escapeHtml((s.name + " " + s.provider).toLowerCase())}">${slotCard(s)}</div>`).join("")}
    </div>
    <div class="empty-state hidden" id="slotsEmpty">
      <div class="empty-icon">${icon("grid", 28)}</div>
      <h3>Ничего не найдено</h3>
      <p>Попробуй другое название.</p>
    </div>

    <div class="catalog-footer">
      <div class="catalog-fact">
        <span class="catalog-fact-icon">🎯</span>
        <div><b>Как считаются выигрыши</b><p>Символ платит, если его 10 и больше на всём поле. Несколько символов могут выиграть одновременно — выплаты складываются.</p></div>
      </div>
      <div class="catalog-fact">
        <span class="catalog-fact-icon">📈</span>
        <div><b>RTP 96.03%</b><p>Средний возврат игроку на длинной дистанции. Проверен симуляцией 300 000 спинов в <code>tools/tune_slots.py</code>.</p></div>
      </div>
    </div>
  `;

  const search = root.querySelector("#slotSearch");
  const items = [...root.querySelectorAll(".slot-grid-item")];
  const empty = root.querySelector("#slotsEmpty");

  search?.addEventListener("input", () => {
    const q = search.value.trim().toLowerCase();
    let visible = 0;
    items.forEach((item) => {
      const match = !q || item.dataset.name.includes(q);
      item.classList.toggle("hidden", !match);
      if (match) visible += 1;
    });
    empty?.classList.toggle("hidden", visible > 0);
  });
}
