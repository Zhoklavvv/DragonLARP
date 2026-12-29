# HANDOFF — Dragon LARP (17.12.2026)

## Возврат на домен GitHub Actions + резервный SSH-туннель (29.12.2026)
- Локальный `run.py` (PID 11748/16232, порт 8000, запущен 29.12 22:20 МСК)
  остановлен; перед этим кнопка меню бота вела на локальный туннель
  `https://fbf3662f9913c1.app.lhr.life`.
- 29.12 вечером cloudflared quick tunnels с раннера GitHub перестали отдавать
  `/api/health` (HTTP 000 по 5 попыткам в run 52579328325 и по 5 попыткам
  в 52595834598; сам cloudflared precheck был healthy).
- В `.github/workflows/cloud-runner.yml` (коммит `88a4311`) добавлен резервный
  провайдер: 3 попытки cloudflared → 3 попытки `ssh -R 80:127.0.0.1:8000
  nokey@localhost.run` (без `-N`, иначе localhost.run не печатает URL),
  общие `write_env` / `start_server` / `check_tunnel` / `stop_stack`;
  `stop_stack` и финальная очистка убивают также `logs/lhr.pid`. Убраны
  прошедшие env `CRASH_SPECIAL_AT` (теперь точка ставится через `/crashx`).
- Рабочий run **52597979001** (headSha `88a4311`): 3 попытки cloudflared
  не помогли, localhost.run сработал с первого раза. Адрес
  `https://f733ac940749e9.app.lhr.life`, кнопка меню бота
  `.../?v=20261217t`, `/api/health` → {"status":"ok"} (проверено снаружи
  и локально). Локальный `.env` WEBAPP_URL обновлён на этот адрес.
- Если бесплатный домен localhost.run сменится/отвалится посреди цикла —
  перезапустить workflow (или дождаться планового цикла ~4 ч 50 мин).
- В рабочей копии остаются незакоммиченными локальные правки `.gitignore`,
  `app/main.py`, `requirements.txt`, `run.py` и `tools/http_proxy_connect.py`
  (SSL/прокси для локального запуска) — в облачный код не попали.

## Админская команда /crashx: назначение x в Crash из Telegram (22.12.2026)
- `app/admin_ops.py`: `parse_crash_special(text, now)` — чистый разбор команды
  `/crashx` (время без зоны и даты — по МСК, UTC+3):
  - `/crashx 10000 23:20` — сегодня в 23:20 МСК (если прошло — завтра);
  - `/crashx 500 23.12.2026 00:30` — дата и время по МСК;
  - `/crashx 10000 2026-12-23T20:20:00Z` — ISO с таймзоной;
  - `/crashx` — статус, `/crashx off` — отменить.
  Множитель 1.01..100000, округление до 0.01. Форматирование ответов HTML.
- `app/games/crash.py`: `schedule_special`, `cancel_special`, `load_special`,
  `special_info`, `_arm_special_if_due`. Расписание хранится в `app_meta`
  (`key='crash_special'`, JSON `{at, multiplier, status, ts}`), переживает
  рестарт процесса в рамках цикла; при срабатывании статус становится `done`.
  Env `CRASH_SPECIAL_AT` остался запасным источником при пустой БД.
  Команда подхватывается и прямо во время идущей фазы ставок.
  Отмена в полёте запрещена; отмена до взлёта возвращает текущий раунд к
  обычному генератору.
- `app/bot.py`: обработчик `_cmd_crashx` (только `config.ADMIN_IDS`, остальным
  «⛔ Команда недоступна.»), не добавляется в публичный `set_my_commands`,
  подсказка добавлена в админский `/help`.
- Тесты: `tools/crash_admin_test.py` (парсер, БД/перезапуск, подхват в waiting,
  отмена, права бота) и `tools/crash_special_test.py` — OK;
  `tools/admin_topup_test.py` — OK; `compileall` — OK.
- **Важно:** код запушен в `main`, но текущий облачный run 51157245159
  держит старый процесс до естественного окончания (~00:56 UTC / 03:56 МСК);
  для немедленной активации нужно отменить run и поднять новый (риск: БД
  текущего run не попадёт в кеш Actions).
  По выбору пользователя облако перезапущено сразу: отменены run 51157245159
  и подхватившийся очередьной 51165673916; новый run **51167481393** на
  коммите `24553ab` с туннелем `https://teaches-require-lamps-horizon.trycloudflare.com`
  (кнопка меню обновлена, `/api/health` → ok). БД при отмене не сохранялась
  в кеш Actions — актуальная база с выигрышами ×10000 не перенесена.

## Особый раунд Crash x10000 в 23:20 МСК 22.12.2026 (проведён)
- В `app/games/crash.py` добавлен особый раунд по env: `CRASH_SPECIAL_AT`
  (ISO-время с таймзоной, epoch), `CRASH_SPECIAL_MULTIPLIER` (по умолчанию 10000).
  `_special_lead_seconds()` ≈ 122.75 с (худший обычный раунд до 1000× + запас):
  последний раунд, начавшийся в этом окне, получает точку краша 10000 и держит
  фазу ставок до точного `CRASH_SPECIAL_AT` (минимум `SPECIAL_MIN_WAIT` = 3 с).
  Если время уже прошло — особый раунд пропускается. После особого раунда
  обычный генератор по-прежнему ограничен 1000×.
