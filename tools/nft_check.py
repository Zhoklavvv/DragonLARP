"""Автономная проверка NFT-логики без запущенного сервера.

Поднимает временную БД, прогоняет кейсы, продажу и апгрейд с фиксированным
RNG (win/lose), проверяет RTP кейсов симуляцией и тексты ошибок.

Запуск: .venv\\Scripts\\python.exe tools\\nft_check.py
"""

from __future__ import annotations

import asyncio
import os
import random
import shutil
import sys
import tempfile
from pathlib import Path

TMP_DIR = Path(tempfile.mkdtemp(prefix="dragon-nft-"))
os.environ["DATABASE_PATH"] = str(TMP_DIR / "check.db")
os.environ["DEV_MODE"] = "1"

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app import economy, gifts, nft  # noqa: E402
from app.db import db  # noqa: E402

USER = 100_000_001
OTHER = 100_000_002


class FixedRng:
    """SystemRandom с одним предсказуемым значением random()."""

    def __init__(self, value: float) -> None:
        self.value = value

    def random(self) -> float:
        return self.value


def check(cond: bool, msg: str) -> None:
    if not cond:
        raise AssertionError(msg)
    print(f"ok: {msg}")


async def set_balance(user_id: int, cents: int) -> None:
    async with db.tx() as conn:
        await conn.execute("UPDATE users SET balance_cents = ? WHERE id = ?", (cents, user_id))


async def inventory_ids(user_id: int) -> list[dict]:
    data = await nft.inventory(user_id)
    return data["items"]


def check_case_rtp() -> None:
    check(len(gifts.GIFTS) == 25, "в каталоге 25 подарков")
    check(len(gifts.CASES) == 7, "в каталоге 7 кейсов")
    for gift in gifts.GIFTS:
        meta = gifts.public_gift(gift)
        check(meta["value_cents"] > 0, f"{gift['id']}: игровая цена положительная")
        check(meta["animation"].startswith("/assets/gifts/"), f"{gift['id']}: есть анимация")
        check(meta["market_avg_ton"] > 0, f"{gift['id']}: есть рыночная медиана")
        check(meta["market_avg_usd_cents"] == meta["value_cents"], f"{gift['id']}: игровая цена равна медиане Fragment")
        asset = Path(__file__).resolve().parent.parent / "webapp" / meta["animation"].lstrip("/")
        check(asset.is_file(), f"{gift['id']}: файл анимации на месте")
    for case in gifts.CASES:
        price = int(case["price_cents"])
        ev_rtp = gifts.case_ev_cents(case) / price
        check(0.95 <= ev_rtp <= 0.98, f"расчётный RTP кейса {case['id']} = {ev_rtp * 100:.2f}%")
        rng = random.Random(20261214)
        draws = 100_000
        total = 0
        for _ in range(draws):
            total += gifts.GIFTS_BY_ID[gifts.weighted_gift_id(case, rng)]["value_cents"]
        rtp = total / draws / price
        check(abs(rtp - ev_rtp) < 0.02, f"симуляция RTP кейса {case['id']} = {rtp * 100:.2f}%")
    for case in gifts.CASES:
        meta = gifts.public_case(case)
        check(abs(sum(d["chance"] for d in meta["drops"]) - 1) < 0.002, f"шансы {case['id']} в сумме 1")


