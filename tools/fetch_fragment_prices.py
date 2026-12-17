"""Снимает медиану цен последних продаж коллекции подарков на Fragment.

Использование:
    .venv\\Scripts\\python.exe tools\\fetch_fragment_prices.py artisanbrick bondedring ...

Для каждого slug открывается https://fragment.com/gifts/<slug>?filter=sold,
из карточек «Sold» берутся первые 60 цен в TON и считается медиана —
та же методика, что использовалась для исходных 15 подарков в app/gifts.py.
Результат печатается в JSON; опцией --out можно сохранить его в файл.
"""

from __future__ import annotations

import argparse
import json
import re
import statistics
import sys
import urllib.request
from typing import Any

UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)
CARD_RE = re.compile(
    r'<a href="/gift/(?P<href>[a-z0-9]+-\d+)\?filter=sold".*?'
    r'<span class="item-name">(?P<name>[^<]+)</span>.*?'
    r'<div class="tm-grid-item-value[^"]*">(?P<price>[\d.,]+)</div>.*?'
    r'<div class="tm-grid-item-status[^"]*">(?P<status>[^<]+)</div>',
    re.S,
)
LIMIT = 60


def fetch(slug: str, timeout: float = 30.0) -> dict[str, Any]:
    url = f"https://fragment.com/gifts/{slug}?filter=sold"
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        html = resp.read().decode("utf-8", "ignore")

    prices: list[float] = []
    name = ""
    for match in CARD_RE.finditer(html):
        if match.group("status").strip().lower() != "sold":
            continue
        name = name or match.group("name").strip()
        raw = match.group("price").replace(",", "").strip()
        try:
            prices.append(float(raw))
        except ValueError:
            continue
        if len(prices) >= LIMIT:
            break
    if not prices:
        return {"slug": slug, "error": "нет продаж с ценой"}
    return {
        "slug": slug,
        "name": name,
        "count": len(prices),
        "median_ton": statistics.median(prices),
        "min_ton": min(prices),
        "max_ton": max(prices),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("slugs", nargs="+", help="slug коллекции Fragment")
    parser.add_argument("--out", help="путь к JSON-файлу с результатами")
    args = parser.parse_args()

    results = []
    for slug in args.slugs:
        try:
            result = fetch(slug)
        except Exception as exc:  # сетевой сбой не должен рушить всю выборку
            result = {"slug": slug, "error": str(exc)}
        results.append(result)
        print(json.dumps(result, ensure_ascii=False))
        sys.stdout.flush()

    if args.out:
        with open(args.out, "w", encoding="utf-8") as handle:
            json.dump(results, handle, ensure_ascii=False, indent=2)
            handle.write("\n")


if __name__ == "__main__":
    main()