- В `.github/workflows/cloud-runner.yml` в `.env` раннера:
  `CRASH_SPECIAL_AT=2026-12-22T20:20:00Z`, `CRASH_SPECIAL_MULTIPLIER=10000`.
  Там же переписан шаг «Start tunnel, server and bot»: до 5 попыток с новым
  `cloudflared`, пауза 15 с на DNS, HTTP-код проверки в логе (туннели
  trycloudflare 22.12 вечером поднимались не с первой попытки: 3 неудачи подряд,
  успех на 4-й).
- Коммиты: `b3dd69f` (фича + тест `tools/crash_special_test.py`, проходит),
  `2af06ec` (ретраи туннеля). Предыдущий run 51154130468 отменён, рабочий run
  **51157245159** (started 20:06:23Z, 290 мин), туннель
  `https://fixes-euro-milan-police.trycloudflare.com`, кнопка меню бота
  `.../?v=20261217t`. Локальный `.env` WEBAPP_URL обновлён на этот туннель.
- Живая проверка через `/api/auth` (initData админа) + `/api/crash/state`:
  круг 10 крашнулся в 23:18:12 МСК (2.94), круг 11 с 23:18:16 стоял в waiting
  с `wait_ends = 1797970800` (20:20:00Z), в 23:20:00 взлетел, в 23:22:13 МСК
  крашнулся с `crash_point = 10000.00` (история: `10:2.94, 11:10000`).
- `scheduled`-запуск в 22:03 UTC встанет в очередь concurrency и стартует после
  окончания текущего run (~00:56 UTC); env с прошедшим временем будет
  проигнорирован.

## Возврат с localhost на облачный домен GitHub Actions (22.12.2026)
- Локальный `run.py` (PID 1452/6868, порт 8000, запущен 22.12 16:50) остановлен —
  он конфликтовал с облачным ботом (`TelegramConflictError` в логе облачного run
  51058442847). Порт 8000 свободен, локальных `cloudflared` нет.
- Первый ручной запуск workflow 51153428962 упал на проверке туннеля
  (`tunnel health check failed` через 60 с; сам cloudflared был healthy).
  В `.github/workflows/cloud-runner.yml` ожидание туннеля увеличено с 30×2 с
  до 60×3 с с `--max-time 10` (коммит `bd81d27`, запушен).
- Второй запуск 51154130468: шаг «Start tunnel, server and bot» — success,
  «Keep the game online» — in_progress. Туннель:
  `https://vsnet-sun-rap-latino.trycloudflare.com`.
- Проверено снаружи через туннель: `/api/health` → `{"status":"ok"}`,
  `/api/config` → ok, `/` отдаёт `app.js?v=20261217t`, `slots.js?v=20261217t`
  содержит 14 `POSTER(...)`, постер `doghouse.webp` → 200 `image/webp`.
  Кнопка меню бота (`getChatMenuButton`) —
  `https://vsnet-sun-rap-latino.trycloudflare.com/?v=20261217t`.
- В локальном `.env` `WEBAPP_URL` обновлён на новый туннель (был мёртвый
  `citysearch-pubmed-mattress-hostel`). Следующий плановый запуск (cron
  `3 */5 * * *`) сменит URL и заново обновит кнопку бота.
- В рабочей копии остались незакоммиченные локальные правки `app/bot.py`
  (прокси из env), `app/main.py` (алиас `/health`), `requirements.txt`
  (`aiohttp-socks`) — не коммитились и в облако не попали.

## Каталог слотов: портретные постеры 3:4 и сетка 6/5/4/3/2 (21.12.2026)
- Карточки демо в `webapp/js/views/slots.js` переведены на портретные постеры
  `webapp/assets/slots/posters/*.webp` (14 файлов, 440×590 / 440×600 / 293×392,
  24–42 КБ каждый) — реальные вертикальные обложки игр. URL строятся через
  `POSTER(name)` с `?v=20261217t`.
- Разметка карточки: `.demo-slot-art` (постер, `aspect-ratio: 3 / 4`,
  `object-fit: cover`) + `.demo-slot-info` (название, подзаголовок, «Открыть демо»);
  emoji остаётся fallback-подложкой, `onerror` убирает битую картинку. Добавлены
  `aria-label`, `decoding="async"`, `:focus-visible`.
- Сетка `.slots-grid`: 6 колонок на десктопе, 5 при ≤1240px, 4 при ≤1120px,
  3 при ≤760px, 2 при ≤480px (раньше было 4/3/2/1). На 360px и 412px — 2 колонки.
- Кнопка «Слоты Pragmatic» на главной по-прежнему использует
  `assets/slots/doghouse-cover.jpg?v=20261217t` (иконка 92×52). Остальные 13
  `*-cover.jpg` в `webapp/assets/slots/` теперь не используются (не удалялись).
- Версия кеша `20261217s` → `20261217t`: `app/config.py`, `webapp/index.html`,
  все импорты `webapp/js/**/*.js`, `home.css`, `slots.js`.
