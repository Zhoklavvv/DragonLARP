# Продакшен: VPS + свой домен

Приложение — один процесс FastAPI с SQLite, ботом и WebSocket. Ему нужен
постоянный сервер и HTTPS-домен; после переезда компьютер с Windows больше не
участвует. В комплекте — `Dockerfile`, `docker-compose.yml` и Caddy, который
сам получает сертификат Let's Encrypt.

> **Без VPS и без денег:** этот документ — платный путь (VPS + домен). Бесплатные
> варианты с постоянным HTTPS-поддоменом лежат рядом:
> - `deploy/serv00/README.md` — FreeBSD-хостинг без карты, постоянный процесс,
>   SQLite на диске, свой TCP-порт и Proxy с WebSocket;
> - `deploy/alwaysdata/README.md` — Linux/ASGI, проще в установке, но при
>   регистрации требует валидацию карты (0 списаний).

## Что нужно

1. **VPS** с Ubuntu 22.04/24.04, 1 vCPU и 1 ГБ RAM достаточно. Открыты порты
   22, 80, 443 (TCP) и 443/UDP.
2. **Домен или поддомен**, например `casino.example.com`. Купить его нужно на
   своём регистраторе (Cloudflare Registrar, Namecheap, Timeweb и т.п.) — это
   требует твоего аккаунта и оплаты.
3. **A-запись** домена на публичный IP VPS:
   - `casino.example.com. A <IP сервера>`
   - если используется Cloudflare DNS, на первом запуске поставь режим
     **DNS only** (серое облако), иначе HTTP-проверка Let's Encrypt может не
     пройти. После получения сертификата можно включить прокси и режим
     **Full (strict)**.

Проверить DNS с сервера:

```bash
getent hosts casino.example.com
```

## Установка

Скопируй проект на сервер (с Windows):

```powershell
scp -r .\dragon_casino root@SERVER_IP:/opt/dragon-casino
ssh root@SERVER_IP
```

На сервере:

```bash
cd /opt/dragon-casino
cp .env.production.example .env
nano .env
```

Заполни:

```ini
DOMAIN=casino.example.com
WEBAPP_URL=https://casino.example.com
BOT_TOKEN=123456:ABC...
DEV_MODE=0
SECRET_KEY=<openssl rand -hex 32>
```

Затем:

```bash
bash deploy/install.sh casino.example.com
```

Скрипт поставит Docker (если нужно), пропишет домен и `WEBAPP_URL`, включит
`DEV_MODE=0`, при необходимости сгенерирует `SECRET_KEY`, соберёт контейнер,
поднимет Caddy и покажет статус. Проверка:

```bash
curl https://casino.example.com/api/health
# {"status":"ok"}
```

## Бот

Кнопка меню и `/start` должны указывать на новый домен. Оформление применяется
командой на сервере:

```bash
docker compose exec app python tools/bot_setup.py
```

Либо локально: обнови `WEBAPP_URL` в локальном `.env` на
`https://casino.example.com`, перезапусти сервер и выполни
`python tools/bot_setup.py`.

После этого в Telegram закрой старое мини-приложение и открой бота заново:
`/start` → «🐉 Открыть Dragon LARP» или кнопка меню «Играть».

## Обновление кода

Скопируй изменённые файлы на сервер и пересобери:

```bash
cd /opt/dragon-casino
docker compose up -d --build
docker compose ps
```

## Логи и перезапуск

```bash
docker compose logs -f app
docker compose logs -f caddy
docker compose restart app
```

## База и бэкап

SQLite лежит в Docker-томе `casino_data` (`/app/data/casino.db`). Бэкап без
остановки приложения:

```bash
mkdir -p backups
docker run --rm \
  -v dragon-larp_casino_data:/data:ro \
  -v "$PWD/backups:/backup" \
  alpine sh -c 'cp /data/casino.db /backup/casino-$(date +%F-%H%M).db'
```

Восстановление: останови `app`, скопируй файл обратно в том, запусти снова.

## Если VPS ещё нет

Подойдёт любой провайдер с Ubuntu и публичным IPv4: Hetzner, Timeweb Cloud,
Aeza, Beget, VDSina и т.п. Ориентир — 1 ГБ RAM. После создания VPS пришли:

- IP сервера;
- логин и способ входа (SSH-ключ или пароль);
- домен, который указывает на этот IP.

Без доступа к серверу и домену развернуть приложение вне твоего ПК нельзя:
это не настройка проекта, а создание инфраструктуры с твоими аккаунтами.
