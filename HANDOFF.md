# HANDOFF — Dragon LARP (15.12.2026)

## Запрос
1. Довести Mini App до постоянного запуска без домашнего ПК при нулевом бюджете:
   бесплатный хостинг, по возможности бесплатный домен/поддомен.
2. Приложения: Android APK и iPhone (IPA через AltStore). Внутри приложения —
   вся игра, а не ярлык: без сервера работает локальный движок, прогресс в
   памяти устройства. С сервером — всё как раньше: Telegram, бот, общий Crash.
3. Ранее: убрать бесконечную загрузку, оформить бота, Stairs со сменой дорожки,
   монетка без самопроизвольной смены ставки, HTTPS `WEBAPP_URL`.

## Что работает прямо сейчас
- Локальный сервер: `run.py` (uvicorn, порт 8000), процессы python `23812` и
  `24352`; `/api/health` → `{"status":"ok"}`. БД `data/casino.db`.
- Туннель: `https://garcia-acknowledged-opposite-mature.trycloudflare.com`
  (`cloudflared` PID 7852), `/api/health` отвечает. Живёт только пока запущены
  процессы на этом ПК.
- Бот `@dragonlarp_bot` (`id=9235240599`): имя, описания, команды, аватар,
  кнопка меню `web_app` «Играть» указывают на туннель; polling активен.
- `DEV_MODE=0`: без Telegram вход — по коду через бота.
- Живой вход из Telegram подтверждён по БД: `8890043291` (DtyFgh) в 23:17:01
  авторизовался, поставил $1.00 на Crash с авто-кэшаутом ×2.0 и получил $2.00.
  Визуально экран в клиенте не проверялся — это данные БД.

## Оффлайн-режим (сделано)
Игра работает без сервера: при старте `GET /api/config`; если сеть недоступна,
сервер лежит или ответ 404 — включается локальный движок.

- `webapp/js/offline/data.js` — каталог 15 подарков, 4 кейса, пейтаблицы слотов,
  множители Plinko/Stairs, колесо рулетки, конфиг кликера. Генерируется
  `tools/gen_offline_data.py` из Python-модулей (43 838 байт).
- `webapp/js/offline/engine.js` — автономный движок: аккаунт, энергия и
  автодоход, кликер, слоты, Plinko, Mines, Stairs, Crash с таймерами, рулетка,
  монетка, кейсы, инвентарь, продажа, апгрейд. Суммы в центах USD, округление
  `pyRound` (half-even), состояние в `dm_offline_state_v1`.
- `webapp/js/offline/api.js` — `offlineBoot`, `offlineCall`, `offlineProfile`,
  `offlineReset`, `offlineCrashSocket` (эмуляция WebSocket).
- `webapp/js/api.js` — `store.mode`, `setMode`, авто-фолбэк при status 0/404,
  `openCrashSocket()`, `enterOffline()`; `initApi` сначала спрашивает
  `/api/config`, в Telegram ждёт `initData`, в оффлайне — сразу движок.
- `webapp/js/storage.js` — единое хранилище: `localStorage` в браузере/PWA/APK;
  для iOS-схемы `dragonlarp://` — мост в Swift (`messageHandlers.dmStorage`,
  снимок в `UserDefaults`); без хранилища — память. Переведены `api.js`,
  `sound.js`, `engine.js`, выбор предмета для апгрейда в `cases.js`,
  `profile.js`, `upgrade.js`.
- Бейдж «офлайн» в шапке (`app.js`, `.mode-pill` в `base.css`), сброс прогресса
  в профиле (два нажатия), статистика инвентаря.
- `console.info("[DragonLARP] boot: offline|online")` — маркер загрузки для
  `adb logcat -s DragonLARP`.

## Android (APK 1.2 собран и установлен)
- `mobile/android/src/com/dragonlarp/app/MainActivity.java` — WebView, меню,
  экран ошибки, `shouldInterceptRequest` отдаёт `assets/www` с origin
  `https://appassets.androidplatform.net/`, `/api/*` → 404, поэтому сразу
  оффлайн; `onConsoleMessage` пишет JS-ошибки в logcat.
