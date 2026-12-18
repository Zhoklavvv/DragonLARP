"""Проверка админ-пополнения /topup без Telegram и без рабочей БД.

Запуск: .venv\\Scripts\\python.exe tools\\admin_topup_test.py
"""

from __future__ import annotations

import asyncio
import json
import os
import sys
import tempfile
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
TMP_DIR = Path(tempfile.mkdtemp(prefix="dragon_admin_topup_"))
os.environ["DATABASE_PATH"] = str(TMP_DIR / "test.db")
sys.path.insert(0, str(BASE_DIR))

from app import admin_ops, bot, config, economy  # noqa: E402
from app.db import db  # noqa: E402

OWNER_ID = 6646618952
PLAYER_ID = 5122655641


class FakeUser:
    def __init__(self, user_id: int) -> None:
        self.id = user_id
        self.first_name = f"User{user_id}"
        self.username = f"user{user_id}"


class FakeMessage:
    def __init__(self, user_id: int, text: str) -> None:
        self.from_user = FakeUser(user_id)
        self.text = text
        self.replies: list[str] = []

    async def answer(self, text: str, **_kwargs: object) -> None:
        self.replies.append(text)


def check_parser() -> int:
    rate = 90.0
    count = 0

    def expect(text: str, actor: int, **want: object) -> admin_ops.TopupRequest:
        nonlocal count
        req = admin_ops.parse_topup_request(text, actor, rate)
        for key, value in want.items():
            assert getattr(req, key) == value, (text, key, getattr(req, key), value)
        count += 1
        return req

    expect("/topup 5122655641 500000", OWNER_ID,
           user_id=PLAYER_ID, cents=555556, currency="RUB", amount=500000.0)
    expect("/topup 5122655641 100$", OWNER_ID,
           user_id=PLAYER_ID, cents=10000, currency="USD", amount=100.0)
    expect("/topup 5122655641 $100", OWNER_ID,
           user_id=PLAYER_ID, cents=10000, currency="USD", amount=100.0)
    expect("/topup 100 usd", OWNER_ID,
           user_id=OWNER_ID, cents=10000, currency="USD", amount=100.0)
    expect("/topup 1млн", OWNER_ID,
           user_id=OWNER_ID, cents=1111111, currency="RUB", amount=1000000.0)
    expect("/topup 300к", OWNER_ID,
           user_id=OWNER_ID, cents=333333, currency="RUB", amount=300000.0)
    expect("/topup 5122655641 1,5к", OWNER_ID,
           user_id=PLAYER_ID, cents=1667, currency="RUB", amount=1500.0)
    expect("/topup 5122655641 500круб", OWNER_ID,
           user_id=PLAYER_ID, cents=555556, currency="RUB", amount=500000.0)
    expect("/topup 5122655641 2,5 млн", OWNER_ID,
           user_id=PLAYER_ID, cents=2777778, currency="RUB", amount=2500000.0)
    expect("/topup 5122655641 100 долларов", OWNER_ID,
           user_id=PLAYER_ID, cents=10000, currency="USD", amount=100.0)
    expect("/topup 5122655641 500 000", OWNER_ID,
           user_id=PLAYER_ID, cents=555556, currency="RUB", amount=500000.0)
    expect("/topup 1 000 000", OWNER_ID,
           user_id=OWNER_ID, cents=1111111, currency="RUB", amount=1000000.0)
    expect("/topup 500к", OWNER_ID,
           user_id=OWNER_ID, cents=555556, currency="RUB", amount=500000.0)
    expect("/topup 2млрд", OWNER_ID,
           user_id=OWNER_ID, cents=2222222222, currency="RUB", amount=2000000000.0)
    expect("/topup 99млрд", OWNER_ID,
           user_id=OWNER_ID, cents=110000000000, currency="RUB", amount=99000000000.0)

    # Публичная форма: пополняем только вызвавшего, ID-токен не отделяется.
    def self_expect(text: str, actor: int, **want: object) -> None:
        nonlocal count
        req = admin_ops.parse_topup_request(
            text, actor, rate, allow_target_id=False
        )
        for key, value in want.items():
            assert getattr(req, key) == value, (text, key, getattr(req, key), value)
        count += 1

    self_expect("/topup 500000", 999,
                user_id=999, cents=555556, currency="RUB", amount=500000.0)
    self_expect("/topup@dragonlarp_bot 100$", 999,
                user_id=999, cents=10000, currency="USD", amount=100.0)
    self_expect("/topup 1 000 000", 999,
                user_id=999, cents=1111111, currency="RUB", amount=1000000.0)
    self_expect("/topup 100млрд", 999,
                user_id=999, cents=111111111111, currency="RUB", amount=100000000000.0)
    self_expect("/topup 100000000000", 999,
                user_id=999, cents=111111111111, currency="RUB", amount=100000000000.0)

    for bad in (
        "/topup",
        "/topup abc",
        "/topup 5122655641",
        "/topup 5122655641 0",
        "/topup 5122655641 -5",
        "/topup 5122655641 10 usd rub",
        "/topup 99999999999999999",  # выше безопасного предела центов
    ):
        try:
            admin_ops.parse_topup_request(bad, OWNER_ID, rate)
        except admin_ops.TopupError:
            count += 1
        else:
            raise AssertionError(f"expected TopupError for {bad!r}")
    return count