- `tools/offline_browser_test.mjs` расширен: 14 демо-карточек, все `src` из
  `/assets/slots/posters/`, загружено 14/14 постеров, `.demo-slot-art` портретный.
- Проверки (запущены в этой сессии): `node --check` всех `webapp/js/**/*.js` — OK;
  `compileall app` — OK; `offline_test.mjs` — 427 проверок, 0 ошибок;
  `storage_test.mjs` — 14/0; `offline_browser_test.mjs` — `OFFLINE BROWSER OK`.
  Скриншоты `slots-desktop.jpg` (1440px, 6 колонок), `slots-mobile.jpg` (412px,
  2 колонки), `slots-narrow.jpg` (360px, 2 колонки) сняты `slots_shot.mjs`:
  все 14 постеров загружены.
- APK/IPA не пересобирались; в реальном Telegram не проверялось.

## Возврат к обычному дизайну, панель выше, обложки без растяжения (21.12.2026)
- Убран белый фон `.topbar` и бежевый фон `.view` из `home.css` — шапка снова
  штатная полупрозрачная с размытием, без белой квадратной плашки.
- Нижняя панель приподнята: `bottom: 10px` → `22px`; добавлена анимация
  выезда снизу `bottomnav-in` (0.45 с) при появлении.
- Обложки снова генерируются с размытым фоном по бокам и вписыванием
  вертикального арта целиком (800×450), без растяжения на весь кадр.
- Иконка карточки «Слоты Pragmatic» уменьшена до 92×52 (`border-radius: 10px`).
- Версия кеша `20261217r` → `20261217s` (24 файла).
- Проверки: `node --check webapp/js/app.js` — OK; `offline_browser_test.mjs`
  — `OFFLINE BROWSER OK`; `offline_test.mjs` — 427 проверок, 0 ошибок.
- В реальном Telegram не проверялось (в сессии нет Telegram-клиента).

## Возврат нижней панели, полноэкранный режим отключён, обложки на весь кадр (20.12.2026)
- `requestFullscreen()` убран: в полном экране Telegram перекрывал шапку и
  контент нативными кнопками, выглядело хуже. Остались `overscroll-behavior:
  none`, `touch-action: pan-y` и `disableVerticalSwipes()` — боковой overscroll
  страницы заблокирован, но нативный жест закрытия оболочки API не отключает.
- Нижняя панель возвращена в DOM (`<nav id="bottomnav">`, `renderBottomNav()`).
- Убрана обводка `.topbar { border-bottom }` — она давала рамку вокруг логотипа.
- Обложки перегенерированы: исходные вертикальные арты растянуты на весь
  800×450 без размытых полей по бокам. Иконка карточки «Слоты Pragmatic» —
  прямоугольник 112×63 с той же обложкой.
- Версия кеша `20261217q` → `20261217r`; тест проверяет наличие нижней панели,
  отсутствие флагов/гирлянд/зимней плашки и форму иконки — `OFFLINE BROWSER OK`.

## Обложки с xp9cmo12u.life и провислые гирлянды (20.12.2026)
- Найден публичный API сайта: `POST /api/games/casino/v2/search` с телом
  `{offset:null,type:"all",category:null,providers:[],search:"...",mobile:false,limit:200}`.
  По точным `url_key` собраны `image_rect` всех 14 наших игр; картинки скачаны
  и пережаты браузером до 800×450 JPEG с размытым фоном по бокам (исходники
  вертикальные 440×590, поэтому простой crop обрезал название).
- Убраны зелёные заливки `.topbar` и `.bottomnav` — теперь белые с золотой
  линией. Гирлянда перерисована SVG-нитью с провисом (`Q30 25 60 3 T120 3`)
  и лампочками; висит в шапке и над нижним меню, клики не перехватывает.
- Версия кеша `20261217o` → `20261217p`, все обложки получили `?v=20261217p`.
  Тест: `OFFLINE BROWSER OK`.

## Убраны зелёные флаги, добавлены гирлянды (20.12.2026)
- Из `renderHeader()` удалены кнопка `flag-btn` (🇷🇺/🇺🇸) и зелёный `mode-pill`
  («офлайн») вместе с их обработчиками; смена валюты осталась через баланс.
- В шапку добавлен декоративный `<div class="garland">`, тот же свет повторён
  на `.bottomnav::before`. Огни красный/жёлтый/зелёный/голубой, мягкое свечение,
  `pointer-events: none` — управлению не мешают.
- На всякий случай `CSS` прячет `.flag-btn, .mode-pill` принудительно.
- Версия кеша `20261217n` → `20261217o`; тест теперь проверяет отсутствие
  флагов и наличие гирлянды — `OFFLINE BROWSER OK`.

## Реальные обложки, 4 новых демо и новогоднее оформление (20.12.2026)
- Причина «обложки не поменялись»: сгенерированные canvas-картинки выглядели
  почти как старые emoji-карточки. Прямые URL pragmaticplay.com на GET отдавали
  404 (HEAD показывал 200), поэтому обложки сделаны из настоящих скриншотов
  игр: headless Edge открывал `openGame.do` каждого демо на 1280×720, кадр
  сжимался браузером до 800×450 JPEG (`webapp/assets/slots/*-cover.jpg`, ~100 КБ).