- `mobile/android/build.ps1` — `aapt2 compile/link` + `javac` + `jar` + `d8`,
  вставка `classes.dex`, ассеты через `tools/apk_assets.py` (не `aapt2 -A`:
  на Windows он пишет обратные слэши, AssetManager файлы не видит), `zipalign`,
  `apksigner` v2/v3. Версия 1.2 / versionCode 3.
- `mobile/android/dist/DragonLARP-1.2.apk` — 0.92 МБ, 64 файла `assets/www`
  (4.83 МБ распакованных), обратных слэшей в zip нет, подпись `CN=Dragon LARP`.
- Установлен `adb install -r` → Success на `06094331B8004243`; после запуска
  logcat: `DragonLARP: [DragonLARP] boot: offline
  (https://appassets.androidplatform.net/js/app.js:508)` — страница и все
  модули, включая `storage.js`, загрузились на реальном устройстве без ошибок.
- Визуальный скриншот 1.2 не снят: телефон на экране блокировки (pattern).
  Для 1.1 ранее проверялись главная, слоты, спин $1.00 → $1.01, Crash.

## iOS (IPA собран 15.12.2026 через GitHub Actions)
- `mobile/ios/DragonLARP/Main.swift` — SwiftUI + WKWebView. Игра в ресурсах
  бандла (`webapp/`), старт с `dragonlarp://app/index.html`;
  `LocalSchemeHandler` отдаёт файлы с MIME-типами, `Access-Control-Allow-Origin:
  *` (WebKit блокирует ES-модули на кастомной схеме без него), `/api/*` → 404.
  Меню: «Встроенная игра» / «Онлайн-версия», ошибка загрузки предлагает
  встроенную игру. `WebViewModel` кладёт снимок хранилища в страницу
  (`window.__dmNativeStorage`) и принимает `dmStorage` → `UserDefaults`.
- `mobile/ios/project.yml` — `sources` включает `../../webapp` как папку
  ресурсов; версия 1.4 / build 5.
- `.github/workflows/ios-ipa.yml` — сборка на macos-26 (Xcode 26.6, SDK
  iphoneos26.5), проверка `DragonLARP.app/webapp/index.html` и модулей,
  ad-hoc подпись (`codesign --sign -`) перед упаковкой, подстановка
  `WEBAPP_URL` из переменной репозитория. Сборка прошла: run 49466706874
  (1.3), затем 49481014392 (1.4, `** BUILD SUCCEEDED **`).
- `mobile/ios/dist/DragonLARP-unsigned.ipa` — 1.04 МБ, 84 записи, arm64,
  `com.dragonlarp.app` 1.4 (5), `LC_CODE_SIGNATURE` + `_CodeSignature`,
  CodeDirectory `flags=0x2 (adhoc)`. Копия: `DragonLARP-1.4-adhoc.ipa`
  рядом с папкой проекта.
