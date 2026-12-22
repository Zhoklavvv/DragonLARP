"""Конфигурация приложения. Значения читаются из .env в корне проекта."""

from __future__ import annotations

import hashlib
import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
WEBAPP_DIR = BASE_DIR / "webapp"

load_dotenv(BASE_DIR / ".env")


def _env_bool(name: str, default: bool) -> bool:
    raw = os.getenv(name)
    if raw is None or raw.strip() == "":
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


BOT_TOKEN: str = os.getenv("BOT_TOKEN", "").strip()
BOT_USERNAME: str = os.getenv("BOT_USERNAME", "dragonlarp_bot").strip().lstrip("@")
WEBAPP_URL: str = os.getenv("WEBAPP_URL", "http://localhost:8000").strip().rstrip("/")

# Без токена бота нет смысла требовать initData — включаем dev-режим.
DEV_MODE: bool = _env_bool("DEV_MODE", not BOT_TOKEN)
DEV_USER_ID: int = 100_000_001

# Telegram ID владельца/админов бота (через запятую): только им доступна
# команда /topup. Пустое значение ADMIN_IDS отключает админ-команды.
ADMIN_IDS: frozenset[int] = frozenset(
    int(part)
    for part in (p.strip() for p in os.getenv("ADMIN_IDS", "6646618952").split(","))
    if part.isdigit()
)

HOST: str = os.getenv("HOST", "0.0.0.0")
PORT: int = int(os.getenv("PORT", "8000"))

_database_raw = os.getenv("DATABASE_PATH", "data/casino.db")
DATABASE_PATH: Path = Path(_database_raw)
if not DATABASE_PATH.is_absolute():
    DATABASE_PATH = BASE_DIR / DATABASE_PATH

SECRET_KEY: str = os.getenv("SECRET_KEY", "").strip() or hashlib.sha256(
    (BOT_TOKEN or "dragon-larp-dev").encode()
).hexdigest()

USD_RUB_RATE: float = float(os.getenv("USD_RUB_RATE", "90"))
START_BALANCE_CENTS: int = int(os.getenv("START_BALANCE_CENTS", "12500"))

MIN_BET_CENTS: int = 1  # верхнего лимита ставки нет: ограничен только балансом
# Версия точки входа Mini App и ассетов: Telegram/WebView не должен держать старый кеш.
# При смене версии синхронно обновить ?v= в webapp/index.html и во всех импортах webapp/js/**/*.js.
WEBAPP_CACHE_VERSION: str = "20261217t"
# Заглушка для старых закешированных клиентов, читающих max_bet_cents
# (JS Number.MAX_SAFE_INTEGER ~ $90 трлн; реальный верхний лимит не задаётся).
LEGACY_UNLIMITED_MAX_BET_CENTS: int = (1 << 53) - 1

# Особый раунд Crash: ISO-время взлёта (с таймзоной, напр. 2026-12-22T20:20:00Z)
# и множитель его краша. Пустое время — особых раундов нет.
CRASH_SPECIAL_AT: str = os.getenv("CRASH_SPECIAL_AT", "").strip()
CRASH_SPECIAL_MULTIPLIER: float = float(os.getenv("CRASH_SPECIAL_MULTIPLIER", "0") or 0)


def webapp_entry_url() -> str:
    """URL входа Mini App с версией, чтобы Telegram открывал свежую сборку."""
    sep = "&" if "?" in WEBAPP_URL else "?"
    return f"{WEBAPP_URL}{sep}v={WEBAPP_CACHE_VERSION}"

SESSION_TTL_SECONDS: int = int(os.getenv("SESSION_TTL_DAYS", "30")) * 24 * 3600
INIT_DATA_MAX_AGE: int = 24 * 3600

# Вход в автономном приложении (Android/iOS/PWA) по коду через бота.
DEVICE_CODE_TTL_SECONDS: int = 600
DEVICE_POLL_MAX_PER_MINUTE: int = 120

# Экономика кликера.
TAP_BASE_CENTS: int = 1
ENERGY_BASE: int = 1000
ENERGY_PER_LEVEL: int = 200
ENERGY_REGEN_PER_SEC: float = 2.0
AUTO_INCOME_CENTS_PER_HOUR_PER_LEVEL: int = 60
MAX_OFFLINE_AUTO_HOURS: float = 8.0
