"""Начисление виртуального баланса игроку (админ-операция).

Сумма задаётся в рублях или центах USD, в БД пишется цент USD по курсу
``USD_RUB_RATE``. Операция попадает в историю транзакций с видом ``topup``.

    .venv\\Scripts\\python.exe tools\\topup.py --user 6646618952 --rub 500000
    .venv\\Scripts\\python.exe tools\\topup.py --user 6646618952 --usd 100
    .venv\\Scripts\\python.exe tools\\topup.py --user 6646618952 --cents 12500 --note "бонус"
"""

from __future__ import annotations

import argparse
import json
import sqlite3
import sys
import time
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR))

from app import config  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser(description="Начислить баланс игроку")
    parser.add_argument("--user", type=int, required=True, help="Telegram id игрока")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--rub", type=float, help="сумма в рублях")
    group.add_argument("--usd", type=float, help="сумма в долларах")
    group.add_argument("--cents", type=int, help="сумма в центах USD")
    parser.add_argument("--rate", type=float, default=float(config.USD_RUB_RATE),
                        help="курс рублей за доллар (по умолчанию из конфига)")
    parser.add_argument("--note", default="", help="комментарий в истории")
    args = parser.parse_args()

    if args.cents is not None:
        cents = int(args.cents)
    elif args.usd is not None:
        cents = round(args.usd * 100)
    else:
        if args.rate <= 0:
            parser.error("курс должен быть положительным")
        cents = round(args.rub / args.rate * 100)
    if cents == 0:
        parser.error("сумма равна нулю")
    if cents < 0:
        parser.error("отрицательные суммы не поддерживаются")

    if not config.DATABASE_PATH.exists():
        print(f"нет базы: {config.DATABASE_PATH}", file=sys.stderr)
        return 1

    con = sqlite3.connect(config.DATABASE_PATH, timeout=30)
    con.row_factory = sqlite3.Row
    try:
        con.execute("BEGIN IMMEDIATE")
        row = con.execute("SELECT id, username, balance_cents FROM users WHERE id = ?",
                          (args.user,)).fetchone()
        if row is None:
            con.rollback()
            print(f"игрок {args.user} не найден", file=sys.stderr)
            return 1
        before = int(row["balance_cents"])
        con.execute("UPDATE users SET balance_cents = balance_cents + ? WHERE id = ?",
                    (cents, args.user))
        meta = {
            "label": "Пополнение баланса",
            "source": "admin",
            "note": args.note,
            "rate": args.rate,
            "amount_rub": round(cents / 100 * args.rate, 2),
        }
        con.execute(
            "INSERT INTO transactions (user_id, kind, amount_cents, meta, created_at) "
            "VALUES (?,?,?,?,?)",
            (args.user, "topup", cents, json.dumps(meta, ensure_ascii=False), time.time()),
        )
        con.commit()
        after = con.execute("SELECT balance_cents FROM users WHERE id = ?",
                            (args.user,)).fetchone()["balance_cents"]
    except BaseException:
        con.rollback()
        raise
    finally:
        con.close()

    print(f"игрок {args.user} ({row['username'] or '—'}): "
          f"${before / 100:.2f} → ${after / 100:.2f} (+${cents / 100:.2f}, "
          f"≈ {cents / 100 * args.rate:.2f} ₽)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
