#!/usr/bin/env bash
# Установка Dragon LARP на Ubuntu/Debian VPS: Docker + Caddy + HTTPS.
# Запуск: sudo bash deploy/install.sh casino.example.com
set -euo pipefail

DOMAIN="${1:-}"
if [[ -z "$DOMAIN" ]]; then
  echo "Использование: sudo bash deploy/install.sh casino.example.com"
  exit 1
fi
if [[ "${EUID}" -ne 0 ]]; then
  echo "Запусти скрипт через sudo."
  exit 1
fi

cd "$(dirname "$0")/.."

if ! command -v docker >/dev/null 2>&1; then
  echo "Устанавливаю Docker…"
  curl -fsSL https://get.docker.com | sh
fi
if ! docker compose version >/dev/null 2>&1; then
  echo "Устанавливаю docker compose plugin…"
  apt-get update
  apt-get install -y docker-compose-plugin
fi

if [[ ! -f .env ]]; then
  cp .env.production.example .env
  echo "Создан .env. Заполни BOT_TOKEN (и при желании SECRET_KEY), затем запусти скрипт снова."
  exit 1
fi

python3 - "$DOMAIN" <<'PY'
import re
import secrets
import sys
from pathlib import Path

domain = sys.argv[1].removeprefix("https://").removeprefix("http://").strip("/")
path = Path(".env")
text = path.read_text(encoding="utf-8")


def set_key(text: str, key: str, value: str) -> str:
    pattern = rf"^{re.escape(key)}=.*$"
    if re.search(pattern, text, flags=re.M):
        return re.sub(pattern, f"{key}={value}", text, flags=re.M)
    return text.rstrip() + f"\n{key}={value}\n"


text = set_key(text, "DOMAIN", domain)
text = set_key(text, "WEBAPP_URL", f"https://{domain}")
text = set_key(text, "DEV_MODE", "0")
if re.search(r"^SECRET_KEY=(|change-me-please)\s*$", text, flags=re.M):
    text = set_key(text, "SECRET_KEY", secrets.token_hex(32))
path.write_text(text, encoding="utf-8")
print(f"domain: {domain}")
PY

if ! grep -Eq '^BOT_TOKEN=.+' .env; then
  echo "В .env не заполнен BOT_TOKEN. Впиши токен и запусти скрипт снова."
  exit 1
fi

if command -v ufw >/dev/null 2>&1 && ufw status | grep -q "Status: active"; then
  ufw allow 22/tcp >/dev/null || true
  ufw allow 80/tcp >/dev/null || true
  ufw allow 443/tcp >/dev/null || true
  ufw allow 443/udp >/dev/null || true
fi

docker compose up -d --build
docker compose ps
echo
echo "Готово. Проверь: https://${DOMAIN}/api/health"
echo "Оформление бота: docker compose exec app python tools/bot_setup.py"
echo "Логи: docker compose logs -f app caddy"
