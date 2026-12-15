"""Stairs (Лесенка): 7 дорожек, 12 подъёмов и камень на каждом шаге.

Игрок выбирает дорожку, камень падает на случайную из семи. Шанс пройти
шаг — 6/7, поэтому при выводе на любом шаге RTP ≈ 97%:

    M(n) = 0.97 / (6/7)^n

Множители округлены до сотых (RTP по шагам 96.9–97.2%).
"""

from __future__ import annotations

import json
import random
import time
from typing import Any

from .. import economy
from ..db import db

LANES = 7
STEPS = 12
RNG = random.SystemRandom()

# [шаг 0 (земля), шаг 1, ..., шаг 12]
MULTIPLIERS = [1.00, 1.13, 1.32, 1.54, 1.80, 2.10, 2.45, 2.85, 3.33, 3.88, 4.53, 5.29, 6.17]


def multiplier_at(step: int) -> float:
    if step <= 0:
        return MULTIPLIERS[0]
    return MULTIPLIERS[min(step, STEPS)]


def _state(row: dict[str, Any]) -> dict[str, Any]:
    path: list[dict[str, Any]] = json.loads(row["path"] or "[]")
    status = row["status"]
    passed = sum(1 for entry in path if not entry.get("hit"))
    step = min(passed, STEPS)

    if status == "active":
        current = MULTIPLIERS[step]
        next_mult = MULTIPLIERS[step + 1] if step < STEPS else None
        potential = int(round(int(row["bet_cents"]) * current))
    elif status == "lost":
        current = 0.0
        next_mult = None
        potential = 0
    else:
        current = MULTIPLIERS[step]
        next_mult = None
        potential = int(row["payout_cents"] or 0)

    return {
        "id": int(row["id"]),
        "bet_cents": int(row["bet_cents"]),
        "path": path,
        "step": step,
        "steps": STEPS,
        "lanes": LANES,
        "status": status,
        "multiplier": current,
        "reached_multiplier": MULTIPLIERS[step],
        "next_multiplier": next_mult,
        "potential_payout_cents": potential,
        "payout_cents": int(row["payout_cents"] or 0),
        "multipliers": MULTIPLIERS,
        "last": path[-1] if path else None,
    }


async def _load_game(conn: Any, game_id: int, user_id: int) -> dict[str, Any] | None:
    cur = await conn.execute(
        "SELECT * FROM stairs_games WHERE id = ? AND user_id = ?", (game_id, user_id)
    )
    row = await cur.fetchone()
    await cur.close()
    return dict(row) if row else None


async def active_game(user_id: int) -> dict[str, Any] | None:
    row = await db.fetchone(
        "SELECT * FROM stairs_games WHERE user_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1",
        (user_id,),
    )
    return dict(row) if row else None


async def _resolve_step(
    conn: Any, game: dict[str, Any], lane: int, now: float
) -> dict[str, Any]:
    """Бросает камень на шаге и обновляет строку игры. Вызывать внутри db.tx()."""
    path: list[dict[str, Any]] = json.loads(game["path"] or "[]")
    step = len(path) + 1
    rock = RNG.randint(1, LANES)
    hit = rock == lane
    entry = {"step": step, "lane": lane, "rock": rock, "hit": hit}
    path.append(entry)

    user_id = int(game["user_id"])
    bet = int(game["bet_cents"])
    game_id = int(game["id"])

    if hit:
        game["status"] = "lost"
        game["payout_cents"] = 0
        await conn.execute(
            "UPDATE stairs_games SET path = ?, status = 'lost', payout_cents = 0, ended_at = ? "
            "WHERE id = ?",
            (json.dumps(path), now, game_id),
        )
    elif step >= STEPS:
        payout = int(round(bet * MULTIPLIERS[STEPS]))
        game["status"] = "won"
        game["payout_cents"] = payout
        await conn.execute(
            "UPDATE stairs_games SET path = ?, status = 'won', payout_cents = ?, ended_at = ? "
            "WHERE id = ?",
            (json.dumps(path), payout, now, game_id),
        )
        await conn.execute(
            "UPDATE users SET balance_cents = balance_cents + ?, total_earned_cents = total_earned_cents + ? "
            "WHERE id = ?",
            (payout, payout, user_id),
        )
        await economy.record_tx(
            conn,
            user_id,
            "stairs_win",
            payout,
            {"step": step, "multiplier": MULTIPLIERS[STEPS], "lane": lane},
        )
    else:
        game["status"] = "active"
        await conn.execute(
            "UPDATE stairs_games SET path = ? WHERE id = ?", (json.dumps(path), game_id)
        )

    game["path"] = json.dumps(path)
    return entry