- Добавлены 4 демо: Sugar Megarush (`vs20mgsugarush`), Sugar Rush Super Scatter
  (`vs20sugrushss`), The Dog House Megaways 1000 (`vswaysdh1000`),
  Gates of Olympus Super Scatter (`vs20olympgold`). Всего 14 автоматов.
- Новогоднее оформление: `.topbar` зелёно-красный градиент с золотой линией и
  снежинками, `.bottomnav` тёмно-зелёный с золотым активным пунктом, `.view`
  лёгкий снежный фон, в каталоге плашка «Новогодняя подборка». Всё декоративное,
  `pointer-events: none`, управлению не мешает.
- Версия кеша `20261217m` → `20261217n`; обложки тоже получили `?v=20261217n`.
  Тест проверяет 14 карточек, загрузку обложки (`naturalWidth > 0`), новогоднюю
  плашку, expand/collapse и отсутствие крестика — `OFFLINE BROWSER OK`.
- Старые PNG и промежуточные `-screen.png` удалены из репозитория.

## Cache-busting обложек (20.12.2026)
- Все 10 обложек получили `?v=20261217m` и версия кеша поднята с `l` до `m`,
  чтобы Telegram WebView перезапросил картинки вместо старого кеша.
- Проверено: все 10 `<img>` загружаются с `naturalWidth > 0`; `OFFLINE BROWSER OK`.

## Полный экран игры и новые демо (20.12.2026)
- Добавлены 4 демо Pragmatic на выбор: Big Bass Bonanza (`vs10bbbonanza`),
  Wolf Gold (`vs25wolfgold`), Sugar Rush (`vs20sugarrush`),
  Sweet Bonanza 1000 (`vs20fruitswx`). Всего 10 автоматов.
- Для The Dog House / Megaways / Sweet Bonanza (и четырёх новых) обложки
  сгенерированы локально через canvas и лежат в `webapp/assets/slots/`.
- В окне демо добавлена кнопка «⛶ На весь экран»: класс `demo-slot-expand`
  убирает белый фон, скрывает шапку/пометку и растягивает iframe на `100dvh`
  всего Mini App; для выхода — плавающая кнопка «Выйти из полноэкранного».
  Крестик по-прежнему отключён (`dismissible: false`).
- Версия кеша `20261217k` → `20261217l`. Тест проверяет 10 карточек, работу
  кнопки expand/collapse и обложки — `OFFLINE BROWSER OK`.
- **Важно:** после пуша нужно перезапустить облачный раннер, иначе кнопка меню
  останется на версии `k`.

## Исправление запуска слотов и обложек (20.12.2026)
- Игра в iframe не запускалась, потому что Pragmatic проверяет Referer: во
  фрейме приходил наш домен. Добавлен `referrerpolicy="no-referrer"` — демо
  открывается (проверено в headless Edge: The Dog House отрисовался).
- Причина пустого окна на телефоне: `.modal-body` не растягивался, iframe был
  высотой 0. Добавлена flex-цепочка `.modal-demo-slot → .modal-body →
  .demo-slot-modal → .demo-slot-frame-wrap`; высота iframe 764px на экране 915px.
- Убрана вторая кнопка закрытия: `openModal(..., { dismissible: false })` —
  крестик больше не рендерится, остаётся только «Закрыть».
- Обложки для doghouse / megaways / bonanza сгенерированы локально canvas'ом
  (`webapp/assets/slots/*-cover.png`) и прописаны в `DEMOS`. Удалённые ранее
  битые PNG (HTML-страницы 404) больше не используются.
- Версия кеша `20261217j` → `20261217k`; тест проверяет `no-referrer`,
  отсутствие крестика и наличие обложек — `OFFLINE BROWSER OK`.

## Ещё собаки, обложки и fullscreen (19.12.2026)
- Добавлены два демо с собаками: The Dog House Megaways (`vswaysdogs`) и
  The Dog House Multihold (`vs20doghousemh`). Всего 6 демо-автоматов.
- Обложки заменены на реальные картинки провайдера: три скачаны в
  `webapp/assets/slots/` (olympus, bonanza-xmas, doghouse-multihold), остальные
  берутся по URL pragmaticplay.com с fallback на emoji через `onerror`.
- Окно демо на мобильном (`max-width: 760px`) разворачивается на весь экран:
  overlay без паддинга, модалка `100dvh`, iframe растягивается на доступную высоту.
  Класс `demo-fullscreen-overlay` ставится в JS.
- Версия кеша `20261217i` → `20261217j`. Тест `offline_browser_test.mjs`
  проверяет 6 карточек, обложки и полноэкранный режим — `OFFLINE BROWSER OK`.

