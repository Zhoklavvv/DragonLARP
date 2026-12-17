"""NFT-подарки: кейсы, инвентарь, продажа и апгрейд-рулетка.

Все предметы виртуальные и живут только в БД демо-игры. Каждая операция
(открытие кейса, продажа, апгрейд) выполняется в одной транзакции: баланс,
предметы и история операций меняются атомарно.
"""

from __future__ import annotations

import json
import time
from typing import Any

from . import economy, gifts
from .db import db

RNG = gifts.RNG
MAX_UPGRADE_ITEMS = 30


class NftError(Exception):
    """Ошибка бизнес-логики с текстом для пользователя."""


def _gift_of(gift_id: str) -> dict[str, Any]:
    gift = gifts.GIFTS_BY_ID.get(gift_id)
    if gift is None:
        # На случай если подарок убрали из каталога, а предмет остался в БД.
        return {
            "id": gift_id,
            "name": gift_id,
            "collection": "Архив",
            "rarity": "common",
            "rarity_label": "Common",
            "rarity_ru": "Обычный",
            "rarity_tone": "#9aa0ad",
            "emoji": "🎁",
            "animation": "",
            "value_cents": 1,
            "market_avg_ton": 0.0,
            "market_avg_usd_cents": 0,
            "market_source": gifts.MARKET_SOURCE,
            "market_date": gifts.MARKET_SNAPSHOT_DATE,
            "market_ton_usd": gifts.TON_USD_SNAPSHOT,
        }
    return gifts.public_gift(gift)


def item_payload(row: Any) -> dict[str, Any]:
    return {
        "id": int(row["id"]),
        "gift": _gift_of(row["gift_id"]),
        "gift_id": row["gift_id"],
        "source": row["source"],
        "created_at": float(row["created_at"]),
    }


async def inventory(user_id: int) -> dict[str, Any]:
    rows = await db.fetchall(
        "SELECT * FROM nft_items WHERE user_id = ? AND status = 'owned' ORDER BY id DESC",
        (user_id,),
    )
    items = [item_payload(r) for r in rows]
    return {
        "items": items,
        "count": len(items),
        "total_value_cents": sum(item["gift"]["value_cents"] for item in items),
    }


async def _owned_rows(conn: Any, user_id: int, item_ids: list[int]) -> list[dict[str, Any]]:
    unique: list[int] = []
    seen: set[int] = set()
    for raw in item_ids:
        value = int(raw)
        if value not in seen:
            seen.add(value)
            unique.append(value)
    if len(unique) > MAX_UPGRADE_ITEMS:
        raise NftError(f"За один апгрейд можно использовать не больше {MAX_UPGRADE_ITEMS} предметов")
    if not unique:
        return []
    placeholders = ",".join("?" for _ in unique)
    cur = await conn.execute(
        f"SELECT * FROM nft_items WHERE user_id = ? AND status = 'owned' AND id IN ({placeholders})",
        (user_id, *unique),
    )
    rows = [dict(r) for r in await cur.fetchall()]
    await cur.close()
    if len(rows) != len(unique):
        raise NftError("Некоторые предметы уже использованы или не найдены в инвентаре")
    order = {item_id: idx for idx, item_id in enumerate(unique)}
    rows.sort(key=lambda r: order[int(r["id"])])
    return rows


MAX_CASE_BATCH = 10