async def main() -> None:
    await db.connect()
    try:
        await economy.ensure_user({"id": USER, "first_name": "NFT", "username": "nft_check"})
        await economy.ensure_user({"id": OTHER, "first_name": "Other", "username": "other"})
        check_case_rtp()

        await set_balance(USER, 100_000)

        # --- открытие кейса
        result, row, error = await nft.open_case(USER, "starter")
        check(error is None and result is not None, "кейс starter открывается")
        assert result is not None and row is not None
        item = result["item"]
        gift = result["gift"]
        check(gift["id"] == item["gift_id"], "подарок в результате совпадает с предметом")
        check(row["balance_cents"] == 100_000 - gifts.CASES_BY_ID["starter"]["price_cents"], "цена кейса списана с баланса")
        inv = await inventory_ids(USER)
        check(len(inv) == 1 and inv[0]["id"] == item["id"], "предмет попал в инвентарь")

        # --- продажа
        sold, sold_row, sold_error = await nft.sell_item(USER, item["id"])
        check(sold_error is None and sold is not None, "предмет продаётся")
        assert sold is not None and sold_row is not None
        check(sold["value_cents"] == gift["value_cents"], "продажа за полную стоимость подарка")
        check(sold_row["balance_cents"] == 100_000 - gifts.CASES_BY_ID["starter"]["price_cents"] + gift["value_cents"], "баланс вырос на стоимость")
        check(not await inventory_ids(USER), "после продажи инвентарь пуст")
        _, _, error = await nft.sell_item(USER, item["id"])
        check(error == "Предмет не найден в инвентаре", "повторная продажа отклоняется")

        # --- пакетное открытие 1–10 кейсов
        starter_price = int(gifts.CASES_BY_ID["starter"]["price_cents"])
        before_batch = int(sold_row["balance_cents"])
        batch, batch_row, batch_error = await nft.open_cases(USER, "starter", 10)
        check(batch_error is None and batch is not None and batch_row is not None, "10 кейсов открываются одной операцией")
        assert batch is not None and batch_row is not None
        check(batch["quantity"] == 10 and len(batch["items"]) == 10 and len(batch["gifts"]) == 10, "пакет возвращает 10 предметов")
        check(batch_row["balance_cents"] == before_batch - starter_price * 10, "за 10 кейсов списана общая стоимость")
        check(batch["total_cost_cents"] == starter_price * 10, "total_cost_cents = цена * 10")
        check(batch["total_value_cents"] == sum(it["gift"]["value_cents"] for it in batch["items"]), "стоимость дропа посчитана")
        batch_inv = await inventory_ids(USER)
        check(len(batch_inv) == 10 and {it["id"] for it in batch["items"]} == {it["id"] for it in batch_inv}, "все 10 предметов в инвентаре")
        for it in batch["items"]:
            sold_item, _, err = await nft.sell_item(USER, it["id"])
            check(err is None and sold_item is not None, f"пакетный предмет {it['id']} продаётся")
        check(not await inventory_ids(USER), "после продажи пакета инвентарь пуст")
        for bad_qty in (0, 11, -1, True):
            _, _, err = await nft.open_cases(USER, "starter", bad_qty)
            check(err is not None and "от 1 до 10" in err, f"количество {bad_qty} отклоняется")

        # --- апгрейд: поражение (roll 0.999)
        result, _, error = await nft.open_case(USER, "starter")
        assert result is not None and error is None
        stake_item = result["item"]
        stake_value = int(stake_item["gift"]["value_cents"])
        # Цель выбираем по стоимости предмета: шанс должен попасть в лимиты 0.1–95%.
        target = min(
            (
                gift
                for gift in gifts.GIFTS
                if gifts.upgrade_chance(stake_value, gift["value_cents"])
                <= gifts.UPGRADE_MAX_CHANCE
            ),
            key=lambda gift: abs(
                gifts.upgrade_chance(stake_value, gift["value_cents"]) - 0.5
            ),
        )
        nft.RNG = FixedRng(0.999)
        lose, lose_row, error = await nft.upgrade(USER, [stake_item["id"]], 0, target["id"])
        check(error is None and lose is not None and lose_row is not None, "апгрейд предмета выполняется")
        assert lose is not None and lose_row is not None
        check(lose["won"] is False and lose["item"] is None, "roll 0.999 = поражение")
        check(not await inventory_ids(USER), "предмет-ставка исчез из инвентаря")
        _, _, error = await nft.upgrade(USER, [stake_item["id"]], 0, target["id"])
        check(error is not None and "использованы" in error, "использованный предмет нельзя повторить")

        # --- апгрейд: победа (roll 0.0) за баланс
        nft.RNG = FixedRng(0.0)
        win, win_row, error = await nft.upgrade(USER, [], 10, "easteregg")
        check(error is None and win is not None and win_row is not None, "апгрейд за баланс выполняется")
        assert win is not None and win_row is not None
        check(win["won"] is True and win["item"] is not None, "roll 0.0 = победа")
        check(abs(win["chance"] - round(10 * gifts.UPGRADE_RTP / gifts.GIFTS_BY_ID["easteregg"]["value_cents"], 6)) < 1e-9, "шанс посчитан по формуле")
        inv = await inventory_ids(USER)
        check(len(inv) == 1 and inv[0]["gift_id"] == "easteregg", "подарок цели выдан в инвентарь")
        check(win_row["balance_cents"] == lose_row["balance_cents"] - 10, "сумма ставки списана")

        # --- ставка с шансом выше 95% не отклоняется: шанс фиксируется на 95%
        nft.RNG = FixedRng(0.999)
        over, over_row, error = await nft.upgrade(USER, [], 1000, "easteregg")
        check(error is None and over is not None and over_row is not None, "крупная ставка апгрейда принята")
        assert over is not None and over_row is not None
        check(abs(over["chance"] - 0.95) < 1e-9, "шанс > 95% фиксируется на 95%")
        check(over["won"] is False and over["item"] is None, "roll 0.999 при шансе 95% = проигрыш")
        check(over_row["balance_cents"] == win_row["balance_cents"] - 1000, "сумма крупной ставки списана")
        _, _, error = await nft.upgrade(USER, [], 1, "plushpepe")
        check(error is not None and "0.1%" in error, "шанс < 0.1% отклоняется")
        await set_balance(USER, 5)
        _, _, error = await nft.upgrade(USER, [], 10, "easteregg")
        check(error == "Недостаточно средств на балансе", "нехватка баланса отклоняется")
        await set_balance(USER, 100_000)

        # --- чужой предмет
        async with db.tx() as conn:
            cur = await conn.execute(
                "INSERT INTO nft_items (user_id, gift_id, source, status, created_at) VALUES (?,?,?,?,?)",
                (OTHER, "easteregg", "starter", "owned", 1.0),
            )
            foreign_id = int(cur.lastrowid)
            await cur.close()
        _, _, error = await nft.upgrade(USER, [foreign_id], 0, "crystalball")
        check(error is not None and "не найдены" in error, "чужой предмет отклоняется")

        # --- неизвестная цель и пустая ставка
        _, _, error = await nft.upgrade(USER, [], 10, "nope")
        check(error == "Цель для апгрейда не найдена", "неизвестная цель отклоняется")
        _, _, error = await nft.upgrade(USER, [], 0, "easteregg")
        check(error == "Выбери предметы или укажи сумму", "пустая ставка отклоняется")

        nft.RNG = gifts.RNG
        print("\nNFT CHECK OK")
    finally:
        await db.close()
        shutil.rmtree(TMP_DIR, ignore_errors=True)


if __name__ == "__main__":
    asyncio.run(main())
