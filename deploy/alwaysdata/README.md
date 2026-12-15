# alwaysdata free: Linux, ASGI и WebSocket

Это запасной бесплатный вариант, если у тебя есть карта для **нулевой**
верификации (alwaysdata списывает 0, но требует валидную карту при регистрации).
Плюс по сравнению с Serv00: Linux x64, обычные wheel-пакеты, не нужно собирать
`pydantic-core` из Rust и не нужен отдельный порт/Proxy — alwaysdata сам
запускает uvicorn и проксирует HTTPS/WebSocket.

Тариф Free: 1 ГБ SSD, 256 МБ RAM, ¼ CPU, бесплатный адрес
`LOGIN.alwaysdata.net`, Let's Encrypt, SSH. Один сайт и SQLite — достаточно.

## 1. Регистрация

1. <https://www.alwaysdata.com/en/register/?p=2012>
2. E-mail, пароль, согласие с privacy policy.
3. Валидация карты: кнопка **Validate my card**, 0 списаний. Без неё форма не
   отправится.
4. Создай аккаунт с логином, например `dragonlarp` → адрес
   `dragonlarp.alwaysdata.net`.

## 2. Загрузка

На Windows собери архив тем же скриптом (он не кладёт в архив `.env`, `.venv`,
SQLite и кэш):

```powershell
powershell -ExecutionPolicy Bypass -File "C:\Users\123.DESKTOP-ACGO5HG\Documents\Проект по умолчанию\dragon_casino\deploy\serv00\pack.ps1"
scp .\dragon_casino-serv00.tar.gz LOGIN@ssh-LOGIN.alwaysdata.net:~/
```

На сервере:

```sh
cd ~
tar -xzf dragon_casino-serv00.tar.gz
cd dragon_casino
```

SSH-хост: `ssh-LOGIN.alwaysdata.net`, логин — имя аккаунта. Пароль или ключ —
из панели **Remote access > SSH/SFTP**.

## 3. Python и зависимости

```sh
cd ~/dragon_casino
PYTHON_VERSION=3.13 python -m venv .venv
. .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements.txt
python -c "import app.main; print('app import ok')"
```

Здесь используется обычный `requirements.txt` с `uvicorn[standard]`: на Linux
есть готовые wheel для `uvloop`, `httptools`, `pydantic-core`, компиляция не
нужна.

## 4. `.env`

```sh
cp deploy/serv00/env.example .env
chmod 600 .env
nano .env
```

Заполни:

```ini
BOT_TOKEN=<токен>
WEBAPP_URL=https://LOGIN.alwaysdata.net
DOMAIN=LOGIN.alwaysdata.net
DEV_MODE=0
SECRET_KEY=<openssl rand -hex 32>
DATABASE_PATH=data/casino.db
```

`APP_PORT`/`HOST`/`PORT` для сайта alwaysdata не нужны: он сам подставляет
`$IP` и `$PORT` в команду.

Создай каталоги:

```sh
mkdir -p data backups
```

## 5. Сайт

В панели: **Web > Sites > Add a site**.

- **Addresses**: `LOGIN.alwaysdata.net`
- **Type**: **User program**
- **Command**:

```sh
/home/LOGIN/dragon_casino/.venv/bin/uvicorn app.main:app --host $IP --port $PORT --proxy-headers --forwarded-allow-ips=*
```

- **Working directory**: `/home/LOGIN/dragon_casino`
- **Environment**: можно оставить пустым, `.env` читает само приложение.
- **Advanced / Idle time**: `0` — чтобы alwaysdata не останавливал процесс в
  простое. Это важно для polling бота и Crash-цикла.
- **SSL**: включи **Force HTTPS** / редирект на HTTPS. Сертификат Let's Encrypt
  alwaysdata выпускает автоматически.

Один сайт обслуживает и статику, и API, и WebSocket: `app.main` монтирует
`webapp/` на `/`, поэтому отдельный Static files сайт не нужен.

Проверка:

```sh
curl -fsS https://LOGIN.alwaysdata.net/api/health
# {"status":"ok"}
```

`curl` можно запустить и с Windows. Если сайт не стартует, смотри
`/home/LOGIN/admin/logs/sites/` и `.../uwsgi/` (в панели Logs — 📄).

## 6. Бот

Останови локальный polling (иначе `409 Conflict`), затем:

```sh
cd ~/dragon_casino
.venv/bin/python tools/bot_setup.py
```

Ожидается `BOT SETUP OK`. В Telegram закрой старое Mini App, открой
`@dragonlarp_bot` → `/start` → кнопка «Играть».

Проверка входа:

```sh
.venv/bin/python - <<'PY'
import sqlite3
con = sqlite3.connect("data/casino.db")
for row in con.execute("select id, username, balance_cents, last_seen from users order by last_seen desc limit 5"):
    print(row)
PY
```

## 7. Обновление, логи, бэкап

Обновление: загрузи архив, распакуй, при изменении зависимостей
`pip install -r requirements.txt`, затем перезапусти сайт в панели
**Web > Sites > Restart** (или кнопкой перезапуска).

Бэкап:

```sh
sh deploy/serv00/backup.sh
```

Скрипт использует `.venv/bin/python` и `sqlite3.backup()`, поэтому подходит и
здесь. Расписание можно повесить на cron alwaysdata (**Advanced > Scheduled
tasks**) или запускать вручную.

## 8. Ограничения

- 256 МБ RAM — приложению хватает, но не запускай второй экземпляр.
- 1 ГБ диска — проект ~20 МБ, venv ~200 МБ, бэкапы небольшие.
- Тариф «для личных нужд»; публичный проект может не соответствовать условиям.
- Валидация карты обязательна. Если карты нет — используй Serv00
  (`deploy/serv00/README.md`).