async def open_cases(
    user_id: int, case_id: str, quantity: int = 1
) -> tuple[dict[str, Any] | None, dict[str, Any] | None, str | None]:
    """Открывает 1–10 кейсов за одну транзакцию; баланс списывается общей суммой."""
    if not isinstance(quantity, int) or isinstance(quantity, bool) or quantity < 1 or quantity > MAX_CASE_BATCH:
        return None, None, f"Можно открыть от 1 до {MAX_CASE_BATCH} кейсов за раз"
    case = gifts.CASES_BY_ID.get(case_id)
    if case is None:
        return None, None, "Кейс не найден"
    price = int(case["price_cents"])
    total_cost = price * quantity
    now = time.time()

    async with db.tx() as conn:
        row = await economy.fetch_locked(conn, user_id)
        if row is None:
            raise KeyError("user not found")
        row, _ = await economy.accrue_locked(conn, row, now)
        if int(row["balance_cents"]) < total_cost:
            return None, row, "Недостаточно средств"

        items: list[dict[str, Any]] = []
        public = gifts.public_case(case)
        for _ in range(quantity):
            gift_id = gifts.weighted_gift_id(case)
            gift = _gift_of(gift_id)
            cur = await conn.execute(
                "INSERT INTO nft_items (user_id, gift_id, source, status, created_at) VALUES (?,?,?,?,?)",
                (user_id, gift_id, case_id, "owned", now),
            )
            item_id = int(cur.lastrowid)
            await cur.close()
            items.append(
                {
                    "id": item_id,
                    "gift": gift,
                    "gift_id": gift_id,
                    "source": case_id,
                    "created_at": now,
                }
            )

        await conn.execute(
            "UPDATE users SET balance_cents = balance_cents - ?, total_wagered_cents = total_wagered_cents + ? WHERE id = ?",
            (total_cost, total_cost, user_id),
        )
        for item in items:
            gift = item["gift"]
            await economy.record_tx(
                conn,
                user_id,
                "case_open",
                -price,
                {
                    "case": case_id,
                    "case_name": case["name"],
                    "gift_id": item["gift_id"],
                    "gift_name": gift["name"],
                    "emoji": gift["emoji"],
                    "rarity": gift["rarity"],
                    "value_cents": int(gift["value_cents"]),
                    "item_id": item["id"],
                    "quantity": quantity,
                },
            )
        row["balance_cents"] = int(row["balance_cents"]) - total_cost
        row["total_wagered_cents"] = int(row["total_wagered_cents"]) + total_cost

        result = {
            "case": public,
            "quantity": quantity,
            "unit_price_cents": price,
            "total_cost_cents": total_cost,
            "total_value_cents": sum(int(item["gift"]["value_cents"]) for item in items),
            "items": items,
            "gifts": [item["gift"] for item in items],
            # Совместимость с одиночным клиентом/тестами: первый подарок.
            "gift": items[0]["gift"],
            "item": items[0],
        }
        return result, row, None


async def open_case(user_id: int, case_id: str) -> tuple[dict[str, Any] | None, dict[str, Any] | None, str | None]:
    return await open_cases(user_id, case_id, 1)


async def sell_item(user_id: int, item_id: int) -> tuple[dict[str, Any] | None, dict[str, Any] | None, str | None]:
    now = time.time()
    async with db.tx() as conn:
        row = await economy.fetch_locked(conn, user_id)
        if row is None:
            raise KeyError("user not found")
        row, _ = await economy.accrue_locked(conn, row, now)

        cur = await conn.execute(
            "SELECT * FROM nft_items WHERE id = ? AND user_id = ? AND status = 'owned'",
            (int(item_id), user_id),
        )
        item_row = await cur.fetchone()
        await cur.close()
        if item_row is None:
            return None, row, "Предмет не найден в инвентаре"

        item = dict(item_row)
        gift = _gift_of(item["gift_id"])
        value = int(gift["value_cents"])

        await conn.execute(
            "UPDATE nft_items SET status = 'sold', ended_at = ? WHERE id = ? AND user_id = ? AND status = 'owned'",
            (now, int(item_id), user_id),
        )
        await conn.execute(
            "UPDATE users SET balance_cents = balance_cents + ?, total_earned_cents = total_earned_cents + ? WHERE id = ?",
            (value, value, user_id),
        )
        await economy.record_tx(
            conn,
            user_id,
            "nft_sell",
            value,
            {
                "item_id": int(item_id),
                "gift_id": gift["id"],
                "gift_name": gift["name"],
                "emoji": gift["emoji"],
                "rarity": gift["rarity"],
                "value_cents": value,
            },
        )
        row["balance_cents"] = int(row["balance_cents"]) + value
        row["total_earned_cents"] = int(row["total_earned_cents"]) + value
        result = {"item_id": int(item_id), "gift": gift, "value_cents": value}
        return result, row, None


