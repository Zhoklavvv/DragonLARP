"""Подбор paytable слотов: RTP и частота выигрыша.

Запуск: python tools/tune_slots.py
"""

from __future__ import annotations

import random
import sys
from collections import Counter

sys.stdout.reconfigure(encoding="utf-8")

TIERS = [10, 12, 14, 17, 21, 25]

SYMBOLS = [
    (16, [0.10, 0.25, 0.60, 1.50, 4.00, 8.00]),
    (15, [0.15, 0.35, 0.80, 2.00, 5.00, 10.00]),
    (14, [0.20, 0.50, 1.20, 3.00, 7.00, 14.00]),
    (13, [0.30, 0.70, 1.60, 4.00, 10.00, 20.00]),
    (12, [0.40, 1.00, 2.20, 5.50, 14.00, 28.00]),
    (10, [0.70, 1.60, 3.50, 8.50, 22.00, 44.00]),
    (8, [1.20, 2.80, 6.00, 15.00, 38.00, 76.00]),
    (7, [2.00, 4.50, 10.00, 24.00, 60.00, 120.00]),
    (5, [4.00, 9.00, 20.00, 50.00, 120.00, 240.00]),
]


def simulate(symbols, tiers, n=300_000, seed=1337):
    population = [i for i, (w, _) in enumerate(symbols) for _ in range(w)]
    rng = random.Random(seed)
    total = 0.0
    hit = 0
    big = 0
    by_sym = Counter()
    max_seen = 0.0
    for _ in range(n):
        counts = Counter(rng.choice(population) for _ in range(49))
        pay = 0.0
        for sym, count in counts.items():
            idx = -1
            for i, t in enumerate(tiers):
                if count >= t:
                    idx = i
            if idx >= 0:
                p = symbols[sym][1][idx]
                pay += p
                by_sym[sym] += p
        total += pay
        if pay > 0:
            hit += 1
        if pay >= 10:
            big += 1
        max_seen = max(max_seen, pay)
    return total / n, hit / n, big / n, by_sym, max_seen


def main() -> None:
    rtp, hit, big, by_sym, max_seen = simulate(SYMBOLS, TIERS)
    print(f"base RTP={rtp:.4f} hit={hit:.4f} 10x+={big:.5f} max={max_seen:.1f}")
    scale = 0.96 / rtp
    print(f"scale={scale:.4f}")
    scaled = [(w, [round(p * scale, 2) for p in pays]) for w, pays in SYMBOLS]
    for (w, pays) in scaled:
        print(w, pays)
    rtp2, hit2, big2, by_sym2, max2 = simulate(scaled, TIERS)
    print(f"scaled RTP={rtp2:.4f} hit={hit2:.4f} 10x+={big2:.5f} max={max2:.1f}")
    print("  " + " ".join(f"s{i}:{by_sym2[i] / 300000:.3f}" for i in range(len(SYMBOLS))))


if __name__ == "__main__":
    main()