- AltStore 15.12.2026: у пользователя iPhone на iOS 27.3 beta; установка
  через AltStore падает. В это же время у AltStore массовый сбой подписи и
  входа: HTTP 503/415/412, -80045, -22410 (issues #1828, #1842, #1867, #1907);
  в #1907 iloader ставит SideStore с тем же Apple ID, пока AltServer не может
  войти. Альтернатива — Sideloadly 0.80.0 (заявлена поддержка iOS 27+).
- `mobile/ios/README.md` обновлён: встроенная игра, мост хранилища, workflow.
- `.mobileconfig` (Web Clip) не пересобирались: домен тот же (serv00), файлы
  остаются валидными.

## Проверено фактически (этот заход)
- `node tools/storage_test.mjs` — `Проверок: 14, ошибок: 0`, `STORAGE OK`
  (localStorage / iOS-мост / отсутствие хранилища).
- `node tools/offline_test.mjs` — `Проверок: 385, ошибок: 0`, `OFFLINE OK`
  (все эндпоинты, RTP Plinko/Stairs, сходимость баланса, persistence, reset).
  Число проверок чуть плавает (382–385) из-за ветвлений на результатах игр.
- `node tools/offline_browser_test.mjs` — `OFFLINE BROWSER OK`: 12 экранов, все
  игры, Crash через локальный сокет, скриншот `mobile/android/dist/offline-home.png`.
- Тест над **распакованными из APK** ассетами (`DM_WEBAPP_ROOT`, 64 файла) —
  `OFFLINE BROWSER OK`, скриншот `mobile/android/dist/apk-offline.png`.
- `node tools/online_browser_test.mjs` — `ONLINE BROWSER OK`: режим online,
  курс 90, 6 автоматов, 4 кейса, экран входа по коду.
- `node --check` для всех 23 файлов `webapp/js` — 0 ошибок.
- APK 1.2: `apksigner verify` OK, `aapt dump badging` — `com.dragonlarp.app`,
  versionCode 3 / versionName 1.2, minSdk 24, targetSdk 34, label `Dragon LARP`;
  zip: 64 `assets/www/*`, 0 обратных слэшей, `js/storage.js` внутри.
- Реальный запуск APK: `boot: offline` в logcat (см. выше).

## Не проверено (важно)
- Визуальный экран APK 1.2 на телефоне: устройство заблокировано, pattern
  неизвестен. Нужно разблокировать и снять скриншот (или просто открыть
  приложение).
- iOS-код **не компилировался**: Swift/Xcode на Windows нет. Не проверены
  `project.yml` с внешней папкой ресурсов, `WKURLSchemeHandler` + ES-модули,
  мост хранилища в живом WKWebView, запуск IPA. Это первый прогон на macOS.
- Workflow `ios-ipa.yml` не запускался: нет git-репозитория и доступа к
  GitHub Actions. AltStore/Sideloadly на живом iPhone не проверялись.
- PWA «на домашний экран» и профиль Web Clip на живом iPhone не ставились.
- Serv00: аккаунт на ручной проверке (до 72 ч с 14.12.2026),
  `dragonlarp.serv00.net` пока отдаёт витрину. Скрипты на FreeBSD не запускались.
  Главный риск — сборка `pydantic-core` при 512 МБ RAM и лимит процессов.
- alwaysdata Free требует карту (0 списаний), наличие не подтверждено.
- Docker-образ не собирался: движка Docker нет.

## Блокер
- Аккаунт Serv00 не активирован — постоянного адреса пока нет; работает
  cloudflare-туннель, пока запущен `cloudflared`.
- IPA — только macOS/GitHub Actions; на Windows доступны PWA и Web Clip.
- Настоящий домен бесплатно не выдаётся — только поддомен.

## Следующий шаг
1. Разблокировать телефон и открыть APK 1.2: главная, слоты, кейс, Crash;
   при желании снять `adb exec-out screencap -p > phone-v12.png`.
2. Дождаться письма Serv00. Затем: `pack.ps1` → `scp` архива → распаковать в
   `~/dragon_casino` → `.env` → `install.sh`.
3. В панели Serv00: Binexec, TCP-порт `30000`, Proxy-сайт на `127.0.0.1:30000`,
   Force SSL, Let's Encrypt, cron из `crontab.example`.
4. Остановить локальные `run.py` и `cloudflared` (иначе `409 Conflict` у бота),
   на сервере выполнить `tools/bot_setup.py`, открыть Mini App из Telegram.
5. Пересобрать APK с постоянным адресом (`build.ps1` берёт `WEBAPP_URL` из
   `.env`) и перегенерировать `make_webclip.ps1`. Раздать APK и `.mobileconfig`.
6. Для iOS: залить проект в публичный GitHub-репозиторий, запустить
   `iOS IPA (unsigned)`, скачать артефакт, подписать AltStore. Прислать лог
   сборки, если workflow упадёт — поправлю `project.yml`/`Main.swift` по
   фактической ошибке.
7. Прислать вывод `install.sh`, `logs/server.log` и
   `https://dragonlarp.serv00.net/api/health` — по фактическим ошибкам правлю
   скрипты, а не догадки.
