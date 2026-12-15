# Serv00: бесплатный постоянный хостинг без карты

Это инструкция для варианта **без VPS, без Docker и без банковской карты**.
Serv00 даёт бесплатный аккаунт на FreeBSD: 3 ГБ диска, 512 МБ RAM, 15 процессов,
3 TCP-порта, SSH, бесплатный поддомен `LOGIN.serv00.net` и Let's Encrypt.
Приложение остаётся на Python/FastAPI; переписывать его не нужно.

Что уже подготовлено в `deploy/serv00/`:

| Файл | Назначение |
|---|---|
| `requirements-serv00.txt` | зависимости без `uvicorn[standard]`; WebSocket через `websockets` |
| `env.example` | шаблон `.env` для Serv00 |
| `install.sh` | venv, Rust через mise, `maturin`, сборка `pydantic-core`, установка зависимостей |
| `preflight.sh` | диагностика окружения перед установкой, ничего не меняет |
| `start.sh` | запуск uvicorn на `127.0.0.1:APP_PORT`, защита от дублей |
| `watchdog.sh` | проверка процесса и `/api/health` раз в минуту, перезапуск после 3 отказов |
| `stop.sh` | остановка только этого uvicorn |
| `backup.sh` | безопасный бэкап SQLite через `sqlite3.backup()` |
| `crontab.example` | сторож каждую минуту, `@reboot`, ежедневный бэкап |
| `pack.ps1` | архив для `scp` без `.env`, `.venv`, `data/` и кэша |

> **Статус:** аккаунта Serv00 у меня нет, поэтому скрипты не запускались на
> FreeBSD. Проверены: синтаксис всех `.sh`, сборка и состав архива, резолв
> `requirements-serv00.txt`, команда запуска uvicorn с флагами из `start.sh`,
> вопрос формы регистрации и документация Serv00 по Proxy/SSL. Главный
> непроверенный риск — сборка `pydantic-core` при 512 МБ RAM; возможные точки
> отказа перечислены в конце.

---

## 0. Что важно знать заранее

- Регистрация **ручная**, обычно от нескольких часов до 72 часов. Карта не нужна.
- Один аккаунт на человека. Аккаунт удаляют после **90 дней** без входа в панель
  или SSH. Это не автоматически «пока приложение работает» — надо заходить самому.
- 512 МБ RAM. Этого хватает приложению, но сборка `pydantic-core` из исходников
  (Rust) — самый тяжёлый момент. Скрипт собирает в один поток.
- 3 ГБ диска, 15 процессов. Uvicorn запускается одним процессом, без workers.
- Бесплатный поддомен — `LOGIN.serv00.net`. Настоящий домен бесплатно не выдают;
  варианты бесплатных поддоменов — в конце.
- Serv00 запрещает proxy/VPN/tunneling-софт и случайные имена бинарников.
  Штатный **Proxy-сайт** на свой же uvicorn — это их поддерживаемый способ
  хостинга, а не публичный прокси для чужого трафика. Правила:
  <https://www.serv00.com/terms-of-service>.

---

## 1. Регистрация

1. Открой <https://www.serv00.com/register-account/>.
2. Заполни имя, фамилию, username (например, `dragonlarp`), e-mail, страну.
3. Вопрос формы: **«What is the name of the hosting service whose free version
   is serv00.com?»**. По тексту страницы бесплатный serv00 — это версия
   **hostUNO**, поэтому ответ — `hostuno` (если форма не примет, попробуй
   `hostuno.com`). Это единственное место, где я не могу проверить ответ за тебя.
4. Поставь галочку Terms of Service. Маркетинговую рассылку можно не ставить.
5. Пройди reCAPTCHA и отправь. Появится «awaiting manual review» — жди письмо.
6. В письме будут: сервер `sN.serv00.com`, логин, пароль, адрес панели
   `panelN.serv00.com`. Сохрани их.

Если username занят, возьми `dragonlarp1` — тогда и поддомен будет
`dragonlarp1.serv00.net`; далее везде заменяй `LOGIN` на свой.

---

## 2. Панель и порт

1. Войди в `https://panelN.serv00.com`.
2. Найди **Binexec** и включи его — без этого venv/свои бинарники могут не
   запускаться.
3. **Port Reservation** → `+ Add port` → тип **TCP**, порт **30000**
   (если занят — 30001, тогда поменяй `APP_PORT` в `.env` и цель Proxy-сайта).
4. Проверь SSH:

```powershell
ssh LOGIN@sN.serv00.com
```

