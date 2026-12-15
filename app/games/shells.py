"""Напёрстки: 3, 5 или 8 чаш и шарик под одной.

Игрок платит ставку, чаши перемешиваются, затем он выбирает чашу. Угадал —
ставка возвращается с множителем, нет — ставка сгорает:

    M(cups) = 0.97 × cups      (3 → ×2.91, 5 → ×4.85, 8 → ×7.76)

RTP на любой ставке 97%. Позиция шарика выбирается при старте и не отдаётся
клиенту, пока игра активна; ответ на выбор чаши раскрывает её.
"""

from __future__ import annotations

import random
import time
from typing import Any

from .. import economy
from ..db import db

CUPS_OPTIONS = (3, 5, 8)
RTP = 0.97
RNG = random.SystemRandom()


def multiplier_for(cups: int) -> float:
    return round(RTP * cups, 2)


MULTIPLIERS = {cups: multiplier_for(cups) for cups in CUPS_OPTIONS}


def public_options() -> list[dict[str, Any]]:
    return [
        {
            "cups": cups,
            "multiplier": MULTIPLIERS[cups],
            "chance": round(1 / cups, 6),
            "rtp": round(MULTIPLIERS[cups] / cups, 6),
        }
        for cups in CUPS_OPTIONS
    ]


def _state(row: dict[str, Any]) -> dict[str, Any]:
    cups = int(row["cups"])
    status = row["status"]
    revealed = status != "active"
    multiplier = MULTIPLIERS.get(cups, 0.0)
    return {
        "id": int(row["id"]),
        "bet_cents": int(row["bet_cents"]),
        "cups": cups,
        "status": status,
        "multiplier": multiplier,
        "chance": round(1 / cups, 6) if cups else 0.0,
        "potential_payout_cents": int(round(int(row["bet_cents"]) * multiplier)),
        "payout_cents": int(row["payout_cents"] or 0),
        "picked_cup": int(row["picked_cup"]) if row["picked_cup"] is not None else None,
        "winning_cup": int(row["winning_cup"]) if revealed else None,
        "won": status == "won",
    }


async def _load_game(conn: Any, game_id: int, user_id: int) -> dict[str, Any] | None:
    cur = await conn.execute(
        "SELECT * FROM shells_games WHERE id = ? AND user_id = ?", (game_id, user_id)
    )
    row = await cur.fetchone()
    await cur.close()
    return dict(row) if row else None


async def active_game(user_id: int) -> dict[str, Any] | None:
    row = await db.fetchone(
        "SELECT * FROM shells_games WHERE user_id = ? AND status = 'active' "
        "ORDER BY id DESC LIMIT 1",
        (user_id,),
    )
    return dict(row) if row else None


async def start(
    user_id: int, bet_cents: int, cups: int
) -> tuple[dict[str, Any] | None, dict[str, Any] | None, str | None]:
    """Создаёт раунд и прячет шарик под случайной чашей."""
    if cups not in CUPS_OPTIONS:
        return None, None, "Выбери 3, 5 или 8 чаш"
    now = time.time()
    async with db.tx() as conn:
        row = await economy.fetch_locked(conn, user_id)
        if row is None:
            raise KeyError("user not found")
        row, _ = await economy.accrue_locked(conn, row, now)

        active = None
        cur = await conn.execute(
            "SELECT * FROM shells_games WHERE user_id = ? AND status = 'active' LIMIT 1",
            (user_id,),
        )
        active = await cur.fetchone()
        await cur.close()
        if active is not None:
            return _state(dict(active)), row, "Сначала заверши текущую игру"

        balance = int(row["balance_cents"])
        if balance < bet_cents:
            return None, row, "Недостаточно средств"

        multiplier = MULTIPLIERS[cups]
        await conn.execute(
            "UPDATE users SET balance_cents = balance_cents - ?, "
            "total_wagered_cents = total_wagered_cents + ? WHERE id = ?",
            (bet_cents, bet_cents, user_id),
        )
        await economy.record_tx(
            conn,
            user_id,
            "shells_bet",
            -bet_cents,
            {"cups": cups, "multiplier": multiplier},
        )
        winning_cup = RNG.randrange(cups)
        cur = await conn.execute(
            "INSERT INTO shells_games "
            "(user_id, bet_cents, cups, winning_cup, status, created_at) "
            "VALUES (?,?,?,?,?,?)",
            (user_id, bet_cents, cups, winning_cup, "active", now),
        )
        game_id = cur.lastrowid
        await cur.close()

    game_row = await db.fetchone("SELECT * FROM shells_games WHERE id = ?", (game_id,))
    assert game_row is not None
    user_row = await economy.get_row(user_id)
    return _state(dict(game_row)), user_row, None


async def pick(
    user_id: int, game_id: int, cup: int
) -> tuple[dict[str, Any] | None, dict[str, Any] | None, str | None]:
    """Открывает выбранную чашу и завершает раунд."""
    now = time.time()
    async with db.tx() as conn:
        game = await _load_game(conn, game_id, user_id)
        if game is None:
            return None, None, "Игра не найдена"
        if game["status"] != "active":
            return _state(game), None, "Игра уже завершена"

        cups = int(game["cups"])
        if not 0 <= cup < cups:
            return _state(game), None, "Такой чаши нет"

        row = await economy.fetch_locked(conn, user_id)
        if row is None:
            raise KeyError("user not found")
        row, _ = await economy.accrue_locked(conn, row, now)

        winning = int(game["winning_cup"])
        bet = int(game["bet_cents"])
        multiplier = MULTIPLIERS[cups]
        won = cup == winning
        payout = int(round(bet * multiplier)) if won else 0

        await conn.execute(
            "UPDATE shells_games SET status = ?, picked_cup = ?, payout_cents = ?, "
            "ended_at = ? WHERE id = ?",
            ("won" if won else "lost", cup, payout, now, game_id),
        )
        if payout > 0:
            await conn.execute(
                "UPDATE users SET balance_cents = balance_cents + ?, "
                "total_earned_cents = total_earned_cents + ? WHERE id = ?",
                (payout, payout, user_id),
            )
            await economy.record_tx(
                conn,
                user_id,
                "shells_win",
                payout,
                {"cups": cups, "cup": cup, "multiplier": multiplier},
            )

    game_row = await db.fetchone("SELECT * FROM shells_games WHERE id = ?", (game_id,))
    assert game_row is not None
    user_row = await economy.get_row(user_id)
    return _state(dict(game_row)), user_row, None
