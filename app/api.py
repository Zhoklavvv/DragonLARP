"""HTTP API мини-приложения."""

from __future__ import annotations

import time
from typing import Any, Literal

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field

from . import config, device_login, economy, gifts, nft
from .auth import issue_token, verify_init_data, verify_token
from .games import coinflip, crash, mines, plinko, roulette, shells, slots, stairs

router = APIRouter()


# --------------------------------------------------------------------------- auth


class AuthIn(BaseModel):
    init_data: str = ""
    dev: bool = False


async def current_user(authorization: str = Header(default="")) -> dict[str, Any]:
    token = authorization[7:].strip() if authorization.lower().startswith("bearer ") else authorization.strip()
    uid = verify_token(token) if token else None
    if uid is None:
        raise HTTPException(status_code=401, detail="Требуется авторизация")
    try:
        return await economy.touch_user(uid)
    except KeyError:
        raise HTTPException(status_code=401, detail="Пользователь не найден") from None


def me_payload(row: dict[str, Any]) -> dict[str, Any]:
    return economy.payload(row)


# --------------------------------------------------------------------------- models


class CurrencyIn(BaseModel):
    currency: Literal["USD", "RUB"]


class TapIn(BaseModel):
    taps: int = Field(ge=1, le=100)


class UpgradeIn(BaseModel):
    kind: Literal["tap", "energy", "auto"]


class BetIn(BaseModel):
    amount_cents: int = Field(ge=config.MIN_BET_CENTS)


class SpinIn(BetIn):
    slot_id: str = Field(min_length=1, max_length=32)


class PlinkoIn(BetIn):
    rows: int = Field(ge=8, le=16)
    risk: Literal["low", "medium", "high"]


class MinesStartIn(BetIn):
    mines: int = Field(ge=1, le=24)


class MinesRevealIn(BaseModel):
    game_id: int
    cell: int = Field(ge=0, le=24)


class MinesCashoutIn(BaseModel):
    game_id: int


class CrashBetIn(BetIn):
    auto_cashout: float | None = Field(default=None, ge=1.01, le=1000)


class StairsStartIn(BetIn):
    lane: int = Field(ge=1, le=stairs.LANES)


class StairsStepIn(BaseModel):
    game_id: int
    lane: int = Field(ge=1, le=stairs.LANES)


class StairsCashoutIn(BaseModel):
    game_id: int


class ShellsStartIn(BetIn):
    cups: int = Field(ge=3, le=8)


class ShellsPickIn(BaseModel):
    game_id: int
    cup: int = Field(ge=0, le=7)


class RouletteIn(BetIn):
    bet_type: Literal["red", "black", "number"]
    number: int | None = Field(default=None, ge=0, le=len(roulette.WHEEL) - 1)


class CoinflipIn(BetIn):
    side: Literal["heads", "tails"]


class CaseOpenIn(BaseModel):
    case_id: str = Field(min_length=1, max_length=32)
    quantity: int = Field(default=1, ge=1, le=nft.MAX_CASE_BATCH)


class SellItemIn(BaseModel):
    item_id: int = Field(ge=1)


class UpgradePlayIn(BaseModel):
    item_ids: list[int] = Field(default_factory=list, max_length=nft.MAX_UPGRADE_ITEMS)
    cash_cents: int = Field(default=0, ge=0)
    target_gift_id: str = Field(min_length=1, max_length=32)


# --------------------------------------------------------------------------- public


@router.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/config")
async def get_config() -> dict[str, Any]:
    return {
        "rate": config.USD_RUB_RATE,
        "dev_mode": config.DEV_MODE,
        "bot_username": config.BOT_USERNAME,
        "device_login": True,
        "min_bet_cents": config.MIN_BET_CENTS,
        # Совместимость со старыми клиентами в кеше: огромный sentinel = без лимита.
        "max_bet_cents": config.LEGACY_UNLIMITED_MAX_BET_CENTS,
        "start_balance_cents": config.START_BALANCE_CENTS,
        "currencies": [
            {"id": "USD", "symbol": "$", "name": "Доллар США"},
            {"id": "RUB", "symbol": "₽", "name": "Российский рубль"},
        ],
    }


@router.post("/auth")
async def auth(body: AuthIn) -> dict[str, Any]:
    tg_user: dict[str, Any] | None = None
    if body.init_data:
        tg_user = verify_init_data(body.init_data, config.BOT_TOKEN)
        if tg_user is None:
            raise HTTPException(status_code=401, detail="Не удалось проверить данные Telegram. Открой игру через бота.")
    elif body.dev and config.DEV_MODE:
        tg_user = {"id": config.DEV_USER_ID, "first_name": "Dev", "username": "dev"}
    if tg_user is None:
        raise HTTPException(status_code=401, detail="Нужен запуск из Telegram")
    row = await economy.ensure_user(tg_user)
    return {"token": issue_token(int(row["id"])), "me": me_payload(row)}


