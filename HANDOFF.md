# HANDOFF — Dragon LARP (17.12.2026)

## Запуск 17.12.2026 (текущее состояние)
- Скрипт запущен: `run.py` (uvicorn PID 13640, порт 8000), бот `@dragonlarp_bot` в polling.
- Туннель: `https://varieties-village-sunset-sounds.trycloudflare.com`
  (`cloudflared` PID 11492, лог `%TEMP%\cf-tunnel3.log`), `/api/health` → 200,
  `/api/games` отдаёт `shells`; `WEBAPP_URL` в `.env` обновлён.
- `tools/bot_setup.py` выполнен: `BOT SETUP OK` (меню, описание, команды, аватар, кнопка web_app).
- Сеть: WARP был отсоединён (Telegram недоступен напрямую, `api.telegram.org` таймаутил).
  Включены CloudflareWARP + полный туннель WireGuard (`warp-cli mode warp`,
  `tunnel protocol set WireGuard`), в `OpenCodeBypass` egress-конфиге
  `warp_scope=tun` (`%LOCALAPPDATA%\opencodebypass\lane\egress_mode.json`), статус Connected.
- Важно: туннель и сервер живут только пока запущены `cloudflared` и `run.py`;
  после перезапуска cloudflared URL меняется — обновить `.env`, перезапустить
  `run.py` и снова выполнить `tools/bot_setup.py`.

## Безлимитные ставки + APK 1.7 (17.12.2026)
- Снят верхний лимит ставки (был `MAX_BET_CENTS = 100_000` центов = $1000 ≈ 90 000 ₽).
  Теперь ставка ограничена только балансом; минимум — 1 цент.
- Backend: `app/config.py` — `MAX_BET_CENTS` удалён; `app/api.py` — `BetIn.amount_cents`
  только `ge=MIN_BET_CENTS`, `UpgradePlayIn.cash_cents` только `ge=0`;
  из `/api/config` и `/api/games.limits` убран `max_bet_cents` (остался `min_bet_cents`).
- Webapp: `webapp/js/api.js` `maxBet()` возвращает баланс (без `config.max_bet_cents`);
  `clampBet`/`ALL`/`upgrade.js` ограничены только балансом. Офлайн-движок
  `webapp/js/offline/engine.js`: удалены проверки `max_bet_cents` в `assertBet` и
  `playUpgrade`; `data.js` перегенерирован `tools/gen_offline_data.py` (44 603 байта).
- Проверки: `node tools/unlimited_bet_test.mjs` → `UNLIMITED BET OFFLINE OK`
  (ставка 5 000 000 центов = $50 000 проходит, > баланса и 0 отклоняются);
  `tools/unlimited_bet_server_test.py` → `UNLIMITED BET SERVER OK` на живом API
  (баланс тестового 10 000 000 → ставка 5 000 000, история `slots_bet -5000000`,
  сумма > баланса → 400, 0 → 422, в `/api/config` и `/api/games` нет `max_bet_cents`);
  `offline_test.mjs` 409/0 `OFFLINE OK`; `smoke_test.py` `SMOKE OK`; `node --check` OK.
- Сервер перезапущен: `run.py` PID 7256, uvicorn PID 13640; бот в polling, туннель
  `https://varieties-village-sunset-sounds.trycloudflare.com` отвечает 200.
- APK: собран `mobile/android/dist/DragonLARP-1.7.apk` (versionCode 8, versionName 1.7,
  973 232 байта, 65 файлов `assets/www`, подпись v2/v3 проверена, серверный URL
  новый туннель). В `build.ps1` дефолты теперь 1.7/8. В assets/www нет `max_bet_cents`.
- iOS IPA 1.6 вручную не пересобирался (нужен macOS/GitHub Actions; push `webapp/**`
  запускает `ios-ipa.yml` — забрать свежий unsigned артефакт из Actions при необходимости).

## Админ-пополнение из бота (17.12.2026)
- В `.env` добавлен `ADMIN_IDS=6646618952`; в `app/config.py` — `ADMIN_IDS` из env
  (по умолчанию владелец `6646618952`; пустое значение отключает команду).
- `app/admin_ops.py`: разбор `/topup <ID> <сумма> [rub|usd]` и `/topup <сумма>`
  (рубли по умолчанию; `$`/`usd`/«доллар» — доллары; суффиксы `к`/`k`, `млн`/`m`;
  лимит 1 млрд ₽ за раз), форматирование ответа; `economy.admin_topup()` атомарно
  меняет баланс и пишет `transactions.kind='topup'` (`meta.source='bot'`,
  `admin_id`, `note`, `rate`, `amount_rub`).
