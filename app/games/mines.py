"""Miner (Mines): поле 5×5, мины, растущий множитель и кэшаут.

RTP 97%: множитель = 0.97 * C(25, k) / C(25 - mines, k).
"""

from __future__ import annotations

import json
import random
import time
from typing import Any

from .. import economy
from ..db import db

GRID_SIZE = 5
CELLS = GRID_SIZE * GRID_SIZE
RNG = random.SystemRandom()
MAX_MULT = 10_000.0


def multiplier(mines: int, safe: int) -> float:
    if safe <= 0:
        return 1.0
    value = 0.97
    for i in range(safe):
        value *= (CELLS - i) / (CELLS - mines - i)
    return round(min(MAX_MULT, value), 2)


def _state(row: dict[str, Any]) -> dict[str, Any]:
    revealed = json.loads(row["revealed"])
    mines = int(row["mines"])
    safe = len(revealed)
    max_safe = CELLS - mines
    status = row["status"]
    if status == "active":
        current = multiplier(mines, safe)
        next_mult = multiplier(mines, safe + 1) if safe < max_safe else None
        potential = int(round(int(row["bet_cents"]) * current))
    else:
        current = multiplier(mines, safe) if status == "won" else 0.0
        next_mult = None
        potential = int(row["payout_cents"] or 0)
    return {
        "id": int(row["id"]),
        "bet_cents": int(row["bet_cents"]),
        "mines": mines,
        "revealed": revealed,
        "status": status,
        "safe_picks": safe,
        "max_safe": max_safe,
        "multiplier": current,
        "next_multiplier": next_mult,
        "potential_payout_cents": potential,
        "payout_cents": int(row["payout_cents"] or 0),
        "mine_positions": (
            json.loads(row["mine_positions"])
            if status != "active" and row.get("mine_positions")
            else None
        ),
    }


async def _load_game(conn: Any, game_id: int, user_id: int) -> dict[str, Any] | None:
    cur = await conn.execute(
        "SELECT * FROM mines_games WHERE id = ? AND user_id = ?", (game_id, user_id)
    )
    row = await cur.fetchone()
    await cur.close()
    return dict(row) if row else None


async def active_game(user_id: int) -> dict[str, Any] | None:
    row = await db.fetchone(
        "SELECT * FROM mines_games WHERE user_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1",
        (user_id,),
    )
    return dict(row) if row else None


async def start(
    user_id: int, bet_cents: int, mines_count: int
) -> tuple[dict[str, Any] | None, dict[str, Any] | None, str | None]:
    """Возвращает (game_state, user_row, error)."""
    now = time.time()
    positions = RNG.sample(range(CELLS), mines_count)
    async with db.tx() as conn:
        row = await economy.fetch_locked(conn, user_id)
        if row is None:
            raise KeyError("user not found")
        row, _ = await economy.accrue_locked(conn, row, now)

        cur = await conn.execute(
            "SELECT id, bet_cents, mines, revealed, status, payout_cents FROM mines_games "
            "WHERE user_id = ? AND status = 'active' LIMIT 1",
            (user_id,),
        )
        active = await cur.fetchone()
        await cur.close()
        if active is not None:
            return _state(dict(active)), row, "Сначала заверши текущую игру"

        if int(row["balance_cents"]) < bet_cents:
            return None, row, "Недостаточно средств"

        await conn.execute(
            "UPDATE users SET balance_cents = balance_cents - ?, total_wagered_cents = total_wagered_cents + ? WHERE id = ?",
            (bet_cents, bet_cents, user_id),
        )
        await economy.record_tx(conn, user_id, "mines_bet", -bet_cents, {"mines": mines_count})
        cur = await conn.execute(
            "INSERT INTO mines_games (user_id, bet_cents, mines, mine_positions, revealed, status, created_at) "
            "VALUES (?,?,?,?,?,?,?)",
            (user_id, bet_cents, mines_count, json.dumps(positions), "[]", "active", now),
        )
        game_id = cur.lastrowid
        await cur.close()
        row["balance_cents"] = int(row["balance_cents"]) - bet_cents

    game = await db.fetchone("SELECT * FROM mines_games WHERE id = ?", (game_id,))
    assert game is not None
    return _state(dict(game)), row, None


