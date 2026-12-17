"""Проверка безлимитных ставок на живом API (http://127.0.0.1:8000).

Запуск: .venv\\Scripts\\python.exe tools\\unlimited_bet_server_test.py

Создаёт/сбрасывает тестового пользователя 555_000_997, временно ставит ему
баланс 10 000 000 центов ($100 000) и делает ставку 5 000 000 центов
($50 000) — в 50 раз выше прежнего лимита $1000 (100 000 центов).
"""

from __future__ import annotations

import hashlib
import hmac
import json
import sqlite3
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR))
sys.stdout.reconfigure(encoding="utf-8")

from app import config  # noqa: E402

BASE = "http://127.0.0.1:8000/api"
TEST_USER_ID = 555_000_997
TOP_BALANCE = 10_000_000
BIG_BET = 5_000_000


def call(method: str, path: str, body: dict | None = None, token: str | None = None):
    data = json.dumps(body).encode() if body is not None else None
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(BASE + path, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            return resp.status, json.loads(resp.read().decode())
    except urllib.error.HTTPError as exc:
        return exc.code, json.loads(exc.read().decode() or "{}")


def make_init_data() -> str:
    if not config.BOT_TOKEN:
        raise SystemExit("BOT_TOKEN не задан - тест подписи initData невозможен")
    user = {
        "id": TEST_USER_ID,
        "first_name": "Unlimited",
        "last_name": "Bet",
        "username": "unlimited_bet_test",
        "language_code": "ru",
    }
    fields = {
        "auth_date": str(int(time.time())),
        "query_id": "AAEAAAEAAAAAAAE",
        "user": json.dumps(user, separators=(",", ":"), ensure_ascii=False),
    }
    dcs = "\n".join(f"{key}={fields[key]}" for key in sorted(fields))
    secret = hmac.new(b"WebAppData", config.BOT_TOKEN.encode(), hashlib.sha256).digest()
    fields["hash"] = hmac.new(secret, dcs.encode(), hashlib.sha256).hexdigest()
    return urllib.parse.urlencode(fields)


def set_balance(cents: int) -> None:
    con = sqlite3.connect(config.DATABASE_PATH, timeout=15)
    try:
        with con:
            con.execute("UPDATE users SET balance_cents = ? WHERE id = ?", (cents, TEST_USER_ID))
            if con.total_changes == 0:
                raise AssertionError(f"пользователь {TEST_USER_ID} не найден в БД")
    finally:
        con.close()


def main() -> int:
    # Схемы запросов больше не ограничивают сумму сверху (только min bet).
    from pydantic import ValidationError

    from app.api import BetIn, UpgradePlayIn

    assert BetIn(amount_cents=10**12).amount_cents == 10**12
    assert UpgradePlayIn(cash_cents=10**12, target_gift_id="x").cash_cents == 10**12
    try:
        BetIn(amount_cents=0)
    except ValidationError:
        pass
    else:
        raise AssertionError("ставка 0 должна отклоняться схемой")

    code, cfg = call("GET", "/config")
    assert code == 200, (code, cfg)
    # Старым закешированным клиентам отдаётся sentinel «без лимита», а не 100000.
    assert cfg.get("max_bet_cents") == config.LEGACY_UNLIMITED_MAX_BET_CENTS, cfg
    assert cfg["max_bet_cents"] == (1 << 53) - 1, cfg
    assert cfg.get("min_bet_cents") == 1, cfg
    code, catalog = call("GET", "/games")
    assert code == 200 and catalog["limits"].get("max_bet_cents") == (1 << 53) - 1, catalog["limits"]

    code, auth = call("POST", "/auth", {"init_data": make_init_data()})
    assert code == 200 and auth.get("token"), auth
    token = auth["token"]
    assert int(auth["me"]["id"]) == TEST_USER_ID

    set_balance(TOP_BALANCE)
    code, me = call("GET", "/me", token=token)
    assert code == 200 and int(me["me"]["balance_cents"]) == TOP_BALANCE, me

    code, spin = call(
        "POST", "/slots/spin", {"slot_id": "sugar", "amount_cents": BIG_BET}, token
    )
    assert code == 200, spin
    assert spin["bet_cents"] == BIG_BET, spin
    expected = TOP_BALANCE - BIG_BET + int(spin["payout_cents"])
    assert int(spin["me"]["balance_cents"]) == expected, spin["me"]

    code, hist = call("GET", "/history?limit=10", token=token)
    assert code == 200
    kinds = [(row["kind"], row["amount_cents"]) for row in hist["items"]]
    assert ("slots_bet", -BIG_BET) in kinds, kinds

    # Апгрейд: крупная сумма > прежнего лимита 100 000 и шанс > 95% фиксируется на 95%.
    bal_before_up = int(spin["me"]["balance_cents"])
    code, up = call(
        "POST",
        "/upgrade",
        {"item_ids": [], "cash_cents": 200_000, "target_gift_id": "easteregg"},
        token,
    )
    assert code == 200 and up["stake_cents"] == 200_000, up
    assert abs(up["chance"] - 0.95) < 1e-9, up
    assert int(up["me"]["balance_cents"]) == bal_before_up - 200_000, up["me"]

    # Огромная сумма проходит схему и отклоняется проверкой баланса (400, не 422/500).
    left = int(up["me"]["balance_cents"])
    code, err = call(
        "POST", "/slots/spin", {"slot_id": "sugar", "amount_cents": left + 1}, token
    )
    assert code == 400 and "Недостаточно средств" in json.dumps(err, ensure_ascii=False), (code, err)
    code, err = call(
        "POST", "/slots/spin", {"slot_id": "sugar", "amount_cents": 10**12}, token
    )
    assert code == 400, (code, err)
    code, err = call("POST", "/slots/spin", {"slot_id": "sugar", "amount_cents": 0}, token)
    assert code == 422, (code, err)

    set_balance(config.START_BALANCE_CENTS)
    print(
        f"UNLIMITED BET SERVER OK (bet={BIG_BET} cents, "
        f"balance {TOP_BALANCE} -> {left}, payout={spin['payout_cents']})"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