async def check_bot() -> int:
    count = 0
    assert OWNER_ID in config.ADMIN_IDS, config.ADMIN_IDS
    await db.connect()
    await economy.ensure_user({
        "id": PLAYER_ID, "username": "vanyakiller777", "first_name": "Vanya",
    })

    # 1. Любой игрок пополняет себя сам (даже если ещё не открывал Mini App).
    msg = FakeMessage(999, "/topup 100000")
    await bot._cmd_topup(msg)
    reply = msg.replies[-1]
    assert "Баланс пополнен" in reply and "+$1 111.11" in reply, reply
    row = await db.fetchone("SELECT balance_cents FROM users WHERE id = ?", (999,))
    assert int(row["balance_cents"]) == config.START_BALANCE_CENTS + 111111
    tx = await db.fetchone(
        "SELECT kind, amount_cents, meta FROM transactions WHERE user_id = ? "
        "ORDER BY id DESC LIMIT 1", (999,),
    )
    meta = json.loads(tx["meta"])
    assert tx["kind"] == "topup" and meta["source"] == "self", meta
    assert meta["admin_id"] == 999, meta
    count += 1

    # 1b. Игрок не может пополнить чужой ID, написав его первым токеном.
    msg = FakeMessage(999, f"/topup {PLAYER_ID} 500000")
    await bot._cmd_topup(msg)
    assert "Нельзя указать ID" in msg.replies[-1], msg.replies[-1]
    row = await db.fetchone("SELECT balance_cents FROM users WHERE id = ?", (PLAYER_ID,))
    assert int(row["balance_cents"]) == config.START_BALANCE_CENTS
    count += 1

    # 2. Владелец пополняет игрока по ID.
    msg = FakeMessage(OWNER_ID, f"/topup {PLAYER_ID} 500000")
    await bot._cmd_topup(msg)
    reply = msg.replies[-1]
    assert "Баланс пополнен" in reply and "vanyakiller777" in reply, reply
    assert "$5 680.56" in reply, reply
    assert "+$5 555.56" in reply and "500 000 ₽" in reply, reply
    row = await db.fetchone("SELECT balance_cents FROM users WHERE id = ?", (PLAYER_ID,))
    assert int(row["balance_cents"]) == 12500 + 555556
    tx = await db.fetchone(
        "SELECT kind, amount_cents, meta FROM transactions WHERE user_id = ? "
        "ORDER BY id DESC LIMIT 1", (PLAYER_ID,),
    )
    meta = json.loads(tx["meta"])
    assert tx["kind"] == "topup" and int(tx["amount_cents"]) == 555556
    assert meta["source"] == "bot" and meta["admin_id"] == OWNER_ID, meta
    count += 1

    # 3. Владелец пополняет сам себя без ID (в долларах).
    await economy.ensure_user({
        "id": OWNER_ID, "username": "KP0BOCOC", "first_name": "Owner",
    })
    msg = FakeMessage(OWNER_ID, "/topup 100$")
    await bot._cmd_topup(msg)
    reply = msg.replies[-1]
    assert "KP0BOCOC" in reply and "$125.00" in reply, reply  # было
    assert "$225.00" in reply and "+$100.00" in reply, reply
    row = await db.fetchone("SELECT balance_cents FROM users WHERE id = ?", (OWNER_ID,))
    assert int(row["balance_cents"]) == 12500 + 10000
    count += 1

    # 4. Несуществующий игрок.
    msg = FakeMessage(OWNER_ID, "/topup 777777777 1000")
    await bot._cmd_topup(msg)
    assert "не найден" in msg.replies[-1], msg.replies[-1]
    count += 1

    # 5. Ошибка формата у админа — подсказка, баланс не меняется.
    msg = FakeMessage(OWNER_ID, "/topup 5122655641 abc")
    await bot._cmd_topup(msg)
    assert "⚠️" in msg.replies[-1] and "/topup" in msg.replies[-1], msg.replies[-1]
    count += 1

    # 6. /help: подсказка про /topup есть у всех, админская форма — только у владельца.
    msg = FakeMessage(OWNER_ID, "/help")
    await bot._cmd_help(msg)
    assert "/topup ID" in msg.replies[-1], msg.replies[-1]
    msg = FakeMessage(999, "/help")
    await bot._cmd_help(msg)
    assert "/topup СУММА" in msg.replies[-1], msg.replies[-1]
    assert "/topup ID" not in msg.replies[-1], msg.replies[-1]
    count += 1

    await db.close()
    return count


async def main() -> int:
    parser_checks = check_parser()
    bot_checks = await check_bot()
    print(f"ADMIN TOPUP TEST OK (parser {parser_checks}, bot/db {bot_checks})")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