# ------------------------------------------------------- вход вне Telegram (приложение)

_dev_poll_hits: dict[str, list[float]] = {}


def _poll_rate_ok(ip: str) -> bool:
    """Простое ограничение опроса кода по IP: 120 запросов в минуту."""
    now = time.time()
    window = 60.0
    hits = [t for t in _dev_poll_hits.get(ip, ()) if now - t < window]
    if len(hits) >= config.DEVICE_POLL_MAX_PER_MINUTE:
        _dev_poll_hits[ip] = hits
        return False
    hits.append(now)
    _dev_poll_hits[ip] = hits
    if len(_dev_poll_hits) > 2048:
        for key in [k for k, v in _dev_poll_hits.items() if not v or now - v[-1] > window]:
            _dev_poll_hits.pop(key, None)
    return True


class DeviceStartIn(BaseModel):
    device: str = ""


class DevicePollIn(BaseModel):
    code: str = Field(min_length=1, max_length=32)


@router.post("/auth/device/start")
async def device_start(body: DeviceStartIn) -> dict[str, Any]:
    """Код для входа из автономного приложения (Android/iOS/PWA)."""
    code, ttl = await device_login.start(body.device)
    return {
        "code": code,
        "expires_in": ttl,
        "poll_interval": 2.0,
        "bot_username": config.BOT_USERNAME,
        "bot_url": f"https://t.me/{config.BOT_USERNAME}?start=login_{code}",
    }


@router.post("/auth/device/poll")
async def device_poll(body: DevicePollIn, request: Request) -> dict[str, Any]:
    ip = request.client.host if request.client else "unknown"
    if not _poll_rate_ok(ip):
        raise HTTPException(status_code=429, detail="Слишком много запросов. Подожди минуту.")
    status, user_id = await device_login.poll(body.code)
    if status == "unknown":
        raise HTTPException(status_code=404, detail="Код не найден. Запроси новый.")
    if status == "expired":
        raise HTTPException(status_code=410, detail="Код истёк. Запроси новый.")
    if status == "used":
        return {"status": "used"}
    if status == "ok" and user_id is not None:
        row = await economy.touch_user(user_id)
        return {"status": "ok", "token": issue_token(user_id), "me": me_payload(row)}
    return {"status": "pending"}


# --------------------------------------------------------------------------- user


@router.get("/me")
async def get_me(user: dict[str, Any] = Depends(current_user)) -> dict[str, Any]:
    return {"me": me_payload(user)}


@router.post("/currency")
async def set_currency(
    body: CurrencyIn, user: dict[str, Any] = Depends(current_user)
) -> dict[str, Any]:
    row = await economy.set_currency(int(user["id"]), body.currency)
    return {"me": me_payload(row)}


@router.get("/history")
async def get_history(
    limit: int = Query(default=30, ge=1, le=100),
    user: dict[str, Any] = Depends(current_user),
) -> dict[str, Any]:
    return {"items": await economy.history(int(user["id"]), limit)}


# --------------------------------------------------------------------------- clicker


@router.post("/clicker/tap")
async def clicker_tap(
    body: TapIn, user: dict[str, Any] = Depends(current_user)
) -> dict[str, Any]:
    row, spent, earned = await economy.tap(int(user["id"]), body.taps)
    return {
        "me": me_payload(row),
        "spent_energy": spent,
        "earned_cents": earned,
    }


@router.post("/clicker/upgrade")
async def clicker_upgrade(
    body: UpgradeIn, user: dict[str, Any] = Depends(current_user)
) -> dict[str, Any]:
    row, error = await economy.buy_upgrade(int(user["id"]), body.kind)
    if error:
        messages = {
            "max level": "Максимальный уровень",
            "not enough balance": "Недостаточно средств",
            "unknown upgrade": "Неизвестное улучшение",
        }
        raise HTTPException(status_code=400, detail=messages.get(error, error))
    assert row is not None
    return {"me": me_payload(row)}


# --------------------------------------------------------------------------- catalog