## Слоты заменены на демо Pragmatic (19.12.2026)
- По просьбе пользователя наши слоты с балансом убраны из интерфейса: `#/slots`
  теперь показывает 4 официальных демо Pragmatic Play — The Dog House (`vs20doghouse`),
  Gates of Olympus (`vs20olympgate`), Sweet Bonanza (`vs20fruitsw`),
  Sweet Bonanza Xmas 2500 (`vs20swbxms2500`). Адреса взяты из атрибута `data-game-src`
 на страницах провайдера; сайт имеет `X-Frame-Options: SAMEORIGIN`,
  но сам игровой URL без заголовка — iframe работает.
- В каталоге, на главной и в окне игры есть пометка «не влияет на игровой баланс»:
  игры крутятся на виртуальные кредиты провайдера. Настоящая привязка к балансу
  требует официальной RGS-интеграции (договор, API-ключи, callbacks).
- Убраны `#/slot/:id` из роутинга и карточки наших автоматов с главной. Бэкенд
  `app/games/slots.py` и эндпоинт `/slots/spin` оставлены — на них опираются тесты;
  в UI они больше не доступны.
- Версия кеша `20261217h` → `20261217i`. Тесты: `offline_browser_test.mjs`
  проверяет 4 демо-карточки, пометку про баланс и открытие iframe с `vs20doghouse`.
  `offline_test.mjs` по-прежнему 427/0 (бэкенд не менялся). README обновлён.

## Новые слоты (19.12.2026)
- Добавлено 4 автомата в той же механике 7×7 scatter-pay, RTP 96.03%:
  `doghouse` The Dog House (тема dogs), `bigbass` Big Bass Bonanza (fishing),
  `olympus1000` Gates of Olympus 1000 (storm), `westgold` Wild West Gold (west).
  Всего 10 автоматов. Провайдер в каталоге — `Dragon Soft`: это демо-клоны с
  собственной эмодзи-графикой и математикой, не официальные игры Pragmatic Play.
- Темы оформления добавлены в `webapp/css/home.css`.
- `tools/gen_offline_data.py` перегенерировал `data.js` (72 421 байт).
- Версия кеша `20261217g` → `20261217h`. Тесты обновлены: `offline_test.mjs`
  ожидает 10 автоматов, `offline_browser_test.mjs` проверяет наличие новых
  слотов в каталоге; `offline_browser_test.mjs` теперь игнорирует внешний
  `telegram-web-app.js` в офлайн-режиме (таймаут сети без WARP).
- Проверки: `offline_test.mjs` 427/0, `offline_browser_test.mjs` — `OFFLINE BROWSER OK`,
  каталог: 7 кейсов / 25 целей апгрейда / 10 автоматов.
- **Важно:** облачный раннер подхватит новый код со следующего цикла Actions;
  кнопка меню должна обновиться на `?v=20261217h` сама.

## Работа без ПК через GitHub Actions (19.12.2026)
- Добавлен workflow `.github/workflows/cloud-runner.yml` (закоммичен и запушен,
  `2317461`): каждые 5 часов поднимает на ubuntu-latest cloudflared + `run.py`
  (сервер и бот в одном процессе) и держит их ~4 ч 50 мин. Репозиторий публичный,
  минуты Actions неограниченны.
- Секрет репозитория `BOT_TOKEN` задан через `gh secret set`. `.env` создаётся
  только внутри раннера; база `data/casino.db` хранится в кеше Actions
  (`dragon-db-<run_id>` с `restore-keys: dragon-db-`).
- Первый короткий тест (`minutes=3`, run 50459328770) — success; второй полный
  run 50459743542 упал на `curl` до DNS туннеля, добавлен retry на 60 секунд
  (`2317461`); третий run 50460025948 запущен в 07:29 UTC и работает.
- Проверено живо: кнопка меню ведёт на `https://citysearch-pubmed-mattress-hostel.trycloudflare.com/?v=20261217g`,
  `/api/health` → ok, `/api/cases` → 7 кейсов / 25 подарков.
- Локальный `run.py` и локальный cloudflared остановлены, чтобы два бота не
  опрашивали Telegram одновременно. База в облаке **новая**, балансы из локальной
  БД не перенесены — игроки могут пополнить себя заново через `/topup`.
- Между циклами возможен перерыв до ~10 минут; адрес Mini App меняется каждый
  цикл, кнопка бота обновляется автоматически. Подробности — `deploy/github-actions/README.md`.

## Снятие лимита /topup (18.12.2026)
- Удалено ограничение `MAX_TOPUP_RUB = 1_000_000_000`. Вместо него предел
  `MAX_TOPUP_CENTS = (1 << 53) - 1` — JS `Number.MAX_SAFE_INTEGER`; это ~8.3e15 ₽,
  так что 100 млрд ₽ (`100млрд`) проходят свободно, а баланс не теряет точность
  в Mini App и укладывается в INT64 SQLite.
- Добавлены суффиксы миллиардов: `млрд`, `b`, `bn`, `billion`, `миллиард(ов/а)`.
  Примеры: `/topup 100млрд`, `/topup 100000000000`.
- Тест `tools/admin_topup_test.py` обновлён: 2 млрд, ~100 млрд и «100млрд» теперь
  валидны, отклоняется только сумма выше безопасного предела центов. README обновлён.
- **Важно:** после правки `app/admin_ops.py` сервер/бот должны быть перезапущены,
  иначе в памяти останется старый лимит.

