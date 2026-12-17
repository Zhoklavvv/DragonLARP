"""Пользователи, баланс, кликер и общие операции с деньгами.

Баланс всегда хранится в центах USD. Рубли — только отображение по курсу.
"""

from __future__ import annotations

import json
import time
from typing import Any

from . import config
from .db import db

UPGRADE_DEFS: dict[str, dict[str, Any]] = {
    "tap": {
        "name": "Сила клика",
        "desc": "Каждый тап приносит больше",
        "base_cost": 200,
        "growth": 1.35,
        "max_level": 60,
    },
    "energy": {
        "name": "Ёмкость энергии",
        "desc": "Больше тапов до восстановления",
        "base_cost": 500,
        "growth": 1.50,
        "max_level": 20,
    },
    "auto": {
        "name": "Автоклик",
        "desc": "Пассивный доход, даже когда ты офлайн",
        "base_cost": 1000,
        "growth": 1.60,
        "max_level": 40,
    },
}


def tap_value_cents(level: int) -> int:
    return config.TAP_BASE_CENTS + level


def energy_max(level: int) -> int:
    return config.ENERGY_BASE + config.ENERGY_PER_LEVEL * level


def auto_rate_cents_per_hour(level: int) -> int:
    return config.AUTO_INCOME_CENTS_PER_HOUR_PER_LEVEL * level


def upgrade_cost(kind: str, level: int) -> int | None:
    meta = UPGRADE_DEFS[kind]
    if level >= meta["max_level"]:
        return None
    raw = meta["base_cost"] * (meta["growth"] ** level)
    if raw < 1_000:
        return int(round(raw / 10) * 10)
    if raw < 10_000:
        return int(round(raw / 100) * 100)
    if raw < 1_000_000:
        return int(round(raw / 1_000) * 1_000)
    return int(round(raw / 100_000) * 100_000)


async def _fetch(conn: Any, user_id: int) -> dict[str, Any] | None:
    cur = await conn.execute("SELECT * FROM users WHERE id = ?", (user_id,))
    row = await cur.fetchone()
    await cur.close()
    return dict(row) if row else None


async def fetch_locked(conn: Any, user_id: int) -> dict[str, Any] | None:
    """Публичная обёртка для транзакций игр."""
    return await _fetch(conn, user_id)


async def record_tx(conn: Any, user_id: int, kind: str, amount_cents: int, meta: dict | None = None) -> None:
    await conn.execute(
        "INSERT INTO transactions (user_id, kind, amount_cents, meta, created_at) VALUES (?,?,?,?,?)",
        (user_id, kind, amount_cents, json.dumps(meta, ensure_ascii=False) if meta else None, time.time()),
    )


async def accrue_locked(conn: Any, row: dict[str, Any], now: float) -> tuple[dict[str, Any], int]:
    """Начисляет восстановленную энергию и офлайн-доход. Вызывать внутри db.tx()."""
    max_energy = energy_max(row["energy_level"])
    energy = min(max_energy, float(row["energy"]) + max(0.0, now - row["energy_ts"]) * config.ENERGY_REGEN_PER_SEC)

    rate = auto_rate_cents_per_hour(row["auto_level"])
    auto_credit = 0
    new_auto_ts = float(row["auto_ts"])
    if rate > 0:
        delta = max(0.0, now - float(row["auto_ts"]))
        capped = min(delta, config.MAX_OFFLINE_AUTO_HOURS * 3600.0)
        auto_credit = int(rate * capped / 3600.0)
        if delta > config.MAX_OFFLINE_AUTO_HOURS * 3600.0:
            new_auto_ts = now
        elif auto_credit > 0:
            new_auto_ts = float(row["auto_ts"]) + auto_credit * 3600.0 / rate
    else:
        new_auto_ts = now

    await conn.execute(
        "UPDATE users SET energy = ?, energy_ts = ?, auto_ts = ?, balance_cents = balance_cents + ? WHERE id = ?",
        (energy, now, new_auto_ts, auto_credit, row["id"]),
    )
    if auto_credit > 0:
        await record_tx(conn, row["id"], "auto", auto_credit)

    row = dict(row)
    row["energy"] = energy
    row["energy_ts"] = now
    row["auto_ts"] = new_auto_ts
    row["balance_cents"] = int(row["balance_cents"]) + auto_credit
    return row, auto_credit


