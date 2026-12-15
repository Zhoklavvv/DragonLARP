#!/bin/sh
# Установка Dragon LARP на Serv00 (FreeBSD, без Docker).
# Запуск из корня проекта: sh deploy/serv00/install.sh
#
# Главная сложность Serv00 — сборка pydantic-core из исходников (Rust),
# потому что готовых FreeBSD-колёс на PyPI нет. Скрипт:
#   * ставит Rust через mise, если cargo не найден;
#   * сначала собирает и кэширует maturin (известное падение по лимиту процессов);
#   * собирает pydantic-core в один поток, без LTO и debuginfo.
set -eu

SCRIPT_DIR=$(CDPATH= cd "$(dirname "$0")" && pwd)
BASE=$(CDPATH= cd "$SCRIPT_DIR/../.." && pwd)
cd "$BASE"

PATH="$HOME/.local/bin:$HOME/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:$PATH"
export PATH

# Serv00 рекомендует свой TMPDIR: системный /tmp маленький и общий.
mkdir -p "$HOME/.tmp" data logs backups
TMPDIR="$HOME/.tmp"
export TMPDIR

if [ ! -f .env ]; then
    cp deploy/serv00/env.example .env
    chmod 600 .env
    echo "Создан .env. Заполни BOT_TOKEN, WEBAPP_URL, SECRET_KEY и запусти скрипт снова."
    exit 1
fi
chmod 600 .env

if ! grep -Eq '^BOT_TOKEN=.+' .env; then
    echo "Внимание: BOT_TOKEN пуст. Бот не запустится, пока не заполнишь .env."
fi
if ! grep -Eq '^SECRET_KEY=.+' .env; then
    echo "Внимание: SECRET_KEY пуст. Сгенерируй: openssl rand -hex 32"
fi

# --- Python -----------------------------------------------------------------
PYTHON_BIN=""
for candidate in "${PYTHON_BIN:-}" python3.13 python3.12 python3.11 python3; do
    [ -n "$candidate" ] || continue
    if command -v "$candidate" >/dev/null 2>&1; then
        PYTHON_BIN=$candidate
        break
    fi
done
if [ -z "$PYTHON_BIN" ]; then
    echo "Не найден python3.13/3.12/3.11. Проверь: command -v python3.13"
    exit 1
fi
PYTHON_PATH=$(command -v "$PYTHON_BIN")
echo "Python: $PYTHON_PATH ($("$PYTHON_BIN" --version 2>&1))"

if [ ! -x .venv/bin/python ]; then
    if command -v virtualenv >/dev/null 2>&1; then
        virtualenv -p "$PYTHON_PATH" .venv
    else
        "$PYTHON_BIN" -m venv .venv
    fi
fi

# shellcheck disable=SC1091
. .venv/bin/activate

# cpuset -l 0 прибивает сборку к одному ядру: меньше процессов, меньше шансов
# упереться в лимит 15 процессов (так советует документация Serv00).
CPUSET=""
if command -v cpuset >/dev/null 2>&1; then
    CPUSET="cpuset -l 0"
fi
limited() {
    if [ -n "$CPUSET" ]; then
        # shellcheck disable=SC2086
        cpuset -l 0 "$@"
    else
        "$@"
    fi
}

limited python -m pip install --upgrade pip setuptools wheel

# --- Rust -------------------------------------------------------------------
if ! command -v cargo >/dev/null 2>&1; then
    if command -v mise >/dev/null 2>&1; then
        echo "Rust не найден. Устанавливаю rust@stable через mise (это долго)…"
        TMPDIR="$HOME/.tmp" mise install rust@stable
        eval "$(mise env -s bash rust@stable)"
    else
        echo "Нет cargo и нет mise. Установи Rust по https://docs.serv00.com/Mise/#rust и повтори."
        exit 1
    fi
fi
if ! command -v cargo >/dev/null 2>&1; then
    echo "cargo всё ещё не в PATH. Выполни:"
    echo "  eval \"\$(mise env -s bash rust@stable)\""
    echo "и запусти install.sh снова."
    exit 1
fi
echo "Rust: $(cargo --version 2>&1)"