async def start(
    user_id: int, bet_cents: int, lane: int
) -> tuple[dict[str, Any] | None, dict[str, Any] | None, str | None, dict[str, Any] | None]:
    """Создаёт игру и сразу проходит первый шаг.

    Возвращает (game_state, user_row, error, last_step).
    """
    now = time.time()
    async with db.tx() as conn:
        row = await economy.fetch_locked(conn, user_id)
        if row is None:
            raise KeyError("user not found")
        row, _ = await economy.accrue_locked(conn, row, now)

        cur = await conn.execute(
            "SELECT * FROM stairs_games WHERE user_id = ? AND status = 'active' LIMIT 1",
            (user_id,),
        )
        active = await cur.fetchone()
        await cur.close()
        if active is not None:
            return _state(dict(active)), row, "Сначала заверши текущую игру", None

        if int(row["balance_cents"]) < bet_cents:
            return None, row, "Недостаточно средств", None

        await conn.execute(
            "UPDATE users SET balance_cents = balance_cents - ?, total_wagered_cents = total_wagered_cents + ? "
            "WHERE id = ?",
            (bet_cents, bet_cents, user_id),
        )
        await economy.record_tx(
            conn, user_id, "stairs_bet", -bet_cents, {"lane": lane, "multipliers": MULTIPLIERS[-1]}
        )
        cur = await conn.execute(
            "INSERT INTO stairs_games (user_id, bet_cents, path, status, created_at) "
            "VALUES (?,?,?,?,?)",
            (user_id, bet_cents, "[]", "active", now),
        )
        game_id = cur.lastrowid
        await cur.close()

        game = {
            "id": game_id,
            "user_id": user_id,
            "bet_cents": bet_cents,
            "path": "[]",
            "status": "active",
            "payout_cents": None,
        }
        last = await _resolve_step(conn, game, lane, now)

    game_row = await db.fetchone("SELECT * FROM stairs_games WHERE id = ?", (game_id,))
    assert game_row is not None
    user_row = await economy.get_row(user_id)
    return _state(dict(game_row)), user_row, None, last


async def step(
    user_id: int, game_id: int, lane: int
) -> tuple[dict[str, Any] | None, dict[str, Any] | None, str | None, dict[str, Any] | None]:
    """Проводит следующий шаг. Возвращает (game_state, user_row, error, last_step)."""
    now = time.time()
    async with db.tx() as conn:
        game = await _load_game(conn, game_id, user_id)
        if game is None:
            return None, None, "Игра не найдена", None
        if game["status"] != "active":
            return _state(game), None, "Игра уже завершена", None

        row = await economy.fetch_locked(conn, user_id)
        if row is None:
            raise KeyError("user not found")
        row, _ = await economy.accrue_locked(conn, row, now)

        last = await _resolve_step(conn, game, lane, now)

    game_row = await db.fetchone("SELECT * FROM stairs_games WHERE id = ?", (game_id,))
    assert game_row is not None
    user_row = await economy.get_row(user_id)
    return _state(dict(game_row)), user_row, None, last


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

        step_count = len(json.loads(game["path"] or "[]"))
        if step_count <= 0:
            return _state(game), row, "Сначала поднимись хотя бы на один шаг"

        bet = int(game["bet_cents"])
        payout = int(round(bet * MULTIPLIERS[min(step_count, STEPS)]))
        await conn.execute(
            "UPDATE stairs_games SET status = 'cashed', payout_cents = ?, ended_at = ? WHERE id = ?",
            (payout, now, game_id),
        )
        await conn.execute(
            "UPDATE users SET balance_cents = balance_cents + ?, total_earned_cents = total_earned_cents + ? "
            "WHERE id = ?",
            (payout, payout, user_id),
        )
        await economy.record_tx(
            conn,
            user_id,
            "stairs_cashout",
            payout,
            {"step": step_count, "multiplier": MULTIPLIERS[min(step_count, STEPS)]},
        )

    game_row = await db.fetchone("SELECT * FROM stairs_games WHERE id = ?", (game_id,))
    assert game_row is not None
    user_row = await economy.get_row(user_id)
    return _state(dict(game_row)), user_row, None
