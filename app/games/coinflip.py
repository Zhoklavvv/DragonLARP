"""Монетка: орёл или решка, честные 50/50 и выплата ×1.94 (RTP 97%)."""

from __future__ import annotations

import random
from collections import deque
from typing import Any

RNG = random.SystemRandom()

SIDES: tuple[str, ...] = ("heads", "tails")
PAYOUT_MULTIPLIER = 1.94
HISTORY_LIMIT = 14

_history: deque[str] = deque(maxlen=HISTORY_LIMIT)


def history() -> list[str]:
    return list(_history)


def flip(bet_cents: int, side: str) -> dict[str, Any]:
    result = RNG.choice(SIDES)
    won = side == result
    payout = int(round(bet_cents * PAYOUT_MULTIPLIER)) if won else 0
    _history.append(result)
    return {
        "side": side,
        "result": result,
        "win": won,
        "multiplier": PAYOUT_MULTIPLIER if won else 0.0,
        "potential_multiplier": PAYOUT_MULTIPLIER,
        "payout_cents": payout,
        "history": history(),
    }