async def ensure_user(tg_user: dict[str, Any]) -> dict[str, Any]:
    user_id = int(tg_user["id"])
    now = time.time()
    async with db.tx() as conn:
        cur = await conn.execute(
            """
            INSERT OR IGNORE INTO users
                (id, username, first_name, photo_url, balance_cents, energy, energy_ts, auto_ts, created_at, last_seen)
            VALUES (?,?,?,?,?,?,?,?,?,?)
            """,
            (
                user_id,
                tg_user.get("username"),
                tg_user.get("first_name") or "Игрок",
                tg_user.get("photo_url"),
                config.START_BALANCE_CENTS,
                config.ENERGY_BASE,
                now,
                now,
                now,
                now,
            ),
        )
        created = cur.rowcount > 0
        await cur.close()
        await conn.execute(
            "UPDATE users SET username = ?, first_name = ?, photo_url = COALESCE(?, photo_url), last_seen = ? WHERE id = ?",
            (
                tg_user.get("username"),
                tg_user.get("first_name") or "Игрок",
                tg_user.get("photo_url"),
                now,
                user_id,
            ),
        )
        if created:
            await record_tx(conn, user_id, "bonus", config.START_BALANCE_CENTS, {"label": "Стартовый баланс"})
        row = await _fetch(conn, user_id)
        assert row is not None
        row, _ = await accrue_locked(conn, row, now)
        return row


async def touch_user(user_id: int) -> dict[str, Any]:
    now = time.time()
    async with db.tx() as conn:
        row = await _fetch(conn, user_id)
        if row is None:
            raise KeyError("user not found")
        row, _ = await accrue_locked(conn, row, now)
        await conn.execute("UPDATE users SET last_seen = ? WHERE id = ?", (now, user_id))
        return row


async def get_row(user_id: int) -> dict[str, Any]:
    row = await db.fetchone("SELECT * FROM users WHERE id = ?", (user_id,))
    if row is None:
        raise KeyError("user not found")
    return dict(row)


async def admin_topup(
    user_id: int,
    cents: int,
    *,
    admin_id: int | None = None,
    note: str = "",
    source: str | None = None,
) -> dict[str, Any]:
    """Пополнить баланс игрока (админская операция).

    Атомарно меняет balance_cents и пишет транзакцию kind='topup'.
    Возвращает before_cents / after_cents / cents / username / rate.
    """
    if cents <= 0:
        raise ValueError("cents must be positive")
    async with db.tx() as conn:
        row = await _fetch(conn, user_id)
        if row is None:
            raise KeyError("user not found")
        before = int(row["balance_cents"])
        await conn.execute(
            "UPDATE users SET balance_cents = balance_cents + ? WHERE id = ?",
            (cents, user_id),
        )
        meta: dict[str, Any] = {
            "label": "Пополнение баланса",
            "source": source or ("bot" if admin_id is not None else "admin"),
            "note": note,
            "rate": config.USD_RUB_RATE,
            "amount_rub": round(cents / 100 * config.USD_RUB_RATE, 2),
        }
        if admin_id is not None:
            meta["admin_id"] = int(admin_id)
        await record_tx(conn, user_id, "topup", cents, meta)
    return {
        "user_id": user_id,
        "username": row.get("username"),
        "before_cents": before,
        "after_cents": before + cents,
        "cents": cents,
        "rate": config.USD_RUB_RATE,
    }


async def set_currency(user_id: int, currency: str) -> dict[str, Any]:
    async with db.tx() as conn:
        row = await _fetch(conn, user_id)
        if row is None:
            raise KeyError("user not found")
        row, _ = await accrue_locked(conn, row, time.time())
        await conn.execute("UPDATE users SET currency = ? WHERE id = ?", (currency, user_id))
        row["currency"] = currency
        return row


async def tap(user_id: int, taps: int) -> tuple[dict[str, Any], int, int]:
    """Возвращает (состояние, потрачено энергии, заработано центов)."""
    now = time.time()
    async with db.tx() as conn:
        row = await _fetch(conn, user_id)
        if row is None:
            raise KeyError("user not found")
        row, _ = await accrue_locked(conn, row, now)
        available = int(float(row["energy"]))
        spent = max(0, min(taps, available))
        if spent == 0:
            return row, 0, 0
        earned = spent * tap_value_cents(int(row["tap_level"]))
        await conn.execute(
            """
            UPDATE users SET energy = energy - ?, balance_cents = balance_cents + ?,
                total_earned_cents = total_earned_cents + ?, clicks = clicks + ?
            WHERE id = ?
            """,
            (spent, earned, earned, spent, user_id),
        )
        row["energy"] = float(row["energy"]) - spent
        row["balance_cents"] = int(row["balance_cents"]) + earned
        row["total_earned_cents"] = int(row["total_earned_cents"]) + earned
        row["clicks"] = int(row["clicks"]) + spent
        return row, spent, earned


async def buy_upgrade(user_id: int, kind: str) -> tuple[dict[str, Any] | None, str | None]:
    meta = UPGRADE_DEFS.get(kind)
    if meta is None:
        return None, "unknown upgrade"
    now = time.time()
    async with db.tx() as conn:
        row = await _fetch(conn, user_id)
        if row is None:
            raise KeyError("user not found")
        row, _ = await accrue_locked(conn, row, now)
        level_key = f"{kind}_level"
        level = int(row[level_key])
        cost = upgrade_cost(kind, level)
        if cost is None:
            return row, "max level"
        if int(row["balance_cents"]) < cost:
            return row, "not enough balance"
        await conn.execute(
            f"UPDATE users SET balance_cents = balance_cents - ?, {level_key} = {level_key} + 1 WHERE id = ?",
            (cost, user_id),
        )
        await record_tx(conn, user_id, "upgrade", -cost, {"upgrade": kind, "level": level + 1})
        row["balance_cents"] = int(row["balance_cents"]) - cost
        row[level_key] = level + 1
        return row, None