@router.get("/games")
async def games_catalog() -> dict[str, Any]:
    return {
        "slots": slots.public_slots(),
        "plinko": plinko.public_tables(),
        "mines": {"grid": 5, "cells": 25, "max_mines": 24, "min_mines": 1},
        "stairs": {
            "lanes": stairs.LANES,
            "steps": stairs.STEPS,
            "multipliers": stairs.MULTIPLIERS,
            "chance": round((stairs.LANES - 1) / stairs.LANES, 4),
        },
        "roulette": {
            "wheel": list(roulette.WHEEL),
            "color_multiplier": roulette.COLOR_MULTIPLIER,
            "number_multiplier": roulette.NUMBER_MULTIPLIER,
        },
        "coinflip": {"multiplier": coinflip.PAYOUT_MULTIPLIER},
        "shells": {
            "cups": list(shells.CUPS_OPTIONS),
            "options": shells.public_options(),
            "rtp": shells.RTP,
        },
        "limits": {
            "min_bet_cents": config.MIN_BET_CENTS,
            # Старые клиенты читают это поле; значение = «без верхнего лимита».
            "max_bet_cents": config.LEGACY_UNLIMITED_MAX_BET_CENTS,
        },
    }


# --------------------------------------------------------------------------- slots


@router.post("/slots/spin")
async def spin_slot(
    body: SpinIn, user: dict[str, Any] = Depends(current_user)
) -> dict[str, Any]:
    if body.slot_id not in slots.SLOTS_BY_ID:
        raise HTTPException(status_code=404, detail="Автомат не найден")
    uid = int(user["id"])
    row = await economy.game_bet(uid, body.amount_cents, "slots_bet", {"slot": body.slot_id})
    if row is None:
        raise HTTPException(status_code=400, detail="Недостаточно средств")
    result = slots.spin(body.slot_id, body.amount_cents)
    if result["payout_cents"] > 0:
        row = await economy.game_win(
            uid,
            result["payout_cents"],
            "slots_win",
            {
                "slot": body.slot_id,
                "bet": body.amount_cents,
                "multiplier": result["multiplier"],
            },
        )
    return {**result, "me": me_payload(row)}


# --------------------------------------------------------------------------- plinko


@router.post("/plinko/drop")
async def plinko_drop(
    body: PlinkoIn, user: dict[str, Any] = Depends(current_user)
) -> dict[str, Any]:
    uid = int(user["id"])
    if body.rows not in plinko.ROWS_OPTIONS:
        raise HTTPException(status_code=400, detail="Некорректное число рядов")
    row = await economy.game_bet(
        uid, body.amount_cents, "plinko_bet", {"rows": body.rows, "risk": body.risk}
    )
    if row is None:
        raise HTTPException(status_code=400, detail="Недостаточно средств")
    result = plinko.drop(body.amount_cents, body.rows, body.risk)
    if result["payout_cents"] > 0:
        row = await economy.game_win(
            uid,
            result["payout_cents"],
            "plinko_win",
            {"rows": body.rows, "risk": body.risk, "multiplier": result["multiplier"]},
        )
    return {**result, "me": me_payload(row)}


# --------------------------------------------------------------------------- mines


@router.get("/mines/active")
async def mines_active(user: dict[str, Any] = Depends(current_user)) -> dict[str, Any]:
    game = await mines.active_game(int(user["id"]))
    return {"game": mines._state(game) if game else None}


@router.post("/mines/start")
async def mines_start(
    body: MinesStartIn, user: dict[str, Any] = Depends(current_user)
) -> dict[str, Any]:
    game, row, error = await mines.start(int(user["id"]), body.amount_cents, body.mines)
    if error:
        raise HTTPException(status_code=400, detail=error)
    assert game is not None
    row = row or await economy.touch_user(int(user["id"]))
    return {"game": game, "me": me_payload(row)}


@router.post("/mines/reveal")
async def mines_reveal(
    body: MinesRevealIn, user: dict[str, Any] = Depends(current_user)
) -> dict[str, Any]:
    game, row, error, hit_mine = await mines.reveal(
        int(user["id"]), body.game_id, body.cell
    )
    if error and game is None:
        raise HTTPException(status_code=404, detail=error)
    if error:
        raise HTTPException(status_code=400, detail=error)
    assert game is not None
    row = row or await economy.touch_user(int(user["id"]))
    return {"game": game, "me": me_payload(row), "hit_mine": hit_mine}


@router.post("/mines/cashout")
async def mines_cashout(
    body: MinesCashoutIn, user: dict[str, Any] = Depends(current_user)
) -> dict[str, Any]:
    game, row, error = await mines.cashout(int(user["id"]), body.game_id)
    if error and game is None:
        raise HTTPException(status_code=404, detail=error)
    if error:
        raise HTTPException(status_code=400, detail=error)
    assert game is not None
    row = row or await economy.touch_user(int(user["id"]))
    return {"game": game, "me": me_payload(row)}


