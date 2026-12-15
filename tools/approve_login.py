"""Подтверждение кода входа из консоли — для локальной проверки без Telegram.

Экран входа в приложении/PWA показывает код, который обычно подтверждают
кнопкой в боте. Этот скрипт делает то же самое напрямую в БД, чтобы прогнать
вход end-to-end на своей машине.

    .\\.venv\\Scripts\\python.exe tools\\approve_login.py WMYYM55E
    .\\.venv\\Scripts\\python.exe tools\\approve_login.py WMYYM55E --id 555000999 --name Tester

Работает только с локальным файлом БД: на сервере код подтверждает бот.
"""

from __future__ import annotations

import argparse
import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app import device_login  # noqa: E402
from app.db import db  # noqa: E402


async def run(code: str, user_id: int, name: str, username: str) -> int:
    await db.connect()
    try:
        result = await device_login.approve(
            code, {"id": user_id, "first_name": name, "username": username}
        )
    finally:
        await db.close()

    if result == "ok":
        print(f"OK: код {device_login.normalize(code)} подтверждён за {name} ({user_id})")
        return 0
    hints = {
        "unknown": "такого кода нет — проверь символы или запроси новый на экране входа",
        "expired": "код просрочен — на экране входа нажми «Новый код»",
        "used": "код уже использован",
    }
    print(f"FAIL: {result} — {hints.get(result, '')}")
    return 1


def main() -> int:
    parser = argparse.ArgumentParser(description="Подтвердить код входа локально")
    parser.add_argument("code", help="код с экрана входа, например WMYYM55E")
    parser.add_argument("--id", type=int, default=555_000_999, help="Telegram id тестового аккаунта")
    parser.add_argument("--name", default="Local Tester", help="имя аккаунта")
    parser.add_argument("--username", default="local_tester", help="username без @")
    args = parser.parse_args()
    return asyncio.run(run(args.code, args.id, args.name, args.username))


if __name__ == "__main__":
    raise SystemExit(main())
