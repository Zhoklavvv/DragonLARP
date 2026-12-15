#!/bin/sh
# Остановка uvicorn, запущенного start.sh. Не трогает другие процессы.
set -eu

SCRIPT_DIR=$(CDPATH= cd "$(dirname "$0")" && pwd)
BASE=$(CDPATH= cd "$SCRIPT_DIR/../.." && pwd)
UVICORN="$BASE/.venv/bin/uvicorn"

PIDS=$(ps -axww -o pid=,command= 2>/dev/null | grep -F "$UVICORN app.main:app" | grep -v grep | awk '{print $1}')
if [ -n "$PIDS" ]; then
    # shellcheck disable=SC2086
    kill $PIDS 2>/dev/null || true
    sleep 1
    PIDS=$(ps -axww -o pid=,command= 2>/dev/null | grep -F "$UVICORN app.main:app" | grep -v grep | awk '{print $1}')
    if [ -n "$PIDS" ]; then
        # shellcheck disable=SC2086
        kill -9 $PIDS 2>/dev/null || true
    fi
fi
rm -f "$BASE/logs/server.pid"
echo "Dragon LARP остановлен."