Пароль — из письма. При первом входе подтверди fingerprint. Дальше команды
выполняются на сервере, если не сказано иное.

Проверь Python и Rust-инструменты:

```sh
python3.13 --version || python3.11 --version
command -v virtualenv
command -v mise
command -v flock
```

`mise` должен быть установлен глобально (так написано в документации Serv00).
Если `mise` нет, установи Rust вручную по <https://docs.serv00.com/Mise/#rust>.

---

## 3. Загрузка проекта

На **Windows**, из любого места (скрипт сам найдёт корень проекта):

```powershell
powershell -ExecutionPolicy Bypass -File "C:\Users\123.DESKTOP-ACGO5HG\Documents\Проект по умолчанию\dragon_casino\deploy\serv00\pack.ps1"
```

Скрипт создаст рядом с папкой проекта `dragon_casino-serv00.tar.gz` и проверит,
что в архив не попали `.env`, `.venv`, `data/casino.db`, `__pycache__`.
Затем:

```powershell
scp .\dragon_casino-serv00.tar.gz LOGIN@sN.serv00.com:~/
```

На сервере:

```sh
cd ~
tar -xzf dragon_casino-serv00.tar.gz
cd dragon_casino
```

Если папка уже существует при обновлении — tar перезапишет код, но не тронет
`.env`, `data/` и `backups/` (они исключены или лежат отдельно).

---

## 4. `.env`

```sh
cd ~/dragon_casino
cp deploy/serv00/env.example .env
chmod 600 .env
nano .env
```

Заполни:

```ini
BOT_TOKEN=<токен из локального .env>
WEBAPP_URL=https://LOGIN.serv00.net
DOMAIN=LOGIN.serv00.net
DEV_MODE=0
APP_PORT=30000
HOST=127.0.0.1
PORT=30000
DATABASE_PATH=data/casino.db
SECRET_KEY=<openssl rand -hex 32>
USD_RUB_RATE=90
START_BALANCE_CENTS=500
```

`WEBAPP_URL` — **строго HTTPS, без слэша на конце**. Если оставить
`http://` или временный `trycloudflare.com`, кнопка Telegram не будет работать
после перезапуска туннеля.

Сгенерировать секрет:

```sh
openssl rand -hex 32
```

или:

```sh
python3.13 -c "import secrets; print(secrets.token_hex(32))"
```

Токен бота не выводи в чат и не коммить. `.env` уже с правами `600`.

---

## 5. Установка зависимостей

Сначала посмотри, что вообще есть на аккаунте (скрипт только читает):

```sh
cd ~/dragon_casino
sh deploy/serv00/preflight.sh
```

Он покажет версии Python, наличие `virtualenv`, `mise`, `cargo`, `flock`,
`cpuset`, `fetch`, свободное место и текущие значения `.env`. Если `mise` или
`virtualenv` нет — установка ниже остановится с понятным сообщением.

```sh
cd ~/dragon_casino
sh deploy/serv00/install.sh
```

Что делает скрипт:

- создаёт `~/.tmp` и выставляет `TMPDIR` (рекомендация Serv00), каталоги
  `data`, `logs`, `backups`;
- создаёт `.venv` через `virtualenv` (fallback — `python -m venv`);
- если нет `cargo` — ставит `rust@stable` через `mise` и активирует его;
- собирает `maturin` (build-зависимость `pydantic-core`) под `cpuset -l 0`:
  без этого сборка падает по лимиту процессов — известная проблема Serv00
  (тема 565 на forum.serv00.com). Колесо `maturin` кэшируется и переиспользуется;
- собирает `pydantic-core` с `CARGO_BUILD_JOBS=1`, без LTO и debuginfo,
  чтобы уложиться в 512 МБ RAM;
- отключает C-расширения `aiohttp`/`multidict`/`yarl`/`frozenlist` (на FreeBSD
  они не обязательны);
- ставит `fastapi`, `uvicorn`, `websockets`, `aiogram`, `aiosqlite`,
  `python-dotenv`;
- проверяет импорты, печатает версии и делает `import app.main`.

Сборка `pydantic-core` может занять **10–25 минут**. Это нормально: на FreeBSD
нет готового wheel, Rust компилирует его на месте. `websockets` и остальные
чистые Python-пакеты ставятся готовым `py3-none-any` колесом. Чтобы SSH-обрыв не убил
сборку, запускай её через `nohup` и смотри лог:

```sh
cd ~/dragon_casino
nohup sh deploy/serv00/install.sh > logs/install.log 2>&1 &
tail -f logs/install.log
```

Если скрипт упал — см. «Диагностика» ниже. Не запускай одновременно несколько
`pip install`: 15 процессов и 512 МБ RAM легко исчерпать. Повторный запуск
безопасен: уже собранные колёса берутся из кэша `pip`, но прерванная сборка
`pydantic-core` начинается заново.

---

## 6. Первый запуск и локальная проверка

```sh
cd ~/dragon_casino
sh deploy/serv00/start.sh
tail -n 80 logs/server.log
```

Проверка на самом сервере (до сайта и HTTPS):

```sh
fetch -qo - http://127.0.0.1:30000/api/health
```

Ожидается:

```json
{"status":"ok"}
```

Если `fetch` нет:

```sh
.venv/bin/python -c "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:30000/api/health', timeout=5).read().decode())"
```

В логе должно быть `Dragon LARP готов: https://LOGIN.serv00.net`. Если написано
`BOT_TOKEN не задан` — `.env` не подхватился или токен пуст.

Остановить/запустить вручную:

```sh
sh deploy/serv00/stop.sh
sh deploy/serv00/start.sh
```

---

## 7. Proxy-сайт и HTTPS

Приложению нужен публичный HTTPS-адрес. Uvicorn слушает только `127.0.0.1`,
наружу его отдаёт Proxy-сайт Serv00 (он поддерживает WebSocket).

### Вариант A: панель (рекомендую)

1. **WWW websites** → `LOGIN.serv00.net` → `Details`.
2. Если тип сайта PHP/статический — поменяй на **Proxy**. В качестве цели выбери
   свой сервер Serv00 и зарезервированный порт `30000` (это тот же порт, что
   `APP_PORT`). Опцию **HTTPS** у цели **не включай**: uvicorn слушает обычный
   HTTP на `127.0.0.1`.
3. Если смена типа недоступна: удали **сайт** (не домен!) и добавь заново:
   `+ Add new website` → advanced settings → domain `LOGIN.serv00.net` →
   type **Proxy** → сервер и порт `30000`.
4. Включи **Force SSL** (редирект на HTTPS) отдельно в деталях сайта.
5. Если есть настройка кэша — выключи её для этого сайта, чтобы не кэшировать
   API и WebSocket.

### Вариант B: CLI

```sh
devil www del LOGIN.serv00.net
devil www add LOGIN.serv00.net proxy localhost 30000
devil www options LOGIN.serv00.net sslonly on
devil www options LOGIN.serv00.net cache off
```

Синтаксис `devil www add DOMAIN proxy localhost PORT` — из документации Serv00
(`docs.serv00.com/WWW`, раздел «Examples»), там же указано, что Proxy-страница
поддерживает WebSocket. `devil www del` удаляет конфигурацию сайта, а не
DNS-домен. Если не уверен — делай через панель.

Проверь, что приложение доступно именно по тому адресу, который увидит прокси:

```sh
fetch -qo - http://localhost:30000/api/health
```

Если `127.0.0.1` отвечает, а `localhost` нет — значит `localhost` резолвится
в `::1`. В этом случае укажи целью прокси `127.0.0.1`: в панели, если поле цели
доступно для ввода, или командой `devil www add LOGIN.serv00.net proxy
127.0.0.1 30000`. Привязку uvicorn менять не нужно — он слушает только loopback.

### Сертификат Let's Encrypt

Панель: **SSL** → **WWW websites** → `Manage` → `+ Add certificate` →
**Generate Let's Encrypt certificate** → домен `LOGIN.serv00.net`. Подожди
1–5 минут.

CLI (если знаешь web-IP сервера):

```sh
devil ssl www list
devil ssl www add <WEB_IP> le LOGIN.serv00.net
```

Проверка:

```sh
fetch -qo - https://LOGIN.serv00.net/api/health
```

Если сертификат ещё не выпущен, `https://` будет с ошибкой — это нормально до
окончания выпуска. Let's Encrypt проверяет A-запись; бесплатный поддомен
`LOGIN.serv00.net` уже указывает на сервер Serv00. Если выпуск не проходит,
подожди 5–10 минут и нажми Generate ещё раз; если не помогает — форум Serv00.

### WebSocket

После HTTPS открой в браузере консоль на `https://LOGIN.serv00.net` и проверь:

```js
const ws = new WebSocket("wss://LOGIN.serv00.net/api/ws/crash");
ws.onopen = () => console.log("ws open");
ws.onmessage = (e) => console.log(e.data);
ws.onclose = (e) => console.log("ws close", e.code, e.reason);
```

Если соединение открывается и закрывается с кодом `1008` — это отказ авторизации
(нет токена), а не проблема прокси. Если `502`/обрыв сразу — проверь, что
uvicorn жив и Proxy-сайт смотрит на тот же порт.

---

## 8. Бот и Telegram

**Сначала останови локальный сервер**, иначе два процесса будут одновременно
делать `getUpdates` одним токеном и Telegram вернёт `409 Conflict`:

```powershell
Get-Process python,cloudflared -ErrorAction SilentlyContinue | Select-Object Id,ProcessName,Path
# Останови только процессы Dragon LARP / cloudflared, например:
# Stop-Process -Id 8848 -Force
# Stop-Process -Id 7852 -Force
```

На сервере:

```sh
cd ~/dragon_casino
.venv/bin/python tools/bot_setup.py
```

Ожидается `BOT SETUP OK`. Скрипт ставит имя, описания, команды, аватар и кнопку
меню `web_app` на `https://LOGIN.serv00.net`.

В Telegram:

1. Закрой старое Mini App (свайп вниз/крестик), чтобы не открылся закэшированный
   старый адрес.
2. Открой `@dragonlarp_bot`.
3. `/start` → «🐉 Открыть Dragon LARP» или кнопка меню «Играть».
4. Проверь главную, баланс, кейс с анимацией, Stairs, Crash.

Проверка входа по БД на сервере:

```sh
cd ~/dragon_casino
.venv/bin/python - <<'PY'
import datetime
import sqlite3

con = sqlite3.connect("data/casino.db")
con.row_factory = sqlite3.Row
for row in con.execute(
    "select id, username, first_name, balance_cents, last_seen "
    "from users order by last_seen desc limit 5"
):
    print(dict(row), datetime.datetime.fromtimestamp(row["last_seen"]))
PY
```

Твой Telegram ID должен появиться с сегодняшним `last_seen`.

---

## 9. Cron: сторож и бэкап

```sh
crontab -e
```

Вставь содержимое `deploy/serv00/crontab.example` (пути через `$HOME`, менять
ничего не нужно, если проект лежит в `~/dragon_casino`). Проверь:

```sh
crontab -l
command -v flock
```

Если `flock` не в `/usr/local/bin/flock`, поправь путь в crontab на фактический.
`@reboot` плюс сторож каждую минуту: `watchdog.sh` проверяет, что процесс жив
и `/api/health` отвечает. Если процесс упал — поднимает сразу; если процесс жив,
но health не отвечает 3 минуты подряд — перезапускает uvicorn. Состояние
счётчика лежит в `logs/health.fails`.

Бэкап вручную:

```sh
sh deploy/serv00/backup.sh
ls -lh backups/
```

Скачать на Windows:

```powershell
scp LOGIN@sN.serv00.com:~/dragon_casino/backups/casino-*.db .\backups\
```

`backup.sh` использует `sqlite3.Connection.backup()`, а не `cp`, поэтому копия
консистентна даже при работающем приложении. Хранится 14 дней.

---

## 10. Обновление кода

На Windows:

```powershell
powershell -ExecutionPolicy Bypass -File .\dragon_casino\deploy\serv00\pack.ps1
scp .\dragon_casino-serv00.tar.gz LOGIN@sN.serv00.com:~/
```

На сервере:

```sh
cd ~
tar -xzf dragon_casino-serv00.tar.gz
cd dragon_casino
sh deploy/serv00/stop.sh
sh deploy/serv00/install.sh   # если менялись requirements
sh deploy/serv00/start.sh
```

Архив не содержит `.env` и каталог `data/`, поэтому настройки и балансы
сохраняются.

---

## 11. Логи и диагностика

```sh
cd ~/dragon_casino
tail -n 100 logs/server.log
tail -n 100 logs/watchdog.log
```

Типовые проблемы:

| Симптом | Причина и что делать |
|---|---|
| `502` на сайте | uvicorn не запущен или порт не совпадает. `sh deploy/serv00/start.sh`, `tail logs/server.log`, проверь `APP_PORT` и цель Proxy. |
| `409 Conflict` в логе бота | Где-то ещё работает polling с этим токеном (локальный ПК, второй сервер). Останови лишний процесс. |
| Бот не открывает WebApp | `WEBAPP_URL` не HTTPS, не совпадает с фактическим доменом или сертификат ещё не выпущен. Проверь `/api/health` по HTTPS. |
| `pydantic-core` не собирается | Нет Rust или мало RAM. `cargo --version`; `mise env -s bash rust@stable`; повтори `install.sh`. Сборка идёт в один поток. |
| `Failed building wheel for maturin` | Лимит процессов Serv00. Скрипт уже собирает maturin через `cpuset -l 0`; если всё равно упало — `cpuset -l 0 .venv/bin/python -m pip install maturin`, затем снова `install.sh`. |
| `watchdog.log`: `health check failed` 3 раза | uvicorn жив, но не отвечает. Смотри `server.log`; сторож уже перезапустил процесс. Если повторяется — проверь RAM (`ps aux`), не запущен ли второй экземпляр. |
| Сборка убита по памяти | 512 МБ может не хватить именно на Rust. Закрой лишние SSH-сессии, повтори; если снова OOM — Serv00 не подходит для этой связки, переходи на alwaysdata (карта) или другой хостинг. |
| WebSocket не работает | Проверь `--ws auto` (uvicorn берёт `websockets-sansio`), что Proxy-сайт смотрит на uvicorn и что HTTPS уже выпущен. |
| Приложение висит на загрузке | Открой `/api/health`; проверь `logs/server.log`; закрой/открой Mini App. Шрифты и Lottie локальные, внешних блокирующих запросов нет. |
| Аккаунт Serv00 удалён | 90 дней без входа. Заходи в панель/SSH хотя бы раз в 2 месяца. |

Перезапуск сайта в панели (`devil www restart LOGIN.serv00.net`) перезапускает
только прокси, **не** uvicorn. Для приложения — `stop.sh` + `start.sh`.

---

## 12. Домен и «настоящий» адрес

- `https://LOGIN.serv00.net` — бесплатно, HTTPS, живёт пока жив аккаунт.
- Настоящий домен (`dragon-larp.com` и т.п.) бесплатно не выдают: регистратор
  берёт деньги за продление. Бесплатные поддомены, которые можно направить на
  Serv00: `*.is-a.dev` (через GitHub PR), DuckDNS, `eu.org` (ручная модерация).
  Они требуют DNS-настройки и отдельного выпуска Let's Encrypt; для первого
  запуска оставь `LOGIN.serv00.net`.
- Временный `*.trycloudflare.com` для постоянной работы не годится: он живёт,
  пока запущен `cloudflared` на твоём ПК, и меняется после перезапуска.

---

## 13. Почему не другие бесплатные варианты

| Вариант | Что мешает |
|---|---|
| **alwaysdata free** | Отличный Linux-хостинг с ASGI/WebSocket, но при регистрации требует **валидацию карты** (0 списаний). Если карта есть — это более простой путь, см. `deploy/alwaysdata/README.md`. |
| **Render free** | Засыпает через 15 минут, файловая система эфемерная (SQLite теряется), free Postgres живёт 30 дней. Для казино с балансами не подходит. |
| **Back4app Containers free** | 256 МБ, beta, нет постоянного диска; SQLite теряется при редеплое. |
| **Cloudflare Workers + D1/DO** | Бесплатно и постоянно, но бэкенд надо переписывать на TypeScript. |
| **Hugging Face Docker Spaces** | Docker/Gradio теперь требуют платный план. |
| **Koyeb / Northflank** | Бесплатный compute требует карту. |
| **PythonAnywhere free** | Нет WebSocket и постоянного процесса для polling; пришлось бы переделывать Crash и бота. |

Serv00 выбран потому, что это единственный известный бесплатный вариант **без
карты**, который даёт постоянный процесс, SQLite на диске, TCP-порт, Proxy с
WebSocket, SSH и бесплатный HTTPS-поддомен, не требуя переписывать проект.

---

## 14. Что не проверено

- Аккаунт Serv00 не создавался, `install.sh` на FreeBSD не запускался.
- Сборка `pydantic-core` на FreeBSD 14 / 512 МБ RAM не измерялась; это главный
  технический риск. Скрипт снижает потребление (`-j1`, без LTO), но не
  гарантирует, что памяти хватит.
- Выпуск Let's Encrypt для `LOGIN.serv00.net` и WebSocket через Proxy-сайт
  описаны по документации Serv00, но на живом аккаунте не проверялись.
- После первого запуска пришли вывод `install.sh`, `logs/server.log` и
  `https://LOGIN.serv00.net/api/health` — тогда исправлю фактические ошибки,
  а не предположения.
