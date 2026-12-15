"""Plinko: честные 50/50 шаги по треугольнику, таблицы с RTP ≈ 97%.

Таблицы сгенерированы tools/gen_plinko.py: множитель зависит от числа
правых шагов (биномиальное распределение).
"""

from __future__ import annotations

import random
from math import comb
from typing import Any

RNG = random.SystemRandom()

ROWS_OPTIONS = (8, 10, 12, 14, 16)
RISKS = ("low", "medium", "high")

PLINKO_TABLES: dict[tuple[int, str], list[float]] = {
    (8, "low"): [2.7, 1.86, 1.28, 0.89, 0.61, 0.89, 1.28, 1.86, 2.7],
    (8, "medium"): [5.53, 2.84, 1.46, 0.75, 0.38, 0.75, 1.46, 2.84, 5.53],
    (8, "high"): [10.6, 4.0, 1.51, 0.57, 0.22, 0.57, 1.51, 4.0, 10.6],
    (10, "low"): [3.65, 2.52, 1.73, 1.2, 0.82, 0.57, 0.82, 1.2, 1.73, 2.52, 3.65],
    (10, "medium"): [9.33, 4.78, 2.45, 1.26, 0.64, 0.33, 0.64, 1.26, 2.45, 4.78, 9.33],
    (10, "high"): [21.49, 8.11, 3.06, 1.16, 0.44, 0.2, 0.44, 1.16, 3.06, 8.11, 21.49],
    (12, "low"): [4.97, 3.43, 2.37, 1.63, 1.13, 0.78, 0.54, 0.78, 1.13, 1.63, 2.37, 3.43, 4.97],
    (12, "medium"): [15.93, 8.17, 4.19, 2.15, 1.1, 0.56, 0.29, 0.56, 1.1, 2.15, 4.19, 8.17, 15.93],
    (12, "high"): [44.14, 16.66, 6.29, 2.37, 0.89, 0.34, 0.2, 0.34, 0.89, 2.37, 6.29, 16.66, 44.14],
    (14, "low"): [6.83, 4.71, 3.25, 2.24, 1.55, 1.07, 0.73, 0.51, 0.73, 1.07, 1.55, 2.24, 3.25, 4.71, 6.83],
    (14, "medium"): [27.22, 13.96, 7.16, 3.67, 1.88, 0.97, 0.49, 0.25, 0.49, 0.97, 1.88, 3.67, 7.16, 13.96, 27.22],
    (14, "high"): [91.68, 34.6, 13.05, 4.93, 1.86, 0.7, 0.26, 0.2, 0.26, 0.7, 1.86, 4.93, 13.05, 34.6, 91.68],
    (16, "low"): [9.37, 6.46, 4.45, 3.07, 2.12, 1.46, 1.01, 0.7, 0.48, 0.7, 1.01, 1.46, 2.12, 3.07, 4.45, 6.46, 9.37],
    (16, "medium"): [46.66, 23.93, 12.27, 6.29, 3.23, 1.65, 0.85, 0.44, 0.22, 0.44, 0.85, 1.65, 3.23, 6.29, 12.27, 23.93, 46.66],
    (16, "high"): [190.15, 71.75, 27.08, 10.22, 3.86, 1.46, 0.55, 0.21, 0.2, 0.21, 0.55, 1.46, 3.86, 10.22, 27.08, 71.75, 190.15],
}


def table_rtp(rows: int, risk: str) -> float:
    table = PLINKO_TABLES[(rows, risk)]
    probs = [comb(rows, k) / 2**rows for k in range(rows + 1)]
    return sum(p * m for p, m in zip(probs, table))


def public_tables() -> dict[str, Any]:
    return {
        "rows": list(ROWS_OPTIONS),
        "risks": list(RISKS),
        "tables": {
            str(rows): {risk: PLINKO_TABLES[(rows, risk)] for risk in RISKS}
            for rows in ROWS_OPTIONS
        },
        "rtp": {risk: round(table_rtp(16, risk) * 100, 2) for risk in RISKS},
    }


def drop(bet_cents: int, rows: int, risk: str) -> dict[str, Any]:
    if rows not in ROWS_OPTIONS:
        raise ValueError("bad rows")
    if risk not in RISKS:
        raise ValueError("bad risk")
    path = [RNG.randint(0, 1) for _ in range(rows)]
    bucket = sum(path)
    multiplier = PLINKO_TABLES[(rows, risk)][bucket]
    payout = int(round(bet_cents * multiplier))
    return {
        "rows": rows,
        "risk": risk,
        "path": path,
        "bucket": bucket,
        "multiplier": multiplier,
        "bet_cents": bet_cents,
        "payout_cents": payout,
        "table": PLINKO_TABLES[(rows, risk)],
    }
