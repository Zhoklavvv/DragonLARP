"""Генерирует таблицы множителей Plinko с RTP ~97% и печатает Python-литерал."""

from __future__ import annotations

import math
from math import comb

RISK_R = {"low": 1.45, "medium": 1.95, "high": 2.65}


def binom_probs(n: int) -> list[float]:
    return [comb(n, k) / 2**n for k in range(n + 1)]


def rtp_for(n: int, r: float, c: float) -> tuple[float, list[float]]:
    probs = binom_probs(n)
    mults = [max(0.2, round(c * (r ** abs(k - n / 2)), 2)) for k in range(n + 1)]
    return sum(p * m for p, m in zip(probs, mults)), mults


def solve(n: int, r: float, target: float = 0.97) -> tuple[float, list[float]]:
    lo, hi = 0.01, 10.0
    for _ in range(100):
        mid = (lo + hi) / 2
        rtp, _ = rtp_for(n, r, mid)
        if rtp < target:
            lo = mid
        else:
            hi = mid
    rtp, mults = rtp_for(n, r, (lo + hi) / 2)
    return rtp, mults


def main() -> None:
    print("PLINKO_TABLES = {")
    for n in (8, 10, 12, 14, 16):
        for risk, r in RISK_R.items():
            rtp, mults = solve(n, r)
            print(f"    ({n}, {risk!r}): {mults},  # RTP={rtp:.4f}")
    print("}")


if __name__ == "__main__":
    main()
