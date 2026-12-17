"""Быстрый smoke-тест API.

Сервер должен быть запущен на http://127.0.0.1:8000.
Запуск: .venv\\Scripts\\python.exe tools\\smoke_test.py

При DEV_MODE=1 входит dev-пользователем, при DEV_MODE=0 — подписанным
initData тестового пользователя (BOT_TOKEN из .env), чтобы тест работал
и на продакшен-конфиге.
"""

from __future__ import annotations

import asyncio
import hashlib
import hmac
import json
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

BASE = "http://127.0.0.1:8000/api"
TOKEN: str | None = None


def call(method: str, path: str, body: dict | None = None, token: str | None = None) -> dict:
    data = json.dumps(body).encode() if body is not None else None
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(BASE + path, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            return json.loads(resp.read().decode())
    except urllib.error.HTTPError as exc:
        print(f"HTTP {exc.code} on {method} {path}: {exc.read().decode()}")
        raise


def make_init_data(user_id: int = 555_000_999) -> str:
    """Подписанный initData тестового пользователя (как его формирует Telegram)."""
    from app import config

    if not config.BOT_TOKEN:
        raise SystemExit("DEV_MODE=0 и BOT_TOKEN не задан — авторизоваться нечем")
    user = {
        "id": user_id,
        "first_name": "Smoke",
        "last_name": "Test",
        "username": "smoke_test",
        "language_code": "ru",
    }
    fields = {
        "auth_date": str(int(time.time())),
        "query_id": "AAEAAAEAAAAAAAE",
        "user": json.dumps(user, separators=(",", ":"), ensure_ascii=False),
    }
    dcs = "\n".join(f"{k}={fields[k]}" for k in sorted(fields))
    secret = hmac.new(b"WebAppData", config.BOT_TOKEN.encode(), hashlib.sha256).digest()
    fields["hash"] = hmac.new(secret, dcs.encode(), hashlib.sha256).hexdigest()
    return urllib.parse.urlencode(fields)


def authorize() -> dict:
    try:
        req = urllib.request.Request(
            BASE + "/auth",
            data=json.dumps({"dev": True}).encode(),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=10) as resp:
            return json.loads(resp.read().decode())
    except urllib.error.HTTPError as exc:
        if exc.code != 401:
            raise
    return call("POST", "/auth", {"init_data": make_init_data()})


def expect_error(method: str, path: str, body: dict | None, token: str | None, code: int = 400) -> None:
    """Проверяет, что запрос падает с ожидаемым HTTP-кодом."""
    try:
        call(method, path, body, token)
    except urllib.error.HTTPError as exc:
        if exc.code != code:
            raise
        print(f"  expected HTTP {code}: {method} {path}")
        return
    raise AssertionError(f"{method} {path}: ожидалась ошибка HTTP {code}")


def money(cents: int) -> str:
    return f"${cents / 100:.2f}"


def prepare_test_user(user_id: int = 555_000_999) -> None:
    """Смоук-тест не должен зависеть от предыдущих прогонов.

    Тестовому аккаунту возвращается стартовый капитал и сбрасываются уровни
    кликера, иначе подорожавший апгрейд упирается в остаток баланса.
    """
    import sqlite3

    from app import config

    if not config.DATABASE_PATH.exists():
        return
    con = sqlite3.connect(config.DATABASE_PATH, timeout=15)
    try:
        with con:
            con.execute(
                "UPDATE users SET balance_cents = ?, tap_level = 0, "
                "energy_level = 0, auto_level = 0 WHERE id = ?",
                (config.START_BALANCE_CENTS, user_id),
            )
            # Незакрытые игры и предметы от прошлых прогонов ломают проверки.
            con.execute("DELETE FROM nft_items WHERE user_id = ?", (user_id,))
            con.execute("DELETE FROM stairs_games WHERE user_id = ?", (user_id,))
            con.execute("DELETE FROM mines_games WHERE user_id = ?", (user_id,))
            con.execute("DELETE FROM shells_games WHERE user_id = ?", (user_id,))
    finally:
        con.close()


async def ws_check(token: str) -> None:
    try:
        import websockets
    except ImportError:
        print("websockets not installed, skip WS test")
        return
    url = f"ws://127.0.0.1:8000/api/ws/crash?token={token}"
    async with websockets.connect(url) as ws:
        first = json.loads(await asyncio.wait_for(ws.recv(), timeout=5))
        print(f"WS ok: state={first['state']} round_id={first['round_id']} bets={len(first['bets'])}")
        second = json.loads(await asyncio.wait_for(ws.recv(), timeout=5))
        print(f"WS tick: state={second['state']} multiplier={second['multiplier']}")


def check_device_login() -> None:
    """Вход из Android/iOS-приложения: код -> подтверждение ботом -> токен."""
    from app import device_login
    from app.db import db

    started = call("POST", "/auth/device/start", {"device": "smoke-test"})
    code = started["code"]
    assert len(code) == 8, code
    assert code.isalnum() and code.upper() == code, code
    assert started["bot_url"].endswith("?start=login_" + code), started["bot_url"]

    pending = call("POST", "/auth/device/poll", {"code": code})
    assert pending["status"] == "pending", pending

    async def approve() -> str:
        await db.connect()
        try:
            return await device_login.approve(
                code,
                {"id": 555_000_998, "first_name": "Smoke", "username": "wss_tunnel"},
            )
        finally:
            await db.close()

    assert asyncio.run(approve()) == "ok"

    ok = call("POST", "/auth/device/poll", {"code": code})
    assert ok["status"] == "ok" and ok["token"], ok
    me = call("GET", "/me", token=ok["token"])["me"]
    assert int(me["id"]) == 555_000_998, me["id"]

    again = call("POST", "/auth/device/poll", {"code": code})
    assert again["status"] == "used", again
    expect_error("POST", "/auth/device/poll", {"code": "ZZZZZZZZ"}, None, 404)
    print(f"device login: code={code}, токен выдан, повторный опрос -> used")


def main() -> None:
    prepare_test_user()
    auth = authorize()
    token = auth["token"]
    me = auth["me"]
    print(f"auth: id={me['id']} balance={money(me['balance_cents'])} currency={me['currency']}")
    print("config:", call("GET", "/config")["rate"])

    catalog = call("GET", "/games")
    print(
        f"catalog: slots={len(catalog['slots'])} plinko_rows={catalog['plinko']['rows']} "
        f"stairs_lanes={catalog['stairs']['lanes']} wheel={len(catalog['roulette']['wheel'])} "
        f"shells={catalog['shells']['cups']}"
    )

    tapped = call("POST", "/clicker/tap", {"taps": 25}, token)
    print(f"tap: +{tapped['earned_cents']}c energy={tapped['me']['energy']['current']:.0f}")

    up = call("POST", "/clicker/upgrade", {"kind": "tap"}, token)
    print(f"upgrade tap: level={up['me']['tap']['level']} balance={money(up['me']['balance_cents'])}")

    cur = call("POST", "/currency", {"currency": "RUB"}, token)
    print(f"currency: {cur['me']['currency']} rate={cur['me']['rate']}")
    call("POST", "/currency", {"currency": "USD"}, token)

    spin = call("POST", "/slots/spin", {"slot_id": "sugar", "amount_cents": 10}, token)
    print(f"slot: grid={len(spin['grid'])}x{len(spin['grid'][0])} wins={len(spin['wins'])} payout={money(spin['payout_cents'])}")

    drop = call("POST", "/plinko/drop", {"amount_cents": 10, "rows": 8, "risk": "low"}, token)
    print(f"plinko: bucket={drop['bucket']} mult={drop['multiplier']} payout={money(drop['payout_cents'])}")

    game = call("POST", "/mines/start", {"amount_cents": 10, "mines": 3}, token)["game"]
    print(f"mines: id={game['id']} mines={game['mines']} mult={game['multiplier']}")
    for cell in (0, 1, 2):
        res = call("POST", "/mines/reveal", {"game_id": game["id"], "cell": cell}, token)
        print(f"  reveal {cell}: status={res['game']['status']} mult={res['game']['multiplier']} hit={res['hit_mine']}")
        if res["game"]["status"] != "active":
            break
    state = call("GET", "/mines/active", token=token)["game"]
    if state and state["status"] == "active":
        cash = call("POST", "/mines/cashout", {"game_id": state["id"]}, token)
        print(f"mines cashout: payout={money(cash['game']['payout_cents'])}")

    # --- Stairs: старт сразу разыгрывает первый шаг, затем шаги и кэшаут/проигрыш
    expect_error("POST", "/stairs/start", {"amount_cents": 10, "lane": 8}, token, 422)
    game = call("POST", "/stairs/start", {"amount_cents": 10, "lane": 1}, token)["game"]
    first = game["last"]
    print(
        f"stairs: id={game['id']} step={game['step']}/{game['steps']} status={game['status']} "
        f"lane={first['lane']} rock={first['rock']}"
    )
    if game["status"] == "active":
        expect_error("POST", "/stairs/start", {"amount_cents": 10, "lane": 1}, token, 400)
    guard = 0
    while game["status"] == "active" and guard < 12:
        res = call("POST", "/stairs/step", {"game_id": game["id"], "lane": 2}, token)
        game = res["game"]
        last = res["last_step"]
        print(
            f"  step {last['step']}: lane={last['lane']} rock={last['rock']} hit={last['hit']} "
            f"status={game['status']} mult={game['multiplier']}"
        )
        guard += 1
    if game["status"] == "active":
        cash = call("POST", "/stairs/cashout", {"game_id": game["id"]}, token)["game"]
        print(f"stairs cashout: step={cash['step']} mult={cash['multiplier']} payout={money(cash['payout_cents'])}")
        expect_error("POST", "/stairs/cashout", {"game_id": game["id"]}, token, 400)
    assert call("GET", "/stairs/active", token=token)["game"] is None
    print("stairs active: none")

    # --- Рулетка
    rstate = call("GET", "/roulette/state")
    print(f"roulette: wheel={len(rstate['wheel'])} history={len(rstate['history'])}")
    rr = call("POST", "/roulette/spin", {"amount_cents": 10, "bet_type": "red"}, token)
    print(f"roulette red: sector={rr['sector']} color={rr['color']} win={rr['win']} payout={money(rr['payout_cents'])}")
    rn = call("POST", "/roulette/spin", {"amount_cents": 10, "bet_type": "number", "number": rr["sector"]}, token)
    print(f"roulette number {rr['sector']}: sector={rn['sector']} win={rn['win']} payout={money(rn['payout_cents'])}")
    expect_error("POST", "/roulette/spin", {"amount_cents": 10, "bet_type": "number"}, token, 400)
    expect_error("POST", "/roulette/spin", {"amount_cents": 10, "bet_type": "number", "number": 15}, token, 422)

    # --- Монетка
    cf = call("POST", "/coinflip/flip", {"amount_cents": 10, "side": "heads"}, token)
    print(f"coinflip: side={cf['side']} result={cf['result']} win={cf['win']} payout={money(cf['payout_cents'])}")
    cf2 = call("POST", "/coinflip/flip", {"amount_cents": 10, "side": "tails"}, token)
    print(f"coinflip 2: side={cf2['side']} result={cf2['result']} win={cf2['win']} payout={money(cf2['payout_cents'])}")
    cfs = call("GET", "/coinflip/state")
    print(f"coinflip state: history={len(cfs['history'])} mult={cfs['multiplier']}")
    expect_error("POST", "/coinflip/flip", {"amount_cents": 10, "side": "edge"}, token, 422)

    # --- Напёрстки: 3/5/8 чаш, ставка, скрытый шарик и выбор
    shells_cfg = call("GET", "/games")["shells"]
    assert shells_cfg["cups"] == [3, 5, 8], shells_cfg["cups"]
    assert abs(shells_cfg["rtp"] - 0.97) < 1e-9
    expect_error("POST", "/shells/start", {"amount_cents": 10, "cups": 4}, token, 400)
    sg = call("POST", "/shells/start", {"amount_cents": 10, "cups": 3}, token)["game"]
    assert sg["status"] == "active" and sg["winning_cup"] is None, sg
    print(
        f"shells: id={sg['id']} cups={sg['cups']} mult={sg['multiplier']} "
        f"prize={money(sg['potential_payout_cents'])}"
    )
    expect_error("POST", "/shells/start", {"amount_cents": 10, "cups": 3}, token, 400)
    pick = call("POST", "/shells/pick", {"game_id": sg["id"], "cup": 0}, token)["game"]
    print(f"  pick 1: won={pick['won']} ball={pick['winning_cup']} payout={money(pick['payout_cents'])}")
    expect_error("POST", "/shells/pick", {"game_id": sg["id"], "cup": 1}, token, 400)
    assert call("GET", "/shells/active", token=token)["game"] is None
    sg8 = call("POST", "/shells/start", {"amount_cents": 10, "cups": 8}, token)["game"]
    expect_error("POST", "/shells/pick", {"game_id": sg8["id"], "cup": 8}, token, 422)
    pick8 = call("POST", "/shells/pick", {"game_id": sg8["id"], "cup": 7}, token)["game"]
    print(f"  pick 8: won={pick8['won']} ball={pick8['winning_cup']} payout={money(pick8['payout_cents'])}")
    sg5 = call("POST", "/shells/start", {"amount_cents": 10, "cups": 5}, token)["game"]
    expect_error("POST", "/shells/pick", {"game_id": sg5["id"], "cup": 7}, token, 400)
    pick5 = call("POST", "/shells/pick", {"game_id": sg5["id"], "cup": 4}, token)["game"]
    print(f"  pick 5: won={pick5['won']} ball={pick5['winning_cup']} payout={money(pick5['payout_cents'])}")

    # --- NFT-кейсы, инвентарь и апгрейд-рулетка
    catalog_nft = call("GET", "/cases")
    cases = catalog_nft["cases"]
    assert len(cases) == 4, len(cases)
    assert len(catalog_nft["gifts"]) == 15, len(catalog_nft["gifts"])
    for gift in catalog_nft["gifts"]:
        assert gift["animation"].startswith("/assets/gifts/"), gift["id"]
        assert gift["market_avg_ton"] > 0 and gift["market_avg_usd_cents"] > 0, gift["id"]
    for case in cases:
        assert 95.0 <= case["rtp"] <= 98.0, (case["id"], case["rtp"])
        assert abs(sum(d["chance"] for d in case["drops"]) - 1.0) < 0.002, case["id"]
    up_cfg = catalog_nft["upgrade"]
    assert abs(up_cfg["rtp"] - 0.97) < 1e-9
    assert up_cfg["max_chance"] == 0.95 and up_cfg["min_chance"] == 0.001
    print(
        "cases: "
        + ", ".join(f"{c['id']} {money(c['price_cents'])} RTP {c['rtp']}%" for c in cases)
        + f"; upgrade rtp={up_cfg['rtp']} max={up_cfg['max_chance']}"
    )

    inv0 = call("GET", "/inventory", token=token)
    assert inv0["count"] == len(inv0["items"])
    assert inv0["total_value_cents"] == sum(it["gift"]["value_cents"] for it in inv0["items"])
    print(f"inventory: count={inv0['count']} value={money(inv0['total_value_cents'])}")

    expect_error("POST", "/cases/open", {"case_id": "nope"}, token, 400)
    expect_error("POST", "/inventory/sell", {"item_id": 999999}, token, 400)
    expect_error(
        "POST", "/upgrade",
        {"item_ids": [], "cash_cents": 0, "target_gift_id": "easteregg"}, token, 400,
    )
    expect_error(
        "POST", "/upgrade",
        {"item_ids": [], "cash_cents": 10, "target_gift_id": "nope"}, token, 400,
    )
    # Шанс выше 95% не отклоняет ставку: фиксируется на 95%, сумма не ограничена.
    up_over_before = call("GET", "/me", token=token)["me"]["balance_cents"]
    up_over = call(
        "POST", "/upgrade",
        {"item_ids": [], "cash_cents": 1000, "target_gift_id": "easteregg"}, token,
    )
    assert up_over["chance"] == 0.95 and up_over["stake_cents"] == 1000, up_over
    assert up_over["me"]["balance_cents"] == up_over_before - 1000, up_over["me"]
    if up_over["won"]:
        call("POST", "/inventory/sell", {"item_id": up_over["item"]["id"]}, token)
    print(f"upgrade over 95%: chance={up_over['chance'] * 100:.2f}% stake={money(up_over['stake_cents'])} won={up_over['won']}")
    # Слишком маленький шанс (<0.1%) по-прежнему отклоняется.
    expect_error(
        "POST", "/upgrade",
        {"item_ids": [], "cash_cents": 1, "target_gift_id": "plushpepe"}, token, 400,
    )

    bal_before = call("GET", "/me", token=token)["me"]["balance_cents"]
    opened = call("POST", "/cases/open", {"case_id": "starter"}, token)
    gift = opened["gift"]
    item_id = opened["item"]["id"]
    assert opened["me"]["balance_cents"] == bal_before - opened["case"]["price_cents"]
    inv1 = call("GET", "/inventory", token=token)
    assert inv1["count"] == 1 and inv1["items"][0]["id"] == item_id
    print(f"case open: {gift['emoji']} {gift['name']} {money(gift['value_cents'])} ({gift['rarity']})")

    sold = call("POST", "/inventory/sell", {"item_id": item_id}, token)
    assert sold["value_cents"] == gift["value_cents"]
    assert sold["me"]["balance_cents"] == opened["me"]["balance_cents"] + gift["value_cents"]
    expect_error("POST", "/inventory/sell", {"item_id": item_id}, token, 400)
    assert call("GET", "/inventory", token=token)["count"] == 0
    print(f"case sell: +{money(sold['value_cents'])}, повторная продажа отклонена")

    # Пакетное открытие: 3 кейса за один запрос.
    starter_price = opened["case"]["price_cents"]
    batch_before = call("GET", "/me", token=token)["me"]["balance_cents"]
    batch = call("POST", "/cases/open", {"case_id": "starter", "quantity": 3}, token)
    assert batch["quantity"] == 3 and len(batch["items"]) == 3 and len(batch["gifts"]) == 3, batch
    assert batch["total_cost_cents"] == starter_price * 3, batch
    assert batch["me"]["balance_cents"] == batch_before - starter_price * 3, batch["me"]
    inv_batch = call("GET", "/inventory", token=token)
    assert inv_batch["count"] == 3 and {it["id"] for it in inv_batch["items"]} == {it["id"] for it in batch["items"]}
    for it in batch["items"]:
        call("POST", "/inventory/sell", {"item_id": it["id"]}, token)
    assert call("GET", "/inventory", token=token)["count"] == 0
    # Границы количества: Pydantic отклоняет 0 и 11 с кодом 422.
    expect_error("POST", "/cases/open", {"case_id": "starter", "quantity": 0}, token, 422)
    expect_error("POST", "/cases/open", {"case_id": "starter", "quantity": 11}, token, 422)
    print(f"case batch: 3 кейса, списано {money(starter_price * 3)}, предметов {len(batch['items'])}")

    # Предмет как ставка: он исчезает из инвентаря и при победе, и при поражении.
    opened2 = call("POST", "/cases/open", {"case_id": "starter"}, token)
    item2 = opened2["item"]
    up = call("POST", "/upgrade", {"item_ids": [item2["id"]], "cash_cents": 0, "target_gift_id": "plushpepe"}, token)
    assert up["stake_cents"] == item2["gift"]["value_cents"]
    assert 0 < up["chance"] <= 0.95
    inv2 = call("GET", "/inventory", token=token)
    assert all(it["id"] != item2["id"] for it in inv2["items"])
    if up["won"]:
        assert up["item"] and up["item"]["gift_id"] == "plushpepe"
        assert any(it["id"] == up["item"]["id"] for it in inv2["items"])
    else:
        assert up["item"] is None
    expect_error(
        "POST", "/upgrade",
        {"item_ids": [item2["id"]], "cash_cents": 0, "target_gift_id": "plushpepe"}, token, 400,
    )
    print(
        f"upgrade item: chance={(up['chance'] * 100):.2f}% won={up['won']} "
        f"mult=x{up['multiplier']} inventory={inv2['count']}"
    )

    cash_up = call("POST", "/upgrade", {"item_ids": [], "cash_cents": 10, "target_gift_id": "easteregg"}, token)
    assert cash_up["stake_cents"] == 10 and cash_up["cash_cents"] == 10
    print(f"upgrade cash: chance={(cash_up['chance'] * 100):.2f}% won={cash_up['won']}")

    kinds = {row["kind"] for row in call("GET", "/history?limit=80", token=token)["items"]}
    assert {"case_open", "nft_sell", "upgrade_play"} <= kinds, kinds
    print("history kinds: case_open / nft_sell / upgrade_play на месте")

    crash_state = call("GET", "/crash/state", token=token)
    print(f"crash: state={crash_state['state']} mult={crash_state['multiplier']} bets={len(crash_state['bets'])}")
    if crash_state["state"] == "waiting":
        placed = call("POST", "/crash/bet", {"amount_cents": 10, "auto_cashout": 1.5}, token)
        print(f"crash bet: balance={money(placed['me']['balance_cents'])} bets={len(placed['bets'])}")

    check_device_login()

    asyncio.run(ws_check(token))
    print("\nSMOKE OK")


if __name__ == "__main__":
    main()