# --------------------------------------------------------------------------- crash


@router.get("/crash/state")
async def crash_state(user: dict[str, Any] = Depends(current_user)) -> dict[str, Any]:
    return {**crash.crash_manager.snapshot(), "me": me_payload(user)}


@router.post("/crash/bet")
async def crash_bet(
    body: CrashBetIn, user: dict[str, Any] = Depends(current_user)
) -> dict[str, Any]:
    snapshot, row, error = await crash.crash_manager.place_bet(
        int(user["id"]), body.amount_cents, body.auto_cashout
    )
    if error:
        raise HTTPException(status_code=400, detail=error)
    assert snapshot is not None and row is not None
    return {**snapshot, "me": me_payload(row)}


@router.post("/crash/cashout")
async def crash_cashout(user: dict[str, Any] = Depends(current_user)) -> dict[str, Any]:
    snapshot, row, error = await crash.crash_manager.cashout(int(user["id"]))
    if error:
        raise HTTPException(status_code=400, detail=error)
    assert snapshot is not None and row is not None
    return {**snapshot, "me": me_payload(row)}


@router.websocket("/ws/crash")
async def crash_ws(ws: WebSocket, token: str = Query(default="")) -> None:
    uid = verify_token(token) if token else None
    if uid is None:
        await ws.close(code=4401)
        return
    await ws.accept()
    await crash.crash_manager.add_socket(ws, uid)
    try:
        while True:
            await ws.receive_text()
    except WebSocketDisconnect:
        pass
    except Exception:  # noqa: BLE001
        pass
    finally:
        crash.crash_manager.remove_socket(ws)


# --------------------------------------------------------------------------- stairs


@router.get("/stairs/active")
async def stairs_active(user: dict[str, Any] = Depends(current_user)) -> dict[str, Any]:
    game = await stairs.active_game(int(user["id"]))
    return {"game": stairs._state(game) if game else None}


@router.post("/stairs/start")
async def stairs_start(
    body: StairsStartIn, user: dict[str, Any] = Depends(current_user)
) -> dict[str, Any]:
    game, row, error, last = await stairs.start(int(user["id"]), body.amount_cents, body.lane)
    if error:
        raise HTTPException(status_code=400, detail=error)
    assert game is not None
    row = row or await economy.touch_user(int(user["id"]))
    return {"game": game, "last_step": last, "me": me_payload(row)}


@router.post("/stairs/step")
async def stairs_step(
    body: StairsStepIn, user: dict[str, Any] = Depends(current_user)
) -> dict[str, Any]:
    game, row, error, last = await stairs.step(int(user["id"]), body.game_id, body.lane)
    if error and game is None:
        raise HTTPException(status_code=404, detail=error)
    if error:
        raise HTTPException(status_code=400, detail=error)
    assert game is not None
    row = row or await economy.touch_user(int(user["id"]))
    return {"game": game, "last_step": last, "me": me_payload(row)}


@router.post("/stairs/cashout")
async def stairs_cashout(
    body: StairsCashoutIn, user: dict[str, Any] = Depends(current_user)
) -> dict[str, Any]:
    game, row, error = await stairs.cashout(int(user["id"]), body.game_id)
    if error and game is None:
        raise HTTPException(status_code=404, detail=error)
    if error:
        raise HTTPException(status_code=400, detail=error)
    assert game is not None
    row = row or await economy.touch_user(int(user["id"]))
    return {"game": game, "me": me_payload(row)}


# --------------------------------------------------------------------------- напёрстки


@router.get("/shells/active")
async def shells_active(user: dict[str, Any] = Depends(current_user)) -> dict[str, Any]:
    game = await shells.active_game(int(user["id"]))
    return {"game": shells._state(game) if game else None}


@router.post("/shells/start")
async def shells_start(
    body: ShellsStartIn, user: dict[str, Any] = Depends(current_user)
) -> dict[str, Any]:
    game, row, error = await shells.start(int(user["id"]), body.amount_cents, body.cups)
    if error:
        raise HTTPException(status_code=400, detail=error)
    assert game is not None
    row = row or await economy.touch_user(int(user["id"]))
    return {"game": game, "me": me_payload(row)}


@router.post("/shells/pick")
async def shells_pick(
    body: ShellsPickIn, user: dict[str, Any] = Depends(current_user)
) -> dict[str, Any]:
    game, row, error = await shells.pick(int(user["id"]), body.game_id, body.cup)
    if error and game is None:
        raise HTTPException(status_code=404, detail=error)
    if error:
        raise HTTPException(status_code=400, detail=error)
    assert game is not None
    row = row or await economy.touch_user(int(user["id"]))
    return {"game": game, "me": me_payload(row)}