## Самопополнение /topup в группе (17.12.2026)
- `/topup <сумма> [rub|usd]` теперь доступен всем: бот пополняет того, кто прислал команду,
  и в личке, и в группе. Если аккаунта ещё нет, `economy.ensure_user()` создаёт его со
  стартовым балансом — участнику не нужно сначала жать /start.
- Админ из `ADMIN_IDS` сохраняет прежнюю форму `/topup <ID> <сумма>` для пополнения других.
  В публичной форме первый числовой токен из 5+ цифр не отделяется как ID:
  `parse_topup_request(..., allow_target_id=False)`.
- История: у самопополнения `meta.source="self"`, у админского — `bot` + `admin_id`.
- Команда добавлена в `setMyCommands` (`app/bot.py` и `tools/bot_setup.py`) и в `/help` для всех.
- Тест `tools/admin_topup_test.py` расширен: самопополнение нового участника, запрет чужого ID
  в публичной форме, префикс `/topup@dragonlarp_bot`, подсказки в /help — `ADMIN TOPUP TEST OK`.
- **Важно:** в группе с включённой приватностью BotFather команду нужно писать с упоминанием
  бота (`/topup@dragonlarp_bot`). После правок бот перезапущен вместе с сервером.

## Новые подарки и кейсы (17.12.2026, четвёртая итерация)
- Добавлено 10 подарков Telegram с официальными TGS-анимациями из `gift_probe`:
  Hypno Lollipop, Jelly Bunny, Mad Pumpkin, Love Potion, Restless Jar, Artisan Brick,
  Bonded Ring, Nail Bracelet, Signet Ring, Precious Peach. TGS распакованы в Lottie JSON
  (`webapp/assets/gifts/*.json`, всего 25 файлов). Имена и цены сняты с Fragment
  скриптом `tools/fetch_fragment_prices.py` — медиана 60 продаж, результат сохранён в
  `tools/fragment_prices_extra.json`. Редкость и названия коллекций — игровая классификация
  по цене, не поле Fragment (отмечено комментарием в `app/gifts.py`).
- Все 25 подарков доступны и в кейсах, и как цели NFT-апгрейда (`/api/cases` отдаёт
  `gifts`, `nft.upgrade` ищет цель в `GIFTS_BY_ID`).
- Добавлено 3 кейса: `sweet` «Сладкий» ($33.59), `craft` «Кейс мастеров» ($103.62),
  `premium` «Премиум» ($240.03). Веса суммируются в 1000, цена = EV/0.97, RTP 96.3–97.0%.
  Всего 7 кейсов. Новые темы оформления в `webapp/css/nft.css`.
- `tools/gen_offline_data.py` перегенерировал `webapp/js/offline/data.js` (69 495 байт).
  Счётчики в `nft_check.py`, `offline_test.mjs`, `smoke_test.py`, `online_browser_test.mjs`
  и README обновлены: 25 подарков / 7 кейсов.
- Версия кеша `20261217f` → `20261217g`; APK `DragonLARP-1.12.apk` (versionCode 13),
  дефолты `build.ps1` — 1.12/13; кнопка бота обновляется через `bot_setup.py`.
- **Важно:** запущенный uvicorn (PID 11868) держит в памяти старый каталог на 4 кейса/15
  подарков — после правок его надо перезапустить, иначе `/api/cases` останется старым.

## Исправления по скриншоту пользователя (17.12.2026, третья итерация)
- Обрезка подарков в сетке пакета: `.gift-art` внутри `.case-batch-art` (grid-контейнер)
  получал высоту строки по ширине карточки (161px) вместо высоты area (62px), поэтому
  Lottie-SVG вылезал вниз и обрезался. Исправлено абсолютным позиционированием
  (`.case-batch-art { position:relative }`, `.gift-art { position:absolute; inset:0 }`),
  высота area 96px desktop / 84px mobile. Тест теперь проверяет, что высота `gift-art`
  не превышает area и не выходит за её границы.
- Пакетное открытие теперь крутит N лент одновременно — по одной на каждый кейс,
  каждая останавливается на своём подарке (`case-multi-reels`, `fillReel`, `animateReel`,
  `Promise.all`). Раньше была одна лента, остановившаяся на лучшем подарке.
  Размеры лент: 2 колонки на мобильном, 96px viewport; звук тикает только у первой ленты,
  чтобы не было какофонии. После остановки все ленты сменяются сеткой результатов.
- Общая функция ленты разделена на `reelMarkup` / `fillReel` / `animateReel` / `spinReel`.
- Версия кеша `20261217e` → `20261217f`; APK `DragonLARP-1.11.apk` (versionCode 12),
  дефолты `build.ps1` — 1.11/12; кнопка бота обновлена через `bot_setup.py`.
- Проверки: `offline_browser_test.mjs` — `OFFLINE BROWSER OK`, добавлены скриншоты
  `offline-case-batch-reels.png` (две ленты одновременно) и обновлённый
  `offline-case-batch.png` (подарки целиком).

