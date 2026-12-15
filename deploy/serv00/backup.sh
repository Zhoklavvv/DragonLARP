#!/bin/sh
# Бэкап SQLite через sqlite3 backup API (безопасно при работающем приложении).
# Cron: 15 4 * * * $HOME/dragon_casino/deploy/serv00/backup.sh
set -eu

SCRIPT_DIR=$(CDPATH= cd "$(dirname "$0")" && pwd)
BASE=$(CDPATH= cd "$SCRIPT_DIR/../.." && pwd)
DB="$BASE/data/casino.db"
DIR="$BASE/backups"
STAMP=$(date +%Y%m%d-%H%M%S)
OUT="$DIR/casino-$STAMP.db"

mkdir -p "$DIR"
umask 077

if [ ! -f "$DB" ]; then
    echo "Нет файла базы: $DB"
    exit 0
fi

"$BASE/.venv/bin/python" - "$DB" "$OUT" <<'PY'
import sqlite3
import sys

src = sqlite3.connect(sys.argv[1])
dst = sqlite3.connect(sys.argv[2])
with dst:
    src.backup(dst)
dst.close()
src.close()
print("backup ok")
PY

# Храним 14 дней.
find "$DIR" -name 'casino-*.db' -mtime +14 -delete 2>/dev/null || true
echo "$OUT"
