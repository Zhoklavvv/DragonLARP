/* Постоянное хранилище приложения.
 *
 * В браузере, PWA и Android-обёртке это обычный localStorage.
 * В iOS игра открывается по схеме dragonlarp:// — у неё нет постоянного
 * origin, и localStorage может быть недоступен. Тогда данные держим
 * в памяти и отправляем в Swift (messageHandlers.dmStorage), а при старте
 * Swift кладёт сохранённое в window.__dmNativeStorage.
 *
 * Наружу отдаётся тот же интерфейс, что у Storage: getItem, setItem,
 * removeItem, clear, key, length. Ошибки записи не пробрасываются:
 * игра не должна падать из-за переполненного хранилища.
 */

function probe(scope) {
  try {
    const key = "__dm_probe__";
    scope.localStorage.setItem(key, "1");
    scope.localStorage.removeItem(key);
    return scope.localStorage;
  } catch {
    return null;
  }
}

function volatileStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(String(key)) ? map.get(String(key)) : null),
    setItem: (key, value) => map.set(String(key), String(value)),
    removeItem: (key) => map.delete(String(key)),
    clear: () => map.clear(),
    key: (index) => Array.from(map.keys())[index] ?? null,
    get length() {
      return map.size;
    },
  };
}

function createStorage() {
  const scope = typeof globalThis !== "undefined" ? globalThis : {};
  const local = probe(scope);
  const handlers = scope.webkit?.messageHandlers;
  const bridge =
    scope.location?.protocol === "dragonlarp:" && handlers?.dmStorage ? handlers.dmStorage : null;

  if (!bridge) return local || volatileStorage();

  /* iOS: источник истины в этой сессии — память, снимок уходит в Swift. */
  const seed = scope.__dmNativeStorage;
  const map = new Map();
  if (seed && typeof seed === "object") {
    for (const [key, value] of Object.entries(seed)) {
      map.set(String(key), String(value));
    }
  }

  let timer = 0;
  const flush = () => {
    timer = 0;
    try {
      bridge.postMessage(Object.fromEntries(map));
    } catch {
      /* мост недоступен — данные останутся в памяти до перезапуска */
    }
  };
  const schedule = () => {
    if (timer) return;
    timer = setTimeout(flush, 200);
  };

  const storage = {
    getItem: (key) => (map.has(String(key)) ? map.get(String(key)) : null),
    setItem: (key, value) => {
      map.set(String(key), String(value));
      schedule();
    },
    removeItem: (key) => {
      map.delete(String(key));
      schedule();
    },
    clear: () => {
      map.clear();
      schedule();
    },
    key: (index) => Array.from(map.keys())[index] ?? null,
    get length() {
      return map.size;
    },
  };

  if (typeof scope.addEventListener === "function") {
    scope.addEventListener("pagehide", () => {
      if (timer) {
        clearTimeout(timer);
        flush();
      }
    });
  }
  if (typeof scope.document?.addEventListener === "function") {
    scope.document.addEventListener("visibilitychange", () => {
      if (scope.document.visibilityState === "hidden" && timer) {
        clearTimeout(timer);
        flush();
      }
    });
  }

  return storage;
}

const storage = createStorage();

export default storage;