- `app/bot.py`: скрытый хендлер `/topup` только для `config.ADMIN_IDS`; остальным
  «⛔ Команда недоступна.». В публичный `setMyCommands` команда не добавлена;
  `/help` показывает подсказку по `/topup` только владельцу. `ADMIN_IDS` внесён
  в `.env.example` и `.env.production.example`.
- Проверка: `tools/admin_topup_test.py` → `ADMIN TOPUP TEST OK (parser 21, bot/db 6)`
  (без сети, временная SQLite; чужие не могут, владелец пополняет игрока/себя,
  транзакция `topup`, ошибки формата, `/help`). `compileall` — OK.
- Сервер перезапущен (uvicorn PID 13640, `run.py` PID 7256), бот снова в polling
  `@dragonlarp_bot`, туннель тот же и отвечает 200. Живая команда `/topup` из
  Telegram владельцем не отправлялась — проверена на уровне хендлера и БД.

## Запрос
1. Довести Mini App до постоянного запуска без домашнего ПК при нулевом бюджете:
   бесплатный хостинг, по возможности бесплатный домен/поддомен.
2. Приложения: Android APK и iPhone (IPA через AltStore/Sideloadly). Внутри —
   вся игра, а не ярлык: без сервера работает локальный движок, прогресс в
   памяти устройства; с сервером — Telegram, бот, общий Crash.
3. Цены NFT-подарков — как реальные на Fragment; обновить мини-приложение,
   APK и IPA и отправить файлы в Telegram.
4. Новая игра «Напёрстки» (чаши 3/5/8, шарик под одной, ставка, перемешивание)
   и отправка APK, IPA и патча в Telegram.

## Сделано
- **Напёрстки**: `app/games/shells.py` (варианты 3/5/8 чаш, множители
  ×2.91 / ×4.85 / ×7.76, RTP 97%, скрытый шарик через `random.SystemRandom`,
  выплата только при угадывании, одна активная партия на игрока через
  частичный уникальный индекс в `shells_games`), модели и эндпоинты
  `GET /api/shells/active`, `POST /api/shells/start`, `POST /api/shells/pick`,
  блок `games.shells` в `/api/games`.
- **Фронтенд**: `webapp/js/views/shells.js` (выбор 3/5/8, BetControl, CSS-анимация
  перемешивания `shellShuffle` 1.7 с, подъём чаши, шарик, итог, «Заново»,
  звуки), стили в `webapp/css/originals.css`, темы в `webapp/css/home.css`,
  иконка и карточка в `ui.js` / `components.js`, маршрут `#/shells` в `app.js`.
- **Оффлайн**: `SHELLS`, `shellsStart/shellsPick` в `webapp/js/offline/engine.js`,
  данные в `webapp/js/offline/data.js` сгенерированы `tools/gen_offline_data.py`.
- **Экономика NFT**: `PRICE_SCALE = 1.0`, цены равны реальным медианам Fragment
  (TON→USD 0.7595, срез 14.12.2026); кейсы $12.50 / $50 / $125 / $250; старт $125.
- **Проверки**: `offline_test.mjs` — 409 проверок, 0 ошибок, `OFFLINE OK`;
  `storage_test.mjs` — 14/0; `offline_browser_test.mjs` — 13 экранов + все игры,
  включая «Напёрстки» (перемешивание → выбор → поднятая чаша и шарик), три
  скриншота `offline-shells-{shuffle,pick,result}.png`, `OFFLINE BROWSER OK`;
  `online_browser_test.mjs` — `ONLINE BROWSER OK`; `smoke_test.py` на локальном
  сервере — `SMOKE OK` (включая напёрстки 3/5/8, скрытый шарик, ошибки
  «Выбери 3, 5 или 8 чаш», «Сначала заверши текущую игру», «Игра уже завершена»,
  «Такой чаши нет»); `nft_check.py` — `NFT CHECK OK`.