# --------------------------------------------------------------------------- roulette


@router.get("/roulette/state")
async def roulette_state() -> dict[str, Any]:
    return {
        "wheel": list(roulette.WHEEL),
        "history": roulette.history(),
        "color_multiplier": roulette.COLOR_MULTIPLIER,
        "number_multiplier": roulette.NUMBER_MULTIPLIER,
    }


@router.post("/roulette/spin")
async def roulette_spin(
    body: RouletteIn, user: dict[str, Any] = Depends(current_user)
) -> dict[str, Any]:
    if body.bet_type == "number" and body.number is None:
        raise HTTPException(status_code=400, detail="Выбери число от 0 до 14")
    uid = int(user["id"])
    row = await economy.game_bet(
        uid,
        body.amount_cents,
        "roulette_bet",
        {"bet_type": body.bet_type, "number": body.number},
    )
    if row is None:
        raise HTTPException(status_code=400, detail="Недостаточно средств")
    result = roulette.spin(body.amount_cents, body.bet_type, body.number)
    if result["payout_cents"] > 0:
        row = await economy.game_win(
            uid,
            result["payout_cents"],
            "roulette_win",
            {
                "bet_type": body.bet_type,
                "number": body.number,
                "sector": result["sector"],
                "multiplier": result["multiplier"],
            },
        )
    return {**result, "me": me_payload(row)}


# --------------------------------------------------------------------------- coinflip


@router.get("/coinflip/state")
async def coinflip_state() -> dict[str, Any]:
    return {
        "history": coinflip.history(),
        "multiplier": coinflip.PAYOUT_MULTIPLIER,
    }


@router.post("/coinflip/flip")
async def coinflip_flip(
    body: CoinflipIn, user: dict[str, Any] = Depends(current_user)
) -> dict[str, Any]:
    uid = int(user["id"])
    row = await economy.game_bet(
        uid, body.amount_cents, "coinflip_bet", {"side": body.side}
    )
    if row is None:
        raise HTTPException(status_code=400, detail="Недостаточно средств")
    result = coinflip.flip(body.amount_cents, body.side)
    if result["payout_cents"] > 0:
        row = await economy.game_win(
            uid,
            result["payout_cents"],
            "coinflip_win",
            {
                "side": body.side,
                "result": result["result"],
                "multiplier": result["multiplier"],
            },
        )
    return {**result, "me": me_payload(row)}


# --------------------------------------------------------------------------- NFT-подарки


@router.get("/cases")
async def cases_catalog() -> dict[str, Any]:
    return {
        "cases": gifts.public_cases(),
        "gifts": gifts.public_gifts(),
        "upgrade": {
            "rtp": gifts.UPGRADE_RTP,
            "max_chance": gifts.UPGRADE_MAX_CHANCE,
            "min_chance": gifts.UPGRADE_MIN_CHANCE,
            "max_items": nft.MAX_UPGRADE_ITEMS,
        },
    }


@router.get("/inventory")
async def get_inventory(user: dict[str, Any] = Depends(current_user)) -> dict[str, Any]:
    data = await nft.inventory(int(user["id"]))
    return {**data, "me": me_payload(user)}


@router.post("/cases/open")
async def open_case(
    body: CaseOpenIn, user: dict[str, Any] = Depends(current_user)
) -> dict[str, Any]:
    result, row, error = await nft.open_cases(int(user["id"]), body.case_id, body.quantity)
    if error:
        raise HTTPException(status_code=400, detail=error)
    assert result is not None and row is not None
    return {**result, "me": me_payload(row)}


@router.post("/inventory/sell")
async def sell_item(
    body: SellItemIn, user: dict[str, Any] = Depends(current_user)
) -> dict[str, Any]:
    result, row, error = await nft.sell_item(int(user["id"]), body.item_id)
    if error:
        raise HTTPException(status_code=400, detail=error)
    assert result is not None and row is not None
    return {**result, "me": me_payload(row)}


@router.post("/upgrade")
async def play_upgrade(
    body: UpgradePlayIn, user: dict[str, Any] = Depends(current_user)
) -> dict[str, Any]:
    result, row, error = await nft.upgrade(
        int(user["id"]),
        body.item_ids,
        body.cash_cents,
        body.target_gift_id,
    )
    if error:
        raise HTTPException(status_code=400, detail=error)
    assert result is not None and row is not None
    return {**result, "me": me_payload(row)}
