#!/bin/sh
# preflight.sh — только читает и печатает. Ничего не устанавливает и не меняет.
# Запуск: sh deploy/serv00/preflight.sh
set -eu

SCRIPT_DIR=$(CDPATH= cd "$(dirname "$0")" && pwd)
BASE=$(CDPATH= cd "$SCRIPT_DIR/../.." && pwd)

PATH="$HOME/.local/bin:$HOME/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:$PATH"
export PATH

echo "== Система =="
uname -a
echo "home: $HOME"
echo "shell: $SHELL"
echo

echo "== Инструменты =="
for tool in python3.13 python3.12 python3.11 python3 virtualenv mise cargo rustc clang cc make git flock cpuset fetch curl sqlite3 openssl tar; do
    if command -v "$tool" >/dev/null 2>&1; then
        printf '%-12s %s\n' "$tool" "$(command -v "$tool")"
    else
        printf '%-12s НЕТ\n' "$tool"
    fi
done
echo

echo "== Версии =="
python3.13 --version 2>/dev/null || python3.11 --version 2>/dev/null || python --version 2>/dev/null || true
virtualenv --version 2>/dev/null || true
mise --version 2>/dev/null || true
cargo --version 2>/dev/null || true
PYBIN=$(command -v python3.13 || command -v python3.12 || command -v python3.11 || command -v python3 || true)
if [ -n "$PYBIN" ]; then
    INC=$("$PYBIN" -c "import sysconfig; print(sysconfig.get_paths()['include'])" 2>/dev/null || true)
    if [ -n "$INC" ] && [ -f "$INC/Python.h" ]; then
        echo "Python.h: есть ($INC)"
    else
        echo "Python.h: НЕТ ($INC) — сборка расширений не пройдёт"
    fi
fi
echo

echo "== Ресурсы =="
df -h "$HOME" | tail -n 2
echo "процессы (ulimit -u): $(ulimit -u 2>/dev/null || echo '?')"
echo

echo "== Проект =="
if [ -f "$BASE/.env" ]; then
    echo ".env есть, права: $(ls -l "$BASE/.env" | awk '{print $1}')"
    for key in WEBAPP_URL DEV_MODE APP_PORT DATABASE_PATH; do
        value=$(sed -n "s/^$key=//p" "$BASE/.env" | tail -n 1)
        echo "  $key=${value:-<пусто>}"
    done
    if grep -Eq '^BOT_TOKEN=.+' "$BASE/.env"; then
        echo "  BOT_TOKEN=<задан>"
    else
        echo "  BOT_TOKEN=<пусто>"
    fi
    if grep -Eq '^SECRET_KEY=.+' "$BASE/.env"; then
        echo "  SECRET_KEY=<задан>"
    else
        echo "  SECRET_KEY=<пусто>"
    fi
else
    echo ".env отсутствует"
fi
[ -x "$BASE/.venv/bin/python" ] && echo ".venv есть" || echo ".venv отсутствует"
echo

echo "== Порт =="
PORT=$(sed -n 's/^APP_PORT=//p' "$BASE/.env" 2>/dev/null | tail -n 1 | tr -d '\r[:space:]')
PORT="${PORT:-30000}"
if command -v sockstat >/dev/null 2>&1; then
    sockstat -4 -l 2>/dev/null | grep -E "[:.]$PORT[[:space:]]" || echo "порт $PORT никто не слушает"
else
    echo "sockstat недоступен"
fi