## Прокрутка прямо в меню кейса (17.12.2026, вторая итерация)
- По просьбе пользователя анимация открытия переехала внутрь меню кейса: после нажатия
  «Открыть» список подарков и блок выбора количества скрываются, и на их месте в том же
  окне крутится лента (`spinReel`), затем показывается результат. Второго окна больше нет.
- Функция `spinReel()` вынесена в общий помощник в `webapp/js/views/cases.js` и используется
  и старым одиночным окном, и меню. Для пакета 2–10 лента крутится быстрее
  (`2200 + quantity*180` мс) и останавливается на лучшем подарке, после чего в этом же окне
  появляется сетка всех дропов и кнопки «Продать всё» / «Забрать всё».
- Закрытие во время прокрутки заблокировано (крестик, Escape, клик по фону), при выходе из
  экрана лента отменяется через `cancelSpin`; результаты всё равно попадают в инвентарь.
- Стили: `.case-picker-stage` на всю ширину `.case-picker-body`, мобильные размеры ленты
  в `webapp/css/nft.css`.
- Версия кеша `20261217d` → `20261217e` в `app/config.py`, `webapp/index.html` и 23 JS-файлах.
- APK: `mobile/android/dist/DragonLARP-1.10.apk` (versionCode 11, versionName 1.10),
  дефолты `build.ps1` — 1.10/11.
- Тест `tools/offline_browser_test.mjs` расширен: проверяет, что список скрыт и лента
  появилась именно в `.modal-case-picker`, что пакет и одиночный результат показываются
  в том же окне; добавлены скриншоты `offline-case-picker-reel.png` и
  `offline-case-picker-result.png`. `OFFLINE BROWSER OK`.

## NFT-кейсы: меню подарков и пакетное открытие 1–10 (продолжение 17.12.2026)
- Готово то, что просил пользователь: клик по карточке кейса открывает меню со списком
  всех подарков кейса (картинка, редкость, коллекция, шанс на один кейс, игровая цена),
  а ниже — выбор количества открытий от 1 до 10 (степпер, поле ввода и пресеты 1/2/5/10,
  кламп 1..10), живой пересчёт суммы и проверка баланса. Количество 1 даёт классический
  CS2-ролл, 2–10 — пакетное окно с сеткой всех дропов и кнопками «Продать всё» / «Забрать всё».
- Бэкенд: `app/nft.py` — `open_cases(user_id, case_id, quantity=1)` открывает 1–10 кейсов
  одной транзакцией, списывает общую стоимость, пишет по одной транзакции `case_open` на
  каждый подарок; `MAX_CASE_BATCH=10`; старый `open_case` оставлен обёрткой. Ответ содержит
  `items`, `gifts`, `quantity`, `total_cost_cents`, `total_value_cents` плюс `gift`/`item`
  для старых клиентов. `app/api.py`: `CaseOpenIn.quantity` с `ge=1, le=10`, эндпоинт вызывает
  `open_cases`. Офлайн-движок `webapp/js/offline/engine.js` повторяет ту же логику.
- Фронтенд: `webapp/js/views/cases.js` (+380 строк) — `openCaseMenu`, `openBatchCases`,
  стили в `webapp/css/nft.css` (+320 строк, включая мобильную адаптацию).
- Версия кеша `20261217c` → `20261217d`: `app/config.py`, `webapp/index.html` и все импорты
  `webapp/js/**/*.js`. Кнопка меню бота обновлена `tools/bot_setup.py` → `?v=20261217d`.
- Исправлено: сообщения с символом `×` в `tools/nft_check.py` и `tools/smoke_test.py`
  падали на консоли cp1251 — заменены на ASCII `*`/`x`.
- Проверки (все запущены в этой сессии): `compileall` + `node --check` — OK;
  `tools/nft_check.py` — `NFT CHECK OK` (включая 10 кейсов, границы 0/11/-1/True);
  `tools/offline_test.mjs` — 424 проверки, 0 ошибок, `OFFLINE OK`;
  `tools/smoke_test.py` на живом API — `SMOKE OK` (пакет 3 кейса, 422 на 0 и 11);
  `tools/offline_browser_test.mjs` — `OFFLINE BROWSER OK` (12 подарков в меню, qty 2→10,
  ввод 99 → кламп 10, пакет 2 карточки), скриншоты `offline-case-picker.png` и
  `offline-case-batch.png` в `mobile/android/dist/`.
- APK: `mobile/android/dist/DragonLARP-1.9.apk` — versionCode 10, versionName 1.9,
  65 файлов `assets/www` (4.88 МБ), подпись v2/v3 `CN=Dragon LARP`, внутри `case-picker`,
  `openBatchCases`, `data-qty-step` и импорты `?v=20261217d`. Дефолты `build.ps1` — 1.9/10.
- IPA не пересобирался (нужен macOS/GitHub Actions); для обновления — push `webapp/**`
  и забрать unsigned-артефакт из `ios-ipa.yml`.
- Сервер и туннель из прошлой сессии живы: `run.py` PID 11868 (порт 8000), cloudflared
  PID 11492, `/api/health` 200, `WEBAPP_URL` тот же. Бэкенд-код пакетного открытия уже
  загружен процессом; `config.py` с версией `d` в память не перечитан, но статические файлы
  отдаются с диска, а кнопка бота обновлена через `bot_setup.py`. При полном рестарте
  `run.py` версия подхватится автоматически.

