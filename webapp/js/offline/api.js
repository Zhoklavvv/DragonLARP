/* Мост между интерфейсом и автономным движком.
 *
 * Когда сервер недоступен, api.js зовёт offlineCall() вместо fetch().
 * Ответы движка повторяют формат HTTP API, поэтому экраны игр не знают,
 * с сервером они работают или с localStorage.
 */

import {
  boot,
  crashSnapshotNow,
  handle,
  profileSummary,
  resetProgress,
  startCrash,
  subscribeCrash,
} from "./engine.js?v=20261217s";

export function offlineBoot() {
  return boot();
}

export function offlineCall(method, path, body) {
  return new Promise((resolve, reject) => {
    try {
      resolve(handle(method, path, body ?? {}));
    } catch (err) {
      reject(err);
    }
  });
}

export function offlineProfile() {
  return profileSummary();
}

export function offlineReset() {
  return resetProgress();
}

/* Замена WebSocket /api/ws/crash: тот же объект с onmessage/onclose/close,
   только снимки приходят из локального цикла Crash. */
export function offlineCrashSocket() {
  const handlers = { message: null, close: null, error: null };
  let closed = false;

  const socket = {
    readyState: 1,
    bufferedAmount: 0,
    protocol: "",
    send() {},
    close() {
      if (closed) return;
      closed = true;
      socket.readyState = 3;
      unsubscribe();
    },
  };

  Object.defineProperties(socket, {
    onmessage: {
      get: () => handlers.message,
      set: (fn) => {
        handlers.message = fn;
      },
    },
    onclose: {
      get: () => handlers.close,
      set: (fn) => {
        handlers.close = fn;
      },
    },
    onerror: {
      get: () => handlers.error,
      set: (fn) => {
        handlers.error = fn;
      },
    },
  });

  const unsubscribe = subscribeCrash((payload) => {
    if (closed) return;
    try {
      handlers.message?.({ data: payload });
    } catch (err) {
      console.error(err);
    }
  });

  startCrash();

  /* Первый снимок отдаём после того, как вызывающий повесил onmessage. */
  setTimeout(() => {
    if (closed) return;
    try {
      handlers.message?.({ data: JSON.stringify(crashSnapshotNow()) });
    } catch (err) {
      console.error(err);
    }
  }, 0);

  return socket;
}
