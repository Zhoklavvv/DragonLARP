# HANDOFF — Dragon LARP (15.12.2026)

## Запрос
1. Довести Mini App до постоянного запуска без домашнего ПК при нулевом бюджете:
   бесплатный хостинг, по возможности бесплатный домен/поддомен.
2. Приложения: Android APK и iPhone (IPA через AltStore/Sideloadly). Внутри —
   вся игра, а не ярлык: без сервера работает локальный движок, прогресс в
   памяти устройства; с сервером — Telegram, бот, общий Crash.
3. Цены NFT-подарков — как реальные на Fragment; обновить мини-приложение,
   APK и IPA и отправить файлы в Telegram.

## Сделано в этом заходе
- `app/gifts.py`: `PRICE_SCALE = 1.0`, `value_cents = round(ton × 0.7595 × 100)`,
  то есть игровая цена равна реальной медиане Fragment. Кейсы:
  `1250 / 5000 / 12500 / 25000` центов ($12.50 / $50 / $125 / $250),
  RTP 97.56 / 96.99 / 96.72 / 96.91%.
- `app/config.py`: `START_BALANCE_CENTS = 12500` ($125).
- `app/db.py`: `PRICE_REBASE = 25`, `ECONOMY_VERSION = 2`, таблица `app_meta`,
  миграция `_migrate_economy()` — один раз умножает на 25 балансы,
  `total_earned_cents`, `total_wagered_cents`, `transactions`, ставки Mines /
  Crash / Stairs / upgrade (в одной транзакции, флаг в `app_meta`), затем
  поднимает баланс до 12500. Проверена на копии БД: повторный запуск не
  масштабирует второй раз.
- Тесты обновлены: `tools/nft_check.py` (равенство цен, формула шанса, `cash 1000`),
  `tools/smoke_test.py` (стартовый баланс, `cash_cents: 1000`),
  `tools/offline_test.mjs` (12500), `tools/offline_browser_test.mjs` (`fund(1350)`,
  баланс 12500).
- `webapp/js/offline/data.js` перегенерирован: `start_balance_cents: 12500`,
  кейсы 1250/5000/12500/25000, easteregg 532, plushpepe 99646.
- Сервер перезапущен, БД мигрирована: `6646618952` (KP0BOCOC) теперь $125.00
  (было $0.34), `smoke_test` $1253.50, остальные — минимум $125.00.
  `/api/cases` отдаёт новые цены, туннель тоже (см. ниже).
- APK 1.5 (versionCode 6) собран, IPA 1.5 (build 6) собран в Actions
  (run 49488304941, success), скачан и проверен.
- Оба файла отправлены в чат с ботом (`6646618952`): APK и IPA.

## Что работает прямо сейчас
- Локальный сервер: `run.py` (uvicorn, порт 8000), процессы python `6884` и
  `9924`; `/api/health` → `{"status":"ok"}`. БД `data/casino.db`.
- Туннель: `https://quality-hostels-series-revision.trycloudflare.com`
  (`cloudflared` PID 15816), `/api/health` отвечает, `/api/cases` — новые цены.
  Живёт только пока запущены процессы на этом ПК; при перезапуске URL меняется,
  после чего нужен `tools/bot_setup.py`.
- Бот `@dragonlarp_bot` (`id=9235240599`): polling, кнопка меню `web_app`
  «Играть» указывает на туннель, Crash-цикл запущен, `DEV_MODE=0`.
- Живой вход из Telegram подтверждён по БД (аккаунт `8890043291`, Crash-раунд).
- Тесты: `offline_test.mjs` 385/0, `storage_test.mjs` 14/0, `nft_check.py`
  `NFT CHECK OK`, `smoke_test.py` `SMOKE OK`, `offline_browser_test.mjs`
  `OFFLINE BROWSER OK` (12 экранов), `online_browser_test.mjs`
  `ONLINE BROWSER OK`.