# pydantic-core собирается из исходников; на 512 МБ RAM — один поток, без LTO.
CARGO_BUILD_JOBS=1
CARGO_PROFILE_RELEASE_LTO=false
CARGO_PROFILE_RELEASE_CODEGEN_UNITS=16
RUSTFLAGS="-C debuginfo=0"
export CARGO_BUILD_JOBS CARGO_PROFILE_RELEASE_LTO CARGO_PROFILE_RELEASE_CODEGEN_UNITS RUSTFLAGS

# --- Сборка зависимостей ----------------------------------------------------
# Serv00: CFLAGS/CXXFLAGS для /usr/local/include, один поток на сборку.
CFLAGS="-I/usr/local/include${CFLAGS:+ $CFLAGS}"
CXXFLAGS="-I/usr/local/include${CXXFLAGS:+ $CXXFLAGS}"
CC="${CC:-clang}"
CXX="${CXX:-clang++}"
MAX_CONCURRENCY=1
CPUCOUNT=1
MAKEFLAGS="-j1"
CMAKE_BUILD_PARALLEL_LEVEL=1
# Чистый Python вместо C-расширений: на FreeBSD они не обязательны.
AIOHTTP_NO_EXTENSIONS=1
MULTIDICT_NO_EXTENSIONS=1
YARL_NO_EXTENSIONS=1
FROZENLIST_NO_EXTENSIONS=1
PROPCACHE_NO_EXTENSIONS=1
export CFLAGS CXXFLAGS CC CXX MAX_CONCURRENCY CPUCOUNT MAKEFLAGS
export CMAKE_BUILD_PARALLEL_LEVEL AIOHTTP_NO_EXTENSIONS MULTIDICT_NO_EXTENSIONS
export YARL_NO_EXTENSIONS FROZENLIST_NO_EXTENSIONS PROPCACHE_NO_EXTENSIONS

# maturin — build-зависимость pydantic-core. На PyPI нет FreeBSD-колеса, его
# тоже надо собрать; без cpuset сборка падает по лимиту процессов (тема 565
# на forum.serv00.com). Готовое колесо попадёт в кэш pip и переиспользуется.
if ! command -v maturin >/dev/null 2>&1; then
    echo "Собираю maturin (5–10 минут)…"
    if ! limited python -m pip install maturin; then
        echo "maturin не собрался. Смотри текст ошибки выше; часто помогает"
        echo "повторить после 'cpuset -l 0 python -m pip install maturin'."
        exit 1
    fi
fi

echo "Устанавливаю зависимости (pydantic-core может собираться 10–25 минут)…"
if ! limited python -m pip install -r deploy/serv00/requirements-serv00.txt; then
    echo
    echo "Установка не удалась. Частые причины на Serv00:"
    echo "  - не установлен/не активирован Rust (eval \"\$(mise env -s bash rust@stable)\");"
    echo "  - закончилась RAM при сборке pydantic-core (CARGO_BUILD_JOBS=1 уже стоит,"
    echo "    закрой лишние SSH-сессии и повтори: крейты Rust уже скачаны, но сама"
    echo "    сборка начнётся заново);"
    echo "  - закончились процессы (повтори с 'cpuset -l 0')."
    exit 1
fi

python - <<'PY'
import aiogram
import aiosqlite
import fastapi
import pydantic
import uvicorn
import websockets

print("fastapi", fastapi.__version__)
print("uvicorn", uvicorn.__version__)
print("aiogram", aiogram.__version__)
print("pydantic", pydantic.VERSION)
print("aiosqlite", aiosqlite.__version__)
print("websockets", websockets.__version__)
PY

python -c "import app.main; print('app import ok')"

chmod +x deploy/serv00/*.sh 2>/dev/null || true

echo
echo "Зависимости установлены."
echo "1. Проверь APP_PORT в .env и зарезервируй этот TCP-порт в панели Serv00."
echo "2. Запусти: sh deploy/serv00/start.sh"
echo "3. Проверь: fetch -qo - http://127.0.0.1:\${APP_PORT:-30000}/api/health"
echo "4. Настрой Proxy-сайт на 127.0.0.1:\${APP_PORT:-30000} и HTTPS (см. README)."
