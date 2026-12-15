"""Генерирует webapp/js/offline/data.js из Python-модулей.

Автономная версия должна играть по той же математике, что и сервер.
Чтобы не переписывать каталог подарков, пейтаблицы и множители руками,
скрипт импортирует app/gifts.py, app/games/* и app/config.py и складывает
готовые JSON-структуры в один ES-модуль.

    .venv\\Scripts\\python.exe tools\\gen_offline_data.py
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR))

from app import config, gifts, nft  # noqa: E402
from app.games import coinflip, plinko, roulette, shells, slots, stairs  # noqa: E402

OUT = BASE_DIR / "webapp" / "js" / "offline" / "data.js"


def build() -> dict:
    return {
        "config": {
            "rate": config.USD_RUB_RATE,
            "dev_mode": False,
            "bot_username": config.BOT_USERNAME,
            "device_login": False,
            "min_bet_cents": config.MIN_BET_CENTS,
            "max_bet_cents": config.MAX_BET_CENTS,
            "start_balance_cents": config.START_BALANCE_CENTS,
            "currencies": [
                {"id": "USD", "symbol": "$", "name": "Доллар США"},
                {"id": "RUB", "symbol": "₽", "name": "Российский рубль"},
            ],
        },
        "games": {
            "slots": slots.public_slots(),
            "plinko": plinko.public_tables(),
            "mines": {"grid": 5, "cells": 25, "max_mines": 24, "min_mines": 1},
            "stairs": {
                "lanes": stairs.LANES,
                "steps": stairs.STEPS,
                "multipliers": stairs.MULTIPLIERS,
                "chance": round((stairs.LANES - 1) / stairs.LANES, 4),
            },
            "roulette": {
                "wheel": list(roulette.WHEEL),
                "color_multiplier": roulette.COLOR_MULTIPLIER,
                "number_multiplier": roulette.NUMBER_MULTIPLIER,
            },
            "coinflip": {"multiplier": coinflip.PAYOUT_MULTIPLIER},
            "shells": {
                "cups": list(shells.CUPS_OPTIONS),
                "options": shells.public_options(),
                "rtp": shells.RTP,
            },
            "limits": {
                "min_bet_cents": config.MIN_BET_CENTS,
                "max_bet_cents": config.MAX_BET_CENTS,
            },
        },
        "cases": {
            "cases": gifts.public_cases(),
            "gifts": gifts.public_gifts(),
            "upgrade": {
                "rtp": gifts.UPGRADE_RTP,
                "max_chance": gifts.UPGRADE_MAX_CHANCE,
                "min_chance": gifts.UPGRADE_MIN_CHANCE,
                "max_items": nft.MAX_UPGRADE_ITEMS,
            },
        },
        "slots": {
            "defs": slots.SLOT_DEFS,
            "rows": slots.ROWS,
            "cols": slots.COLS,
            "tiers": slots.TIERS,
            "weights": slots.WEIGHTS,
            "pays": slots.PAYS,
            "rtp": slots.RTP,
            "hit_rate": slots.HIT_RATE,
        },
        "stairs": {
            "lanes": stairs.LANES,
            "steps": stairs.STEPS,
            "multipliers": stairs.MULTIPLIERS,
        },
        "roulette": {
            "wheel": list(roulette.WHEEL),
            "color_multiplier": roulette.COLOR_MULTIPLIER,
            "number_multiplier": roulette.NUMBER_MULTIPLIER,
        },
        "coinflip": {"multiplier": coinflip.PAYOUT_MULTIPLIER},
        "shells": {
            "cups": list(shells.CUPS_OPTIONS),
            "rtp": shells.RTP,
            "options": shells.public_options(),
        },
        "market": {
            "source": gifts.MARKET_SOURCE,
            "date": gifts.MARKET_SNAPSHOT_DATE,
            "ton_usd": gifts.TON_USD_SNAPSHOT,
        },
        "clicker": {
            "tap_base_cents": config.TAP_BASE_CENTS,
            "energy_base": config.ENERGY_BASE,
            "energy_per_level": config.ENERGY_PER_LEVEL,
            "energy_regen_per_sec": config.ENERGY_REGEN_PER_SEC,
            "auto_cents_per_hour_per_level": config.AUTO_INCOME_CENTS_PER_HOUR_PER_LEVEL,
            "max_offline_auto_hours": config.MAX_OFFLINE_AUTO_HOURS,
            "upgrades": {
                "tap": {"name": "Сила клика", "desc": "Каждый тап приносит больше", "base_cost": 200, "growth": 1.35, "max_level": 60},
                "energy": {"name": "Ёмкость энергии", "desc": "Больше тапов до восстановления", "base_cost": 500, "growth": 1.50, "max_level": 20},
                "auto": {"name": "Автоклик", "desc": "Пассивный доход, даже когда ты офлайн", "base_cost": 1000, "growth": 1.60, "max_level": 40},
            },
        },
    }


def main() -> None:
    data = build()
    payload = json.dumps(data, ensure_ascii=False, indent=1, separators=(",", ":"))
    text = (
        "/* Сгенерировано tools/gen_offline_data.py — не редактировать вручную.\n"
        "   Источник: app/gifts.py, app/games/*, app/config.py. */\n\n"
        f"export const DATA = {payload};\n"
    )
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(text, encoding="utf-8")
    print(f"OK: {OUT} ({OUT.stat().st_size} байт)")


if __name__ == "__main__":
    main()
