"""Проверка Telegram WebApp initData и подписанные сессионные токены."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import time
from typing import Any
from urllib.parse import parse_qsl

from .config import INIT_DATA_MAX_AGE, SECRET_KEY, SESSION_TTL_SECONDS


def verify_init_data(init_data: str, bot_token: str) -> dict[str, Any] | None:
    """Проверяет подпись initData по алгоритму Telegram WebApp."""
    if not init_data or not bot_token:
        return None
    try:
        parsed = dict(parse_qsl(init_data, keep_blank_values=True))
        received_hash = parsed.pop("hash", None)
        if not received_hash:
            return None
        data_check_string = "\n".join(f"{k}={v}" for k, v in sorted(parsed.items()))
        secret_key = hmac.new(b"WebAppData", bot_token.encode(), hashlib.sha256).digest()
        calculated = hmac.new(
            secret_key, data_check_string.encode(), hashlib.sha256
        ).hexdigest()
        if not hmac.compare_digest(calculated, received_hash):
            return None
        auth_date = int(parsed.get("auth_date", "0") or 0)
        if auth_date and time.time() - auth_date > INIT_DATA_MAX_AGE:
            return None
        user_raw = parsed.get("user")
        if not user_raw:
            return None
        return json.loads(user_raw)
    except (ValueError, TypeError, json.JSONDecodeError):
        return None


def _sign(body: str) -> str:
    return hmac.new(SECRET_KEY.encode(), body.encode(), hashlib.sha256).hexdigest()


def _b64encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).decode().rstrip("=")


def _b64decode(raw: str) -> bytes:
    return base64.urlsafe_b64decode(raw + "=" * (-len(raw) % 4))


def issue_token(user_id: int) -> str:
    exp = int(time.time()) + SESSION_TTL_SECONDS
    body = f"{user_id}.{exp}"
    return _b64encode(f"{body}.{_sign(body)}".encode())


def verify_token(token: str) -> int | None:
    try:
        raw = _b64decode(token).decode()
        user_id_s, exp_s, sig = raw.split(".")
        body = f"{user_id_s}.{exp_s}"
        if not hmac.compare_digest(sig, _sign(body)):
            return None
        if int(exp_s) < time.time():
            return None
        return int(user_id_s)
    except (ValueError, UnicodeDecodeError):
        return None