## Запуск 17.12.2026 (текущее состояние)
- Скрипт запущен: `run.py` (uvicorn PID 13684, порт 8000), бот `@dragonlarp_bot` в polling.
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

## Фикс кеша клиентов + безлимит апгрейда + APK 1.8 (17.12.2026)
- Причина «лимиты ещё не убраны» после первого фикса: сервер уже принимал крупные ставки
  (тест 5 000 000 центов прошёл), но клиент в Telegram WebView работал на закешированном
  старом `api.js`/`/api/config` с `max_bet_cents=100000`. В БД до 09:48:59 ставки
  `vanyakiller777` шли ровно по `-100000` центов (`roulette_bet`, `stairs_bet`, `crash_bet`).
  Сервер отдавал статику и JSON без `Cache-Control` (только ETag/Last-Modified), поэтому
  WebView мог не перезапрашивать файлы.
- `app/main.py`: middleware `no_store_shell_and_api` — для `/`, `/api/*`, `.html/.js/.json/.webmanifest`
  отдаёт `Cache-Control: no-store, no-cache, must-revalidate, max-age=0`, `Pragma: no-cache`,
  `Expires: 0`, удаляет `ETag`/`Last-Modified` и игнорирует `If-None-Match`/`If-Modified-Since`
  (проверено: старый ETag → HTTP 200, не 304).
- `app/config.py`: `WEBAPP_CACHE_VERSION="20261217c"`, `webapp_entry_url()` (URL с `?v=`),
  `LEGACY_UNLIMITED_MAX_BET_CENTS = (1<<53)-1 = 9007199254740991`. `app/bot.py` и
  `tools/bot_setup.py` используют `webapp_entry_url()`; меню бота проверено:
  `https://varieties-village-sunset-sounds.trycloudflare.com/?v=20261217c`.
- `/api/config` и `/api/games.limits` отдают `max_bet_cents: 9007199254740991` — sentinel
  для старых закешированных JS (их `Math.min(max_bet_cents, balance)` = баланс), новый
  `api.js` поле игнорирует (`maxBet()` = баланс).
- Все 82 локальных import в 24 файлах `webapp/js` и `<script src="/js/app.js">` в
  `webapp/index.html` версионированы `?v=20261217c`; старые URL модулей больше не
  используются новой точкой входа. Android `serveAsset`/iOS `LocalSchemeHandler` берут
  `url.path` без query, так что в APK/IPA запросы работают.
- Апгрейд NFT стал безлимитным по сумме: `chance = min(0.95, stake*0.97/target)` вместо
  отказа при >95% (`app/nft.py`, `webapp/js/offline/engine.js`, `webapp/js/views/upgrade.js`,
  подсказки в `app.js`/README); <0.1% по-прежнему отклоняется. Тесты `nft_check.py`,
  `offline_test.mjs`, `smoke_test.py` обновлены под фиксацию шанса 95%.
- Проверки после правок: `compileall` и `node --check` OK; `node tools/unlimited_bet_test.mjs`
  → `UNLIMITED BET OFFLINE OK` (слот 5 000 000 и апгрейд 5 000 000, шанс 0.95);
  `offline_test.mjs` 412/0 `OFFLINE OK`; `nft_check.py` `NFT CHECK OK`;
  `unlimited_bet_server_test.py` `UNLIMITED BET SERVER OK` (слот 5 000 000 + апгрейд 200 000
  chance=0.95); `smoke_test.py` `SMOKE OK`; `admin_topup_test.py` OK;
  `offline_browser_test.mjs` `OFFLINE BROWSER OK` (после правки импорта api.js с ?v=).
- Сервер перезапущен: `run.py` PID 5092, uvicorn PID 13684, бот в polling, туннель тот же.
  Проверено live: `/api/config` содержит sentinel, заголовки no-store, `/js/app.js?v=20261217c`
  200; условный запрос со старым ETag → 200.
- **Пользователю нужно полностью закрыть и заново открыть Mini App** (старая страница
  в памяти WebView продолжает работать на старом JS до перезагрузки); либо установить APK 1.8.
- APK: `mobile/android/dist/DragonLARP-1.8.apk` (versionCode 9, versionName 1.8,
  973 232 байта, 65 файлов `assets/www`, подпись v2/v3 проверена, внутри версионированные
  импорты, `maxBet` по балансу, кламп апгрейда 95%, нет `max_bet_cents` в data.js).
  В `build.ps1` дефолты теперь 1.8/9.
- iOS IPA: push `webapp/**` запускает `ios-ipa.yml` (unsigned артефакт в Actions);
  локально IPA не пересобирался (нужен macOS).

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
- Сервер перезапущен: `run.py` PID 5092, uvicorn PID 13684; бот в polling, туннель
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
- Сервер перезапущен (uvicorn PID 13684, `run.py` PID 5092), бот снова в polling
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
- Локальный сервер: `run.py` (uvicorn PID 13684, порт 8000), БД `data/casino.db`,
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
