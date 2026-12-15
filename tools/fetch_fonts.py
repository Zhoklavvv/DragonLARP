"""Скачивает Manrope/Unbounded с Google Fonts в webapp/assets/fonts.

Google Fonts остаётся внешней точкой отказа: в Telegram WebView блокирующая
таблица стилей может держать загрузку страницы. Скрипт сохраняет woff2 и
генерирует локальный css/fonts.css, чтобы приложение не зависело от CDN.

Запуск: .venv\\Scripts\\python.exe tools\\fetch_fonts.py
"""

from __future__ import annotations

import re
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FONT_DIR = ROOT / "webapp" / "assets" / "fonts"
CSS_OUT = ROOT / "webapp" / "css" / "fonts.css"

FAMILIES = (
    "family=Manrope:wght@400;500;600;700;800",
    "family=Unbounded:wght@600;700;800",
)
URL = "https://fonts.googleapis.com/css2?" + "&".join(FAMILIES) + "&display=swap"
UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)
KEEP_SUBSETS = {"cyrillic-ext", "cyrillic", "latin-ext", "latin"}


def fetch(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=40) as resp:
        return resp.read()


def main() -> int:
    css = fetch(URL).decode("utf-8")
    blocks = re.split(r"(?=/\*)", css)
    out: list[str] = []
    downloads: dict[str, str] = {}
    for block in blocks:
        subset_match = re.match(r"/\*\s*([a-z-]+)\s*\*/", block)
        if not subset_match:
            continue
        subset = subset_match.group(1)
        if subset not in KEEP_SUBSETS:
            continue
        face_match = re.search(r"@font-face\s*\{.*?\}", block, re.S)
        if not face_match:
            continue
        face = face_match.group(0)
        url_match = re.search(r"url\((https://fonts\.gstatic\.com/[^)]+)\)", face)
        if not url_match:
            continue
        remote = url_match.group(1)
        name = remote.rsplit("/", 1)[-1]
        local = f"/assets/fonts/{name}"
        face = face.replace(remote, local)
        out.append(face)
        downloads[name] = remote

    FONT_DIR.mkdir(parents=True, exist_ok=True)
    for name, remote in downloads.items():
        path = FONT_DIR / name
        if path.is_file() and path.stat().st_size > 0:
            continue
        data = fetch(remote)
        if not data:
            raise RuntimeError(f"empty font: {remote}")
        path.write_bytes(data)
        print(f"saved {name} ({len(data)} bytes)")

    header = "/* Локальные Manrope/Unbounded. Сгенерировано tools/fetch_fonts.py. */\n\n"
    CSS_OUT.write_text(header + "\n\n".join(out) + "\n", encoding="utf-8")
    print(f"faces: {len(out)}, files: {len(downloads)}, css: {CSS_OUT}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
