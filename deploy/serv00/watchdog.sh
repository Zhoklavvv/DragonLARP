#!/bin/sh
# Сторож: раз в минуту проверяет процесс и /api/health.
# Если процесс жив, но три проверки подряд не отвечают — перезапускает uvicorn.
# Cron: * * * * * flock -n ~/dragon_casino/logs/watchdog.lock ~/dragon_casino/deploy/serv00/watchdog.sh
set -eu

SCRIPT_DIR=$(CDPATH= cd "$(dirname "$0")" && pwd)
BASE=$(CDPATH= cd "$SCRIPT_DIR/../.." && pwd)
cd "$BASE"

PATH="$HOME/.local/bin:$HOME/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:$PATH"
export PATH

LOG_DIR="$BASE/logs"
mkdir -p "$LOG_DIR" "$BASE/data"
LOG="$LOG_DIR/watchdog.log"
STATE="$LOG_DIR/health.fails"
UVICORN="$BASE/.venv/bin/uvicorn"

APP_PORT="${APP_PORT:-}"
if [ -z "$APP_PORT" ] && [ -f "$BASE/.env" ]; then
    APP_PORT=$(sed -n 's/^APP_PORT=//p' "$BASE/.env" | tail -n 1 | tr -d '\r[:space:]')
fi
APP_PORT="${APP_PORT:-30000}"
case "$APP_PORT" in
    ''|*[!0-9]*)
        echo "$(date -u '+%Y-%m-%dT%H:%M:%SZ') APP_PORT is not numeric: $APP_PORT" >> "$LOG"
        exit 1
        ;;
esac

is_running() {
    ps -axww -o command= 2>/dev/null | grep -F "$UVICORN app.main:app" | grep -v grep >/dev/null 2>&1
}

health_ok() {
    if command -v fetch >/dev/null 2>&1; then
        fetch -q -o /dev/null -T 5 "http://127.0.0.1:$APP_PORT/api/health" >/dev/null 2>&1
    else
        "$BASE/.venv/bin/python" - "$APP_PORT" <<'PY' >/dev/null 2>&1
import sys
import urllib.request

port = sys.argv[1]
with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/health", timeout=5) as resp:
    sys.exit(0 if resp.status == 200 else 1)
PY
    fi
}

read_fails() {
    value=$(cat "$STATE" 2>/dev/null || echo 0)
    case "$value" in
        ''|*[!0-9]*) value=0 ;;
    esac
    echo "$value"
}

if ! is_running; then
    echo "$(date -u '+%Y-%m-%dT%H:%M:%SZ') uvicorn is down, starting" >> "$LOG"
    sh "$SCRIPT_DIR/start.sh"
    echo 0 > "$STATE"
    exit 0
fi

if health_ok; then
    echo 0 > "$STATE"
    exit 0
fi

FAILS=$(( $(read_fails) + 1 ))
echo "$FAILS" > "$STATE"
echo "$(date -u '+%Y-%m-%dT%H:%M:%SZ') health check failed ($FAILS/3)" >> "$LOG"

if [ "$FAILS" -ge 3 ]; then
    echo "$(date -u '+%Y-%m-%dT%H:%M:%SZ') restarting uvicorn after 3 failed health checks" >> "$LOG"
    sh "$SCRIPT_DIR/stop.sh"
    sh "$SCRIPT_DIR/start.sh"
    echo 0 > "$STATE"
fi
