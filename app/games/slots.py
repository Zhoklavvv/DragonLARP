"""Слоты 7×7 со scatter-pay: выигрывают 10+ одинаковых символов в любом месте.

Математика подобрана симуляцией (tools/tune_slots.py): RTP ≈ 96.03%,
частота выигрыша ≈ 63.8%. Пейтаблица общая для всех автоматов, отличаются
только тема и набор символов.
"""

from __future__ import annotations

import random
from collections import Counter
from typing import Any

RNG = random.SystemRandom()

ROWS = 7
COLS = 7

TIERS = [10, 12, 14, 17, 21, 25]
WEIGHTS = [16, 15, 14, 13, 12, 10, 8, 7, 5]
PAYS: list[list[float]] = [
    [0.41, 1.01, 2.44, 6.09, 16.24, 32.48],
    [0.61, 1.42, 3.25, 8.12, 20.30, 40.60],
    [0.81, 2.03, 4.87, 12.18, 28.42, 56.83],
    [1.22, 2.84, 6.50, 16.24, 40.60, 81.19],
    [1.62, 4.06, 8.93, 22.33, 56.83, 113.67],
    [2.84, 6.50, 14.21, 34.51, 89.31, 178.62],
    [4.87, 11.37, 24.36, 60.89, 154.27, 308.53],
    [8.12, 18.27, 40.60, 97.43, 243.58, 487.15],
    [16.24, 36.54, 81.19, 202.98, 487.15, 974.31],
]

RTP = 96.03
HIT_RATE = 63.79

SLOT_DEFS: list[dict[str, Any]] = [
    {
        "id": "sugar",
        "name": "Sugar Megarush",
        "provider": "Dragon Soft",
        "theme": "candy",
        "tagline": "Карамельный scatter-pay 7×7",
        "symbols": ["🍬", "🍭", "🍩", "🍫", "🍒", "🧸", "💎", "⭐", "👑"],
    },
    {
        "id": "gates",
        "name": "Gates of Olympus",
        "provider": "Dragon Soft",
        "theme": "greek",
        "tagline": "Молнии Зевса и scatter-pay 7×7",
        "symbols": ["🍇", "🏺", "🦉", "🛡️", "💎", "👑", "⚡", "🔱", "🌩️"],
    },
    {
        "id": "bonanza",
        "name": "Sweet Bonanza",
        "provider": "Dragon Soft",
        "theme": "fruit",
        "tagline": "Фруктовая бомба 7×7",
        "symbols": ["🍏", "🍌", "🍇", "🍓", "🍑", "🍬", "💣", "🍭", "🌈"],
    },
    {
        "id": "santa",
        "name": "Book of Santa 2",
        "provider": "Dragon Soft",
        "theme": "santa",
        "tagline": "Праздничный scatter-pay",
        "symbols": ["🔔", "❄️", "🧦", "🎄", "🦌", "🎁", "📖", "⭐", "🎅"],
    },
    {
        "id": "anubis",
        "name": "Anubis Wrath",
        "provider": "Dragon Soft",
        "theme": "egypt",
        "tagline": "Проклятие Анубиса 7×7",
        "symbols": ["🏺", "🐍", "🦂", "☀️", "🦅", "👁️", "🐺", "⚱️", "👑"],
    },
    {
        "id": "trillion",
        "name": "Bonanza Trillion",
        "provider": "Dragon Soft",
        "theme": "clover",
        "tagline": "Клевер удачи и большие кластеры",
        "symbols": ["🍋", "🍒", "🔔", "🪙", "🍀", "💎", "⭐", "🌈", "👑"],
    },
    {
        "id": "doghouse",
        "name": "The Dog House",
        "provider": "Dragon Soft",
        "theme": "dogs",
        "tagline": "Псы удачи и scatter-pay 7×7",
        "symbols": ["🦴", "🐶", "🐕", "🐩", "🦮", "🐕‍🦺", "🏠", "⭐", "👑"],
    },
    {
        "id": "bigbass",
        "name": "Big Bass Bonanza",
        "provider": "Dragon Soft",
        "theme": "fishing",
        "tagline": "Рыбалка на big wins 7×7",
        "symbols": ["🐟", "🎣", "🪣", "🐠", "🦑", "💧", "💰", "🎣", "👑"],
    },
    {
        "id": "olympus1000",
        "name": "Gates of Olympus 1000",
        "provider": "Dragon Soft",
        "theme": "storm",
        "tagline": "Молнии Зевса в thousand-версии",
        "symbols": ["💎", "🏺", "🦉", "🛡️", "🔱", "⚡", "🌩️", "🌟", "👑"],
    },
    {
        "id": "westgold",
        "name": "Wild West Gold",
        "provider": "Dragon Soft",
        "theme": "west",
        "tagline": "Золото Дикого Запада 7×7",
        "symbols": ["🤠", "🐎", "🌵", "🪙", "🔫", "🧨", "⭐", "💰", "👑"],
    },
]

SLOTS_BY_ID = {slot["id"]: slot for slot in SLOT_DEFS}


def public_slots() -> list[dict[str, Any]]:
    return [
        {
            "id": slot["id"],
            "name": slot["name"],
            "provider": slot["provider"],
            "theme": slot["theme"],
            "tagline": slot["tagline"],
            "symbols": slot["symbols"],
            "rtp": RTP,
            "rows": ROWS,
            "cols": COLS,
            "min_match": TIERS[0],
        }
        for slot in SLOT_DEFS
    ]


def _pick_symbol_index() -> int:
    return RNG.choices(range(len(WEIGHTS)), weights=WEIGHTS, k=1)[0]


def _tier_index(count: int) -> int:
    idx = -1
    for i, threshold in enumerate(TIERS):
        if count >= threshold:
            idx = i
    return idx


def spin(slot_id: str, bet_cents: int) -> dict[str, Any]:
    slot = SLOTS_BY_ID.get(slot_id)
    if slot is None:
        raise ValueError("unknown slot")

    symbols: list[str] = slot["symbols"]
    grid_idx = [[_pick_symbol_index() for _ in range(COLS)] for _ in range(ROWS)]
    counts = Counter(cell for row in grid_idx for cell in row)

    wins: list[dict[str, Any]] = []
    total_mult = 0.0
    for sym_idx, count in counts.items():
        tier = _tier_index(count)
        if tier < 0:
            continue
        mult = PAYS[sym_idx][tier]
        total_mult += mult
        positions = [
            [r, c]
            for r in range(ROWS)
            for c in range(COLS)
            if grid_idx[r][c] == sym_idx
        ]
        wins.append(
            {
                "symbol": symbols[sym_idx],
                "symbol_index": sym_idx,
                "count": count,
                "mult": round(mult, 2),
                "amount_cents": int(round(mult * bet_cents)),
                "positions": positions,
            }
        )

    wins.sort(key=lambda w: w["amount_cents"], reverse=True)
    payout = int(round(total_mult * bet_cents))
    grid = [[symbols[idx] for idx in row] for row in grid_idx]
    return {
        "slot_id": slot_id,
        "bet_cents": bet_cents,
        "grid": grid,
        "wins": wins,
        "multiplier": round(total_mult, 2),
        "payout_cents": payout,
    }