async def upgrade(
    user_id: int,
    item_ids: list[int],
    cash_cents: int,
    target_gift_id: str,
) -> tuple[dict[str, Any] | None, dict[str, Any] | None, str | None]:
    target_raw = gifts.GIFTS_BY_ID.get(target_gift_id)
    if target_raw is None:
        return None, None, "Цель для апгрейда не найдена"
    target = gifts.public_gift(target_raw)
    target_cents = int(target["value_cents"])
    cash = int(cash_cents)
    if cash < 0:
        return None, None, "Некорректная сумма"
    now = time.time()

    async with db.tx() as conn:
        row = await economy.fetch_locked(conn, user_id)
        if row is None:
            raise KeyError("user not found")
        row, _ = await economy.accrue_locked(conn, row, now)

        if int(row["balance_cents"]) < cash:
            return None, row, "Недостаточно средств на балансе"

        try:
            item_rows = await _owned_rows(conn, user_id, item_ids)
        except NftError as exc:
            return None, row, str(exc)
        items_used = [item_payload(r) for r in item_rows]
        items_value = sum(item["gift"]["value_cents"] for item in items_used)
        stake = items_value + cash
        if stake <= 0:
            return None, row, "Выбери предметы или укажи сумму"

        chance = min(
            gifts.UPGRADE_MAX_CHANCE,
            gifts.upgrade_chance(stake, target_cents),
        )
        if chance < gifts.UPGRADE_MIN_CHANCE - 1e-12:
            return None, row, "Слишком маленькая ставка для этой цели: шанс меньше 0.1%. Добавь предметы или сумму."

        # Ставка списывается в любом случае; предметы уходят из инвентаря.
        roll = RNG.random()
        won = roll < chance
        multiplier = round(target_cents / stake, 4)

        item_ids_sql = ",".join("?" for _ in item_rows)
        id_params = [int(r["id"]) for r in item_rows]
        if id_params:
            await conn.execute(
                f"UPDATE nft_items SET status = ?, ended_at = ? WHERE user_id = ? AND status = 'owned' AND id IN ({item_ids_sql})",
                ("upgraded" if won else "lost", now, user_id, *id_params),
            )

        new_item: dict[str, Any] | None = None
        result_item_id: int | None = None
        if won:
            cur = await conn.execute(
                "INSERT INTO nft_items (user_id, gift_id, source, status, created_at) VALUES (?,?,?,?,?)",
                (user_id, target_gift_id, "upgrade", "owned", now),
            )
            result_item_id = int(cur.lastrowid)
            await cur.close()
            new_item = {
                "id": result_item_id,
                "gift": target,
                "gift_id": target_gift_id,
                "source": "upgrade",
                "created_at": now,
            }

        await conn.execute(
            "UPDATE users SET balance_cents = balance_cents - ?, total_wagered_cents = total_wagered_cents + ? WHERE id = ?",
            (cash, stake, user_id),
        )
        row["balance_cents"] = int(row["balance_cents"]) - cash
        row["total_wagered_cents"] = int(row["total_wagered_cents"]) + stake

        meta = {
            "won": won,
            "stake_cents": stake,
            "cash_cents": cash,
            "items_value_cents": items_value,
            "items": [
                {
                    "gift_id": item["gift_id"],
                    "name": item["gift"]["name"],
                    "emoji": item["gift"]["emoji"],
                    "value_cents": item["gift"]["value_cents"],
                }
                for item in items_used
            ],
            "target_gift_id": target_gift_id,
            "target_name": target["name"],
            "target_emoji": target["emoji"],
            "target_cents": target_cents,
            "chance": round(chance, 6),
            "multiplier": multiplier,
            "result_item_id": result_item_id,
        }
        cur = await conn.execute(
            """
            INSERT INTO upgrade_games
                (user_id, stake_cents, cash_cents, item_ids, target_gift_id, chance, roll, won, result_item_id, created_at)
            VALUES (?,?,?,?,?,?,?,?,?,?)
            """,
            (
                user_id,
                stake,
                cash,
                json.dumps(id_params),
                target_gift_id,
                chance,
                roll,
                1 if won else 0,
                result_item_id,
                now,
            ),
        )
        upgrade_id = int(cur.lastrowid)
        await cur.close()
        await economy.record_tx(conn, user_id, "upgrade_play", -cash, meta)

        result = {
            "upgrade_id": upgrade_id,
            "won": won,
            "chance": round(chance, 6),
            "roll": round(roll, 6),
            "stake_cents": stake,
            "cash_cents": cash,
            "items_value_cents": items_value,
            "multiplier": multiplier,
            "target": target,
            "items_used": items_used,
            "item": new_item,
        }
        return result, row, None
