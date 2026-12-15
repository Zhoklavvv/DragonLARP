"""Рулетка: 15 секторов (0 зелёный, 1–7 красные, 8–14 чёрные).

Выплаты под RTP ≈ 97%:
  * цвет (красное/чёрное): 7/15 * 2.08 = 97.07%;
  * число (включая 0):     1/15 * 14.55 = 97.00%.

Порядок секторов совпадает с колесом-референсом (по часовой стрелке от
верхнего указателя): 0, 1, 8, 2, 9, 3, 10, 4, 11, 5, 12, 6, 13, 7, 14.
"""

from __future__ import annotations

import random
from collections import deque
from typing import Any

RNG = random.SystemRandom()

WHEEL: tuple[int, ...] = (0, 1, 8, 2, 9, 3, 10, 4, 11, 5, 12, 6, 13, 7, 14)
RED = frozenset(range(1, 8))
BLACK = frozenset(range(8, 15))
COLOR_MULTIPLIER = 2.08
NUMBER_MULTIPLIER = 14.55
HISTORY_LIMIT = 18

_history: deque[dict[str, Any]] = deque(maxlen=HISTORY_LIMIT)


def color_of(number: int) -> str:
    if number == 0:
        return "green"
    return "red" if number in RED else "black"


def history() -> list[dict[str, Any]]:
    return list(_history)


def spin(bet_cents: int, bet_type: str, number: int | None) -> dict[str, Any]:
    index = RNG.randrange(len(WHEEL))
    sector = WHEEL[index]
    color = color_of(sector)

    if bet_type == "red":
        won = color == "red"
        multiplier = COLOR_MULTIPLIER
        bet_value: int | str = "red"
    elif bet_type == "black":
        won = color == "black"
        multiplier = COLOR_MULTIPLIER
        bet_value = "black"
    else:
        won = sector == number
        multiplier = NUMBER_MULTIPLIER
        bet_value = int(number) if number is not None else -1

    payout = int(round(bet_cents * multiplier)) if won else 0
    entry = {"sector": sector, "color": color}
    _history.append(entry)

    return {
        "sector": sector,
        "index": index,
        "color": color,
        "bet_type": bet_type,
        "bet_value": bet_value,
        "win": won,
        "multiplier": multiplier if won else 0.0,
        "potential_multiplier": multiplier,
        "payout_cents": payout,
        "history": history(),
    }
