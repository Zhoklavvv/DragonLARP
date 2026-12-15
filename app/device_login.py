"""Вход в автономном приложении по коду через Telegram-бота.

Мини-приложение внутри Telegram получает подписанный initData и проверяет его
без участия сервера Telegram. Android/iOS-обёртка и PWA открываются вне
Telegram, initData там нет, поэтому используется device flow:

1. приложение просит код: POST /api/auth/device/start;
2. игрок открывает бота по ссылке https://t.me/<bot>?start=login_<CODE>
   и подтверждает вход кнопкой (код нельзя подтвердить, просто перейдя по ссылке);
3. приложение опрашивает POST /api/auth/device/poll и получает обычный
   сессионный токен для подтвердившего Telegram-аккаунта.

Код одноразовый, живёт DEVICE_CODE_TTL_SECONDS и не даёт доступа к деньгам
до подтверждения: пока approved_by пуст, poll возвращает pending.
"""

from __future__ import annotations

import secrets
import time
from typing import Any

import aiosqlite

from . import config, economy
from .db import db

# Без похожих друг на друга символов (0/O, 1/I/L), чтобы код можно было
# продиктовать или переписать с экрана.
CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
CODE_LEN = 8


def normalize(raw_code: str) -> str:
    return "".join(ch for ch in (raw_code or "").strip().upper() if ch in CODE_ALPHABET)


def _new_code() -> str:
    return "".join(secrets.choice(CODE_ALPHABET) for _ in range(CODE_LEN))


async def start(device: str = "") -> tuple[str, int]:
    """Создаёт код входа. Возвращает (код, срок жизни в секундах)."""
    now = time.time()
    expires = now + config.DEVICE_CODE_TTL_SECONDS
    device_label = (device or "").strip()[:120]
    for _ in range(6):
        code = _new_code()
        try:
            async with db.tx() as conn:
                # Старые коды не нужны: чистим всё, что истекло больше часа назад.
                await conn.execute(
                    "DELETE FROM device_logins WHERE expires_at < ?", (now - 3600,)
                )
                await conn.execute(
                    "INSERT INTO device_logins (code, device, created_at, expires_at) VALUES (?,?,?,?)",
                    (code, device_label, now, expires),
                )
            return code, config.DEVICE_CODE_TTL_SECONDS
        except aiosqlite.IntegrityError:
            continue
    raise RuntimeError("Не удалось создать код входа")


async def approve(raw_code: str, tg_user: dict[str, Any]) -> str:
    """Подтверждает код Telegram-пользователем.

    Возвращает: ok | unknown | expired | used.
    """
    code = normalize(raw_code)
    if len(code) != CODE_LEN:
        return "unknown"
    row = await db.fetchone(
        "SELECT approved_by, expires_at, claimed_at FROM device_logins WHERE code = ?",
        (code,),
    )
    if row is None:
        return "unknown"
    if row["claimed_at"] is not None:
        return "used"
    if float(row["expires_at"]) < time.time():
        return "expired"

    # Аккаунт создаётся здесь же: к моменту выдачи токена он уже существует.
    await economy.ensure_user(tg_user)

    now = time.time()
    async with db.tx() as conn:
        cur = await conn.execute(
            "UPDATE device_logins SET approved_by = ?, approved_at = ? "
            "WHERE code = ? AND claimed_at IS NULL",
            (int(tg_user["id"]), now, code),
        )
        changed = cur.rowcount
        await cur.close()
    return "ok" if changed else "used"


async def poll(raw_code: str) -> tuple[str, int | None]:
    """Состояние кода. Возвращает (pending|ok|unknown|expired|used, user_id).

    При ok код атомарно помечается использованным: повторно токен не выдаётся.
    """
    code = normalize(raw_code)
    if len(code) != CODE_LEN:
        return "unknown", None
    row = await db.fetchone(
        "SELECT approved_by, expires_at, claimed_at FROM device_logins WHERE code = ?",
        (code,),
    )
    if row is None:
        return "unknown", None
    if row["claimed_at"] is not None:
        return "used", None
    if float(row["expires_at"]) < time.time():
        return "expired", None
    if row["approved_by"] is None:
        return "pending", None

    now = time.time()
    async with db.tx() as conn:
        cur = await conn.execute(
            "UPDATE device_logins SET claimed_at = ? WHERE code = ? AND claimed_at IS NULL",
            (now, code),
        )
        claimed = cur.rowcount
        await cur.close()
    if not claimed:
        return "used", None
    return "ok", int(row["approved_by"])