async def game_bet(user_id: int, amount: int, kind: str, meta: dict | None = None) -> dict[str, Any] | None:
    """Списывает ставку. None — недостаточно средств."""
    now = time.time()
    async with db.tx() as conn:
        row = await _fetch(conn, user_id)
        if row is None:
            raise KeyError("user not found")
        row, _ = await accrue_locked(conn, row, now)
        if int(row["balance_cents"]) < amount:
            return None
        await conn.execute(
            "UPDATE users SET balance_cents = balance_cents - ?, total_wagered_cents = total_wagered_cents + ? WHERE id = ?",
            (amount, amount, user_id),
        )
        await record_tx(conn, user_id, kind, -amount, meta)
        row["balance_cents"] = int(row["balance_cents"]) - amount
        row["total_wagered_cents"] = int(row["total_wagered_cents"]) + amount
        return row


async def game_win(user_id: int, amount: int, kind: str, meta: dict | None = None) -> dict[str, Any]:
    now = time.time()
    async with db.tx() as conn:
        row = await _fetch(conn, user_id)
        if row is None:
            raise KeyError("user not found")
        row, _ = await accrue_locked(conn, row, now)
        await conn.execute(
            "UPDATE users SET balance_cents = balance_cents + ?, total_earned_cents = total_earned_cents + ? WHERE id = ?",
            (amount, amount, user_id),
        )
        await record_tx(conn, user_id, kind, amount, meta)
        row["balance_cents"] = int(row["balance_cents"]) + amount
        row["total_earned_cents"] = int(row["total_earned_cents"]) + amount
        return row


async def history(user_id: int, limit: int = 30) -> list[dict[str, Any]]:
    rows = await db.fetchall(
        "SELECT kind, amount_cents, meta, created_at FROM transactions WHERE user_id = ? ORDER BY id DESC LIMIT ?",
        (user_id, limit),
    )
    out = []
    for r in rows:
        meta = None
        if r["meta"]:
            try:
                meta = json.loads(r["meta"])
            except json.JSONDecodeError:
                meta = None
        out.append(
            {
                "kind": r["kind"],
                "amount_cents": int(r["amount_cents"]),
                "meta": meta,
                "created_at": float(r["created_at"]),
            }
        )
    return out


def payload(row: dict[str, Any]) -> dict[str, Any]:
    tap_level = int(row["tap_level"])
    energy_level = int(row["energy_level"])
    auto_level = int(row["auto_level"])
    max_e = energy_max(energy_level)

    upgrades = []
    for kind, meta in UPGRADE_DEFS.items():
        level = int(row[f"{kind}_level"])
        cost = upgrade_cost(kind, level)
        if kind == "tap":
            current_effect = f"+{tap_value_cents(level)} центов за тап"
            next_effect = f"+{tap_value_cents(level + 1)} центов за тап" if cost else "Максимум"
        elif kind == "energy":
            current_effect = f"{energy_max(level):,} энергии".replace(",", " ")
            next_effect = f"{energy_max(level + 1):,} энергии".replace(",", " ") if cost else "Максимум"
        else:
            current_effect = f"${auto_rate_cents_per_hour(level) / 100:.2f}/час"
            next_effect = f"${auto_rate_cents_per_hour(level + 1) / 100:.2f}/час" if cost else "Максимум"
        upgrades.append(
            {
                "id": kind,
                "name": meta["name"],
                "desc": meta["desc"],
                "level": level,
                "max_level": meta["max_level"],
                "cost_cents": cost,
                "current_effect": current_effect,
                "next_effect": next_effect,
            }
        )

    return {
        "id": int(row["id"]),
        "username": row.get("username"),
        "first_name": row.get("first_name") or "Игрок",
        "photo_url": row.get("photo_url"),
        "balance_cents": int(row["balance_cents"]),
        "currency": row["currency"],
        "tap": {
            "level": tap_level,
            "value_cents": tap_value_cents(tap_level),
        },
        "energy": {
            "current": round(float(row["energy"]), 2),
            "max": max_e,
            "regen_per_sec": config.ENERGY_REGEN_PER_SEC,
        },
        "auto": {
            "level": auto_level,
            "rate_cents_per_hour": auto_rate_cents_per_hour(auto_level),
        },
        "upgrades": upgrades,
        "stats": {
            "total_earned_cents": int(row["total_earned_cents"]),
            "total_wagered_cents": int(row["total_wagered_cents"]),
            "clicks": int(row["clicks"]),
        },
        "rate": config.USD_RUB_RATE,
        "server_time": time.time(),
    }