async def reveal(
    user_id: int, game_id: int, cell: int
) -> tuple[dict[str, Any] | None, dict[str, Any] | None, str | None, bool]:
    """Возвращает (game_state, user_row, error, hit_mine)."""
    now = time.time()
    async with db.tx() as conn:
        game = await _load_game(conn, game_id, user_id)
        if game is None:
            return None, None, "Игра не найдена", False
        if game["status"] != "active":
            return _state(game), None, "Игра уже завершена", False

        revealed: list[int] = json.loads(game["revealed"])
        if cell in revealed:
            return _state(game), None, "Клетка уже открыта", False

        row = await economy.fetch_locked(conn, user_id)
        if row is None:
            raise KeyError("user not found")
        row, _ = await economy.accrue_locked(conn, row, now)

        mines: list[int] = json.loads(game["mine_positions"])
        mines_count = int(game["mines"])
        bet = int(game["bet_cents"])
        hit_mine = cell in mines

        if hit_mine:
            await conn.execute(
                "UPDATE mines_games SET status = 'lost', payout_cents = 0, ended_at = ? WHERE id = ?",
                (now, game_id),
            )
            game["status"] = "lost"
            game["payout_cents"] = 0
            game["ended_at"] = now
            return _state(game), row, None, True

        revealed.append(cell)
        max_safe = CELLS - mines_count
        if len(revealed) >= max_safe:
            payout = int(round(bet * multiplier(mines_count, len(revealed))))
            await conn.execute(
                "UPDATE mines_games SET revealed = ?, status = 'won', payout_cents = ?, ended_at = ? WHERE id = ?",
                (json.dumps(revealed), payout, now, game_id),
            )
            await conn.execute(
                "UPDATE users SET balance_cents = balance_cents + ?, total_earned_cents = total_earned_cents + ? WHERE id = ?",
                (payout, payout, user_id),
            )
            await economy.record_tx(
                conn, user_id, "mines_win", payout, {"mines": mines_count, "safe": len(revealed)}
            )
            game["revealed"] = json.dumps(revealed)
            game["status"] = "won"
            game["payout_cents"] = payout
            game["ended_at"] = now
            row["balance_cents"] = int(row["balance_cents"]) + payout
            row["total_earned_cents"] = int(row["total_earned_cents"]) + payout
        else:
            await conn.execute(
                "UPDATE mines_games SET revealed = ? WHERE id = ?", (json.dumps(revealed), game_id)
            )
            game["revealed"] = json.dumps(revealed)

        return _state(game), row, None, False


async def cashout(
    user_id: int, game_id: int
) -> tuple[dict[str, Any] | None, dict[str, Any] | None, str | None]:
    now = time.time()
    async with db.tx() as conn:
        game = await _load_game(conn, game_id, user_id)
        if game is None:
            return None, None, "Игра не найдена"
        if game["status"] != "active":
            return _state(game), None, "Игра уже завершена"

        row = await economy.fetch_locked(conn, user_id)
        if row is None:
            raise KeyError("user not found")
        row, _ = await economy.accrue_locked(conn, row, now)

        mines_count = int(game["mines"])
        bet = int(game["bet_cents"])
        safe = len(json.loads(game["revealed"]))
        payout = int(round(bet * multiplier(mines_count, safe)))
        await conn.execute(
            "UPDATE mines_games SET status = 'won', payout_cents = ?, ended_at = ? WHERE id = ?",
            (payout, now, game_id),
        )
        await conn.execute(
            "UPDATE users SET balance_cents = balance_cents + ?, total_earned_cents = total_earned_cents + ? WHERE id = ?",
            (payout, payout, user_id),
        )
        await economy.record_tx(
            conn, user_id, "mines_cashout", payout, {"mines": mines_count, "safe": safe}
        )
        game["status"] = "won"
        game["payout_cents"] = payout
        game["ended_at"] = now
        row["balance_cents"] = int(row["balance_cents"]) + payout
        row["total_earned_cents"] = int(row["total_earned_cents"]) + payout
        return _state(game), row, None
