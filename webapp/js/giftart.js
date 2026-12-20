/* Подарки Telegram: постеры для карточек и живые Lottie-анимации.
   Анимации — официальные TGS-файлы со страниц t.me/nft, распакованные в JSON.
   Живой рендер включается только для видимых элементов (IntersectionObserver),
   чтобы сетка из десятков подарков не жгла CPU на телефоне. */

import { escapeHtml } from "./ui.js?v=20261217r";

const dataCache = new Map();
const posterCache = new Map();
let posterQueue = Promise.resolve();

function lottie() {
  return window.lottie || null;
}

/** Разметка контейнера подарка. live=1 — Lottie сразу после появления в кадре. */
export function giftArtHtml(gift, { live = false, className = "", label = "" } = {}) {
  const id = escapeHtml(gift?.id || "");
  const src = escapeHtml(gift?.animation || "");
  const emoji = escapeHtml(gift?.emoji || "🎁");
  const aria = label ? ` role="img" aria-label="${escapeHtml(label)}"` : ' aria-hidden="true"';
  return `<span class="gift-art${className ? ` ${className}` : ""}" data-gift-art="${id}" data-gift-src="${src}" data-gift-emoji="${emoji}"${live ? ' data-gift-live="1"' : ""}${aria}><span class="gift-art-fallback">${emoji}</span></span>`;
}

function loadData(src) {
  if (!src) return Promise.resolve(null);
  if (dataCache.has(src)) return dataCache.get(src);
  const promise = fetch(src)
    .then((res) => (res.ok ? res.json() : null))
    .catch(() => null);
  dataCache.set(src, promise);
  return promise;
}

function cloneData(data) {
  return JSON.parse(JSON.stringify(data));
}

function renderPoster(data) {
  const L = lottie();
  if (!L || !data) return Promise.resolve("");
  const size = 168;
  const host = document.createElement("div");
  host.style.cssText = `position:fixed;left:-9999px;top:-9999px;width:${size}px;height:${size}px;opacity:0;pointer-events:none;`;
  document.body.appendChild(host);
  let anim = null;
  let timer = 0;
  return new Promise((resolve) => {
    const finish = (value) => {
      clearTimeout(timer);
      try {
        anim?.destroy();
      } catch {
        /* noop */
      }
      host.remove();
      resolve(value);
    };
    try {
      anim = L.loadAnimation({
        container: host,
        renderer: "canvas",
        loop: false,
        autoplay: false,
        animationData: cloneData(data),
        rendererSettings: { clearCanvas: true, preserveAspectRatio: "xMidYMid meet" },
      });
      timer = setTimeout(() => finish(""), 4000);
      anim.addEventListener("DOMLoaded", () => {
        const op = Number(data.op) || 180;
        const frame = Math.max(1, Math.min(op - 1, Math.round(op * 0.46)));
        anim.goToAndStop(frame, true);
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            const canvas = host.querySelector("canvas");
            if (!canvas) {
              finish("");
              return;
            }
            try {
              finish(canvas.toDataURL("image/png"));
            } catch {
              finish("");
            }
          }),
        );
      });
      anim.addEventListener("data_failed", () => finish(""));
    } catch {
      finish("");
    }
  });
}

/** PNG-кадр анимации для ленты кейса и статичных карточек. */
export function giftPoster(gift) {
  const id = gift?.id || "";
  if (!id) return Promise.resolve("");
  if (posterCache.has(id)) return posterCache.get(id);
  const promise = loadData(gift.animation).then((data) => {
    if (!data) return "";
    const task = posterQueue.then(() => renderPoster(data));
    posterQueue = task.catch(() => "");
    return task;
  });
  posterCache.set(id, promise);
  return promise;
}

function mountLive(el, data) {
  const L = lottie();
  if (!L) return null;
  try {
    const anim = L.loadAnimation({
      container: el,
      renderer: "svg",
      loop: true,
      autoplay: true,
      animationData: cloneData(data),
      rendererSettings: { preserveAspectRatio: "xMidYMid meet", progressiveLoad: true },
    });
    el.classList.add("is-live");
    return anim;
  } catch {
    return null;
  }
}

/** Создаёт локальный гидратор: следит за видимостью и умеет всё выключить. */
export function createGiftArtHydrator() {
  const mounted = new Map();
  const visible = new WeakSet();
  const observed = new WeakSet();
  const posterStarted = new WeakSet();
  const io =
    "IntersectionObserver" in window
      ? new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              const el = entry.target;
              if (entry.isIntersecting) {
                visible.add(el);
                activate(el);
              } else {
                visible.delete(el);
                const anim = mounted.get(el);
                if (anim) {
                  try {
                    anim.destroy();
                  } catch {
                    /* noop */
                  }
                  mounted.delete(el);
                  el.classList.remove("is-live");
                }
              }
            }
          },
          { rootMargin: "180px 0px", threshold: 0.01 },
        )
      : null;

  async function activate(el) {
    if (!el.isConnected || mounted.has(el)) return;
    const src = el.dataset.giftSrc;
    if (!src) return;
    const live = el.dataset.giftLive === "1";

    if (!live) {
      if (posterStarted.has(el) || el.classList.contains("is-poster")) return;
      posterStarted.add(el);
      const gift = { id: el.dataset.giftArt, animation: src };
      const url = await giftPoster(gift);
      if (!url || !el.isConnected || el.querySelector(".gift-poster")) return;
      const img = document.createElement("img");
      img.className = "gift-poster";
      img.alt = "";
      img.decoding = "async";
      img.draggable = false;
      img.src = url;
      el.appendChild(img);
      el.classList.add("is-poster");
      return;
    }

    if (!visible.has(el) || mounted.has(el)) return;
    el.dataset.giftLoading = "1";
    const data = await loadData(src);
    delete el.dataset.giftLoading;
    if (!data || !el.isConnected || !visible.has(el) || mounted.has(el)) return;
    const anim = mountLive(el, data);
    if (anim) mounted.set(el, anim);
  }

  function hydrate(root = document) {
    root.querySelectorAll("[data-gift-art]").forEach((el) => {
      if (observed.has(el)) return;
      observed.add(el);
      if (io) io.observe(el);
      else {
        visible.add(el);
        activate(el);
      }
    });
  }

  function release(root = document) {
    root.querySelectorAll("[data-gift-art]").forEach((el) => {
      io?.unobserve(el);
      observed.delete(el);
      const anim = mounted.get(el);
      if (anim) {
        try {
          anim.destroy();
        } catch {
          /* noop */
        }
        mounted.delete(el);
      }
    });
  }

  function destroy() {
    io?.disconnect();
    for (const anim of mounted.values()) {
      try {
        anim.destroy();
      } catch {
        /* noop */
      }
    }
    mounted.clear();
  }

  return { hydrate, release, destroy };
}