## Цены (реальные медианы Fragment, 14.12.2026, TON→USD 0.7595)
| Подарок | Редкость | Цена | TON |
|---|---|---|---|
| Easter Egg | common | $5.32 | 7.00 |
| Bday Candle | common | $5.83 | 7.67 |
| Eternal Candle | common | $6.08 | 8.00 |
| Fresh Socks | common | $6.10 | 8.04 |
| Holiday Drink | common | $6.08 | 8.00 |
| Trapped Heart | uncommon | $7.22 | 9.50 |
| Light Sword | uncommon | $8.35 | 11.00 |
| Santa Hat | uncommon | $9.11 | 12.00 |
| Bunny Muffin | uncommon | $10.63 | 14.00 |
| Crystal Ball | rare | $15.19 | 20.00 |
| Diamond Ring | rare | $19.75 | 26.00 |
| Genie Lamp | epic | $37.56 | 49.45 |
| Neko Helmet | epic | $39.49 | 52.00 |
| Durov's Cap | legendary | $312.53 | 411.50 |
| Plush Pepe | mythic | $996.46 | 1312.00 |

Кейсы: starter $12.50 (EV $12.19), neon $50.00 (EV $48.49),
royal $125.00 (EV $120.90), cosmic $250.00 (EV $242.29).

## Оффлайн-режим
`webapp/js/offline/{data,engine,api}.js` + `webapp/js/storage.js`. Автопереход
на локальный движок при `GET /api/config` → сеть/404; данные генерируются
`tools/gen_offline_data.py`; состояние в `dm_offline_state_v1`; бейдж «офлайн»,
сброс прогресса в профиле; Crash эмулируется локальным сокетом.

## Android
- `mobile/android/build.ps1` — aapt2 + javac + d8 + zipalign + apksigner,
  ассеты через `tools/apk_assets.py`, WebView с origin
  `https://appassets.androidplatform.net/`, `/api/*` → 404 → оффлайн.
- `mobile/android/dist/DragonLARP-1.5.apk` — 0.92 МБ, versionCode 6, 82 записи,
  64 файла `assets/www`, подпись v2/v3 `CN=Dragon LARP`, внутри новые цены.
- APK 1.2 устанавливался на `06094331B8004243`, logcat `boot: offline`.
  1.5 на устройстве не проверялся (телефон на экране блокировки).

## iOS
- `mobile/ios/DragonLARP/Main.swift` — SwiftUI + WKWebView, игра в ресурсах
  бандла, схема `dragonlarp://`, `/api/*` → 404, мост хранилища в `UserDefaults`.
- `.github/workflows/ios-ipa.yml` — macos-26, ad-hoc `codesign`.
- `mobile/ios/dist/DragonLARP-unsigned.ipa` — 1 041 222 байта, SHA256
  `42918f8f753eb2d33fc606574b3673a97fb3ea8ed9d494552b8abe8f9f90c0b3`,
  84 записи, `com.dragonlarp.app` 1.5 (6), minOS 15.0, arm64,
  `LC_CODE_SIGNATURE` + `_CodeSignature`, CodeDirectory `flags=0x2 (adhoc)`.
  Копия: `DragonLARP-1.5-adhoc.ipa` рядом с папкой проекта.
- Установка на iPhone (iOS 27.3 beta) не подтверждена: AltStore падает,
  пользователь ставит через Sideloadly 0.80.0 сам.

## Не проверено / блокеры
- Визуальный запуск APK 1.5 и IPA 1.5 на живых устройствах.
- Ошибка AltStore на iOS 27.3 beta — текст не получен.
- Serv00 на ручной проверке (до 72 ч с 14.12.2026); alwaysdata Free требует карту.
- Туннель умирает вместе с процессами; постоянного адреса пока нет.

## Следующий шаг
1. Установить APK 1.5 (`adb install -r`) и IPA 1.5 (Sideloadly), проверить
   цены кейсов и стартовый баланс на устройствах.
2. Дождаться Serv00: `pack.ps1` → `scp` → `install.sh`, `.env`, Binexec/порт/
   Proxy/SSL, `bot_setup.py`; прислать `logs/server.log` и
   `https://dragonlarp.serv00.net/api/health`.
3. После постоянного адреса пересобрать APK/IPA и `make_webclip.ps1`.
