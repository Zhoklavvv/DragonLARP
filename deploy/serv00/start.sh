#!/bin/sh
# Запуск uvicorn на зарезервированном порту Serv00.
# Вызывается вручную и cron-сторожем каждую минуту; повторный запуск не плодит процессы.
set -eu

SCRIPT_DIR=$(CDPATH= cd "$(dirname "$0")" && pwd)
BASE=$(CDPATH= cd "$SCRIPT_DIR/../.." && pwd)
cd "$BASE"

PATH="$HOME/.local/bin:$HOME/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:$PATH"
export PATH

UVICORN="$BASE/.venv/bin/uvicorn"
LOG_DIR="$BASE/logs"
mkdir -p "$LOG_DIR" "$BASE/data"

APP_PORT="${APP_PORT:-}"
if [ -z "$APP_PORT" ] && [ -f "$BASE/.env" ]; then
    APP_PORT=$(sed -n 's/^APP_PORT=//p' "$BASE/.env" | tail -n 1 | tr -d '\r[:space:]')
fi
APP_PORT="${APP_PORT:-30000}"
case "$APP_PORT" in
    ''|*[!0-9]*)
        echo "$(date -u '+%Y-%m-%dT%H:%M:%SZ') APP_PORT is not numeric: $APP_PORT" >> "$LOG_DIR/watchdog.log"
        exit 1
        ;;
esac

if [ ! -x "$UVICORN" ]; then
    echo "$(date -u '+%Y-%m-%dT%H:%M:%SZ') uvicorn not found: $UVICORN" >> "$LOG_DIR/watchdog.log"
    exit 1
fi

is_running() {
    ps -axww -o command= 2>/dev/null | grep -F "$UVICORN app.main:app" | grep -v grep >/dev/null 2>&1
}

if is_running; then
    exit 0
fi

PYTHONUTF8=1
PYTHONIOENCODING=utf-8
PYTHONUNBUFFERED=1
export PYTHONUTF8 PYTHONIOENCODING PYTHONUNBUFFERED

nohup "$UVICORN" app.main:app \
    --host 127.0.0.1 \
    --port "$APP_PORT" \
    --http h11 \
    --ws auto \
    --proxy-headers \
    --forwarded-allow-ips="127.0.0.1,::1" \
    >> "$LOG_DIR/server.log" 2>&1 &

PID=$!
echo "$PID" > "$LOG_DIR/server.pid"
echo "$(date -u '+%Y-%m-%dT%H:%M:%SZ') started pid=$PID port=$APP_PORT" >> "$LOG_DIR/watchdog.log"

sleep 1
if ! kill -0 "$PID" 2>/dev/null; then
    echo "$(date -u '+%Y-%m-%dT%H:%M:%SZ') process $PID exited immediately; see server.log" >> "$LOG_DIR/watchdog.log"
    exit 1
fi