- **Сборки 1.6**:
  - APK `mobile/android/dist/DragonLARP-1.6.apk` — 973 232 байта, versionCode 7,
    versionName 1.6, 65 файлов `assets/www` (4.86 МБ), подпись v2/v3
    `CN=Dragon LARP`, `shells.js` внутри.
  - IPA `mobile/ios/dist/DragonLARP-1.6-adhoc.ipa` (и `DragonLARP-unsigned.ipa`,
    `mobile/ios/DragonLARP-unsigned.ipa`) — 1 047 964 байта, 85 записей,
    75 файлов `webapp`, `com.dragonlarp.app` 1.6 (7), minOS 15.0, ad-hoc,
    SHA256 `c2396efe09b56d434b68af217b6db3ce1a2a0e74927826d98317fdcac5919a3a`.
    Собрано GitHub Actions run 49510515803 (attempt 2, success; attempt 1 упал
    из-за нехватки macOS-раннеров).
  - Патч `mobile/android/dist/DragonLARP-1.6-patch.zip` — 128 211 байт, 21 запись:
    изменённые/новые файлы относительно 1.5, `napyorstki-1.6.patch`
    (`git diff --binary 30c595d..f62a452`), `PATCH-1.6.txt` с инструкцией.
- **Отправлено в Telegram** (chat `6646618952`): APK — message 18, IPA — 19,
  патч — 20.
- **Пополнения**: `tools/topup.py`; 15.12.2026 пользователю `6646618952`
  зачислен 1 000 000 ₽ (баланс $0.00 → $11 111.11, 1 111 111 центов).
- Коммит `f62a452` («feat: napyorstki 3/5/8 cups, version 1.6») в `main`.

## Что работает сейчас
- Локальный сервер: `run.py` (uvicorn PID 13640, порт 8000), БД `data/casino.db`,
  таблица `shells_games` создана, `/api/health` 200, смоук проходит.
- Туннель: `https://varieties-village-sunset-sounds.trycloudflare.com`
  (`cloudflared` PID 11492, лог `%TEMP%\cf-tunnel3.log`). Живёт только пока
  запущены cloudflared и сервер; после перезапуска URL меняется — заново
  прогнать `tools/bot_setup.py` (17.12 URL уже обновлён).
- Бот `@dragonlarp_bot` (`id=9235240599`): polling, `DEV_MODE=0`.

## Проверки
- `offline_test.mjs` 409/0, `storage_test.mjs` 14/0, `nft_check.py` OK,
  `smoke_test.py` `SMOKE OK`, `offline_browser_test.mjs` `OFFLINE BROWSER OK`
  (13 экранов), `online_browser_test.mjs` `ONLINE BROWSER OK`.
- APK 1.6 проверен `apksigner verify`, `aapt dump badging` (versionCode 7,
  versionName 1.6, `com.dragonlarp.app`, label `Dragon LARP`, minSdk 24,
  targetSdk 34), распакованные ассеты прогнаны `offline_browser_test.mjs`
  с `DM_WEBAPP_ROOT` — OK, `shells.js` внутри.
- IPA 1.6 проверен: 85 записей, `shells.js` внутри, Info.plist 1.6/7.
- На реальном телефоне APK 1.6 не устанавливался и не снимался визуально:
  устройство `06094331B8004243` на экране блокировки (pattern). APK 1.2 ранее
  запускался (`boot: offline`).

## Не проверено / заблокировано
- Установка APK 1.6 на Android-устройство и IPA 1.6 на iPhone (iOS 27.3 beta)
  не подтверждена; пользователь подписывает и ставит IPA сам (Sideloadly).
- AltStore Classic 2.3 на iOS 27.3 beta не проверен, массовые сбои конца 2026.
- Serv00 не активирован (заявка на ручной проверке до 72 ч с 14.12.2026);
  `dragonlarp.serv00.net` пока отдаёт витрину. alwaysdata Free требует карту.
- Визуальный скриншот APK на живом телефоне не снят.
- Туннель и сервер работают только при запущенном ПК; при перезапуске
  cloudflared URL меняется, нужно обновить `WEBAPP_URL` и пересобрать APK.

## Следующие шаги
1. Установить APK 1.6 (`adb install -r`) и IPA 1.6 (Sideloadly), проверить
   «Напёрстки» на устройстве в онлайне и оффлайне.
2. После активации Serv00: `pack.ps1` → `scp` → `install.sh`, `.env`,
   Binexec/порт/Proxy/SSL, `bot_setup.py`; прислать `logs/server.log` и
   `https://dragonlarp.serv00.net/api/health`.
3. Патч на сервер: распаковать `DragonLARP-1.6-patch.zip` в корень проекта,
   перезапустить `run.py` (таблица `shells_games` создастся при старте).
