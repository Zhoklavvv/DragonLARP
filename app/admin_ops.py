"""Админское пополнение баланса из Telegram-бота.

Чистые функции разбора команды и форматирования ответа плюс вызов
economy.admin_topup(). Право на команду проверяет bot.py по config.ADMIN_IDS;
здесь доступа к Telegram нет, поэтому логику можно проверять без сети.
"""

from __future__ import annotations

import html
import math
import re
import time
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any

from . import config, economy

# Практически безлимитно: 100 млрд ₽ ≈ 1.3e13 центов, а потолок ниже.
# Граница — JS Number.MAX_SAFE_INTEGER; она же ниже потолка INT64 SQLite,
# выше неё баланс теряет точность в WebApp.
MAX_TOPUP_CENTS = (1 << 53) - 1

TOPUP_USAGE = (
    "Формат:\n"
    "<code>/topup &lt;ID&gt; &lt;сумма&gt; [rub|usd]</code> — пополнить игрока\n"
    "<code>/topup &lt;сумма&gt; [rub|usd]</code> — пополнить себя\n"
    "По умолчанию сумма в рублях. Можно писать «к»/«млн»/«млрд» и «$»/«usd».\n"
    "Примеры: <code>/topup 5122655641 500000</code>, "
    "<code>/topup 5122655641 100$</code>, <code>/topup 1млрд</code>"
)
SELF_TOPUP_USAGE = (
    "Формат: <code>/topup &lt;сумма&gt; [rub|usd]</code> — пополнить свой баланс.\n"
    "Работает и в группе, и в личке. По умолчанию рубли; можно «500к», "
    "«1млн», «100млрд», «100$», «50usd». Пример: <code>/topup 100млрд</code>"
)


class TopupError(ValueError):
    """Ошибка разбора команды (текст показывается только админу)."""


@dataclass(frozen=True)
class TopupRequest:
    user_id: int
    cents: int
    currency: str  # "RUB" или "USD" — в чём админ указал сумму
    amount: float  # сумма в валюте запроса


_USD_WORDS = frozenset({
    "usd", "доллар", "доллары", "долларов", "долл", "бакс", "баксы", "баксов",
})
_RUB_WORDS = frozenset({
    "rub", "руб", "рубль", "рубля", "рублей", "рублях", "р",
})
# Длинные суффиксы раньше коротких: «доллар» не должен сработать как «р».
_USD_SUFFIXES = tuple(sorted(_USD_WORDS, key=len, reverse=True))
_RUB_SUFFIXES = tuple(sorted(_RUB_WORDS, key=len, reverse=True))

_MULTIPLIERS = {
    "": 1.0,
    "к": 1e3, "k": 1e3, "тыс": 1e3, "тысяч": 1e3,
    "кк": 1e6, "kk": 1e6, "м": 1e6, "m": 1e6, "млн": 1e6,
    "mln": 1e6, "миллион": 1e6, "миллионов": 1e6, "million": 1e6,
    "млрд": 1e9, "млрд.": 1e9, "b": 1e9, "bn": 1e9, "billion": 1e9,
    "миллиард": 1e9, "миллиардов": 1e9, "миллиарда": 1e9,
}
_MULT_WORDS = {key: value for key, value in _MULTIPLIERS.items() if key}

_NUM_TOKEN_RE = re.compile(r"^([0-9][0-9.,_']*)([A-Za-zА-Яа-яЁё.]*)$")


def _strip_currency_word(word: str) -> tuple[str | None, str]:
    """Вернуть (валюта, остаток суффикса) для слова без регистра и точки."""
    for suffix in _USD_SUFFIXES:
        if word == suffix or word.endswith(suffix):
            return "USD", word[: -len(suffix)]
    for suffix in _RUB_SUFFIXES:
        if word == suffix or word.endswith(suffix):
            return "RUB", word[: -len(suffix)]
    return None, word


def _parse_number(raw: str) -> float:
    """Число с запятыми/пробелами/точками; пустые и мусорные — ошибка."""
    raw = raw.strip()
    if not raw:
        raise TopupError("Пустая сумма.")
    if "_" in raw or "'" in raw:
        raw = raw.replace("_", "").replace("'", "")
    if "." in raw and "," in raw:
        if raw.rfind(",") > raw.rfind("."):
            raw = raw.replace(".", "").replace(",", ".")
        else:
            raw = raw.replace(",", "")
    elif "," in raw:
        if re.fullmatch(r"\d{1,3}(,\d{3})+", raw):
            raw = raw.replace(",", "")
        else:
            raw = raw.replace(",", ".")
    elif raw.count(".") > 1:
        if re.fullmatch(r"\d{1,3}(\.\d{3})+", raw):
            raw = raw.replace(".", "")
        else:
            raise TopupError("Не понял сумму.")
    try:
        value = float(raw)
    except ValueError:
        raise TopupError("Не понял сумму.") from None
    if not math.isfinite(value):
        raise TopupError("Не понял сумму.")
    return value


def _parse_amount_token(token: str) -> tuple[float, str | None, float]:
    """Разобрать «500000», «300к», «100$», «1млн», «500круб»."""
    match = _NUM_TOKEN_RE.fullmatch(token)
    if not match:
        raise TopupError("Не понял сумму. Пример: 500000 или 500к.")
    number_raw, suffix_raw = match.group(1), match.group(2)
    suffix = suffix_raw.lower().rstrip(".")

    currency, rest = _strip_currency_word(suffix)
    if currency is not None:
        suffix = rest
    if suffix not in _MULTIPLIERS:
        raise TopupError("Не понял сумму. Пример: 500000 или 500к.")

    value = _parse_number(number_raw) * _MULTIPLIERS[suffix]
    return value, currency, 1.0


def parse_topup_request(
    text: str, actor_id: int, rate: float, *, allow_target_id: bool = True
) -> TopupRequest:
    """Разобрать текст команды /topup.

    Без ID пополняется сам вызвавший (actor_id). С ID — указанный игрок,
    но только когда allow_target_id=True (админская форма). Публичная форма
    в группе всегда пополняет того, кто прислал команду: даже число из 6+
    цифр рядом с суммой не должно трактоваться как чужой ID.
    Валюта: RUB по умолчанию, USD при «$»/«usd»/«доллар».
    """
    if not math.isfinite(rate) or rate <= 0:
        raise TopupError("Курс доллара не настроен.")

    parts = (text or "").strip().split(maxsplit=1)
    raw = parts[1] if len(parts) > 1 else ""
    raw = raw.replace("\u00a0", " ").replace("$", " $ ").replace("₽", " ₽ ")

    currency: str | None = None
    amount_tokens: list[str] = []
    for token in raw.split():
        low = token.lower().rstrip(".")
        if low in _USD_WORDS:
            word_currency = "USD"
        elif low in _RUB_WORDS:
            word_currency = "RUB"
        elif low == "$":
            word_currency = "USD"
        elif low == "₽":
            word_currency = "RUB"
        else:
            word_currency = None
        if word_currency is not None:
            if currency is not None and currency != word_currency:
                raise TopupError("Укажи одну валюту: рубли или доллары.")
            currency = word_currency
        else:
            amount_tokens.append(token)

    if not amount_tokens:
        raise TopupError("Не указана сумма.")

    # ID цели — первый токен от 5 цифр (реальные Telegram ID 5–10 цифр);
    # иначе сумма пишется себе, включая разряды через пробел: «/topup 1 000 000».
    user_id = actor_id
    if (
        allow_target_id
        and len(amount_tokens) >= 2
        and amount_tokens[0].isdigit()
        and len(amount_tokens[0]) >= 5
    ):
        user_id = int(amount_tokens[0])
        amount_tokens = amount_tokens[1:]
        if user_id <= 0:
            raise TopupError("ID игрока должен быть положительным числом.")
    if (
        not allow_target_id
        and len(amount_tokens) >= 2
        and amount_tokens[0].isdigit()
        and len(amount_tokens[0]) >= 5
    ):
        raise TopupError("Нельзя указать ID игрока — пополняется только твой баланс.")
    if not amount_tokens:
        raise TopupError("Не указана сумма.")
    # Один токен из 9+ цифр в админской форме — почти наверняка ID без суммы.
    if (
        allow_target_id
        and len(amount_tokens) == 1
        and amount_tokens[0].isdigit()
        and len(amount_tokens[0]) >= 9
    ):
        raise TopupError("Не указана сумма. После ID напиши сумму, например: /topup 5122655641 500000")

    extra_multiplier = 1.0
    last_word = amount_tokens[-1].lower().rstrip(".")
    if len(amount_tokens) >= 2 and last_word in _MULT_WORDS:
        extra_multiplier = _MULT_WORDS[last_word]
        amount_tokens = amount_tokens[:-1]
    if len(amount_tokens) == 1:
        amount_token = amount_tokens[0]
    elif all(token.isdigit() for token in amount_tokens):
        amount_token = "".join(amount_tokens)
    else:
        raise TopupError("Не понял сумму.")

    amount, attached_currency, token_multiplier = _parse_amount_token(amount_token)
    amount *= extra_multiplier * token_multiplier
    if attached_currency is not None:
        if currency is not None and currency != attached_currency:
            raise TopupError("Укажи одну валюту: рубли или доллары.")
        currency = attached_currency

    if not math.isfinite(amount) or amount <= 0:
        raise TopupError("Сумма должна быть больше нуля.")

    if currency == "USD":
        cents = round(amount * 100)
    else:
        currency = "RUB"
        cents = round(amount / rate * 100)

    if cents <= 0:
        raise TopupError("Сумма слишком маленькая.")
    if cents > MAX_TOPUP_CENTS:
        limit_rub = f"{MAX_TOPUP_CENTS / 100 * rate:,.0f}".replace(",", " ")
        raise TopupError(f"Сумма больше безопасного предела: ~{limit_rub} ₽ за раз.")

    return TopupRequest(user_id=user_id, cents=cents, currency=currency, amount=amount)


async def apply_topup(
    req: TopupRequest, actor_id: int, *, source: str | None = None
) -> dict[str, Any]:
    """Записать пополнение в БД; source='self' — пополнение игроком самого себя."""
    return await economy.admin_topup(req.user_id, req.cents, admin_id=actor_id, source=source)


def _usd(cents: int) -> str:
    return "$" + f"{cents / 100:,.2f}".replace(",", " ")


def _rub(cents: int, rate: float) -> str:
    return f"{cents / 100 * rate:,.0f} ₽".replace(",", " ")


def format_topup_result(result: dict[str, Any], req: TopupRequest) -> str:
    username = html.escape(str(result.get("username") or "—"))
    rate = float(result.get("rate") or config.USD_RUB_RATE)
    return (
        "✅ <b>Баланс пополнен</b>\n\n"
        f"👤 Игрок: <b>{username}</b> (<code>{int(result['user_id'])}</code>)\n"
        f"Было: <b>{_usd(int(result['before_cents']))}</b>\n"
        f"Стало: <b>{_usd(int(result['after_cents']))}</b>\n"
        f"Начислено: <b>+{_usd(int(result['cents']))}</b> "
        f"(≈ {_rub(int(result['cents']), rate)})"
    )


# --------------------------------------------------------------------------- админский Crash

MSK = timezone(timedelta(hours=3))  # в Москве переходов на летнее время нет
MIN_CRASH_MULTIPLIER = 1.01
# Ограничение против переполнения INT64 при выплате (ставка * x) и разумного x.
MAX_CRASH_MULTIPLIER = 100_000.0

CRASH_SPECIAL_USAGE = (
    "Формат:\n"
    "<code>/crashx &lt;x&gt; &lt;HH:MM&gt;</code> — сегодня по МСК (если прошло — завтра)\n"
    "<code>/crashx &lt;x&gt; DD.MM.YYYY HH:MM</code> — точная дата и время по МСК\n"
    "<code>/crashx &lt;x&gt; YYYY-MM-DDTHH:MM+03:00</code> — ISO с таймзоной\n"
    "<code>/crashx</code> — показать точку, <code>/crashx off</code> — отменить\n"
    "Примеры: <code>/crashx 10000 23:20</code>, "
    "<code>/crashx 500 23.12.2026 00:30</code>"
)


class CrashCommandError(ValueError):
    """Ошибка разбора админской команды /crashx."""


@dataclass(frozen=True)
class CrashSpecialCommand:
    kind: str  # "set" | "off" | "status"
    multiplier: float | None = None
    at: float | None = None
    at_msk: datetime | None = None


def fmt_msk(ts: float) -> str:
    return datetime.fromtimestamp(ts, tz=MSK).strftime("%d.%m.%Y %H:%M:%S МСК")


def _parse_crash_x(raw: str) -> float:
    s = raw.strip().replace(",", ".")
    if not re.fullmatch(r"\d+(?:\.\d+)?", s):
        raise CrashCommandError(f"Не понял множитель: «{raw}». Пример: 10000 или 12.5")
    try:
        value = float(s)
    except ValueError:
        raise CrashCommandError(f"Не понял множитель: «{raw}».") from None
    if not math.isfinite(value) or not (MIN_CRASH_MULTIPLIER <= value <= MAX_CRASH_MULTIPLIER):
        raise CrashCommandError(
            f"Множитель должен быть от {MIN_CRASH_MULTIPLIER:g} до {MAX_CRASH_MULTIPLIER:g}."
        )
    return round(value, 2)


def _make_msk_datetime(
    year: int, month: int, day: int, hour: int, minute: int, second: int
) -> datetime:
    try:
        return datetime(year, month, day, hour, minute, second, tzinfo=MSK)
    except ValueError:
        raise CrashCommandError("Такой даты или времени не существует.") from None


def _parse_crash_when(raw: str, now: float) -> tuple[float, datetime]:
    s = raw.strip().replace("\u00a0", " ")
    now_msk = datetime.fromtimestamp(now, tz=MSK)

    # HH:MM[:SS] — сегодня по МСК, если уже прошло, то завтра.
    m = re.fullmatch(r"(\d{1,2}):(\d{2})(?::(\d{2}))?", s)
    if m:
        hh, mm, ss = int(m[1]), int(m[2]), int(m[3] or 0)
        dt = _make_msk_datetime(now_msk.year, now_msk.month, now_msk.day, hh, mm, ss)
        if dt.timestamp() <= now + 1:
            dt = _make_msk_datetime(
                (now_msk + timedelta(days=1)).year,
                (now_msk + timedelta(days=1)).month,
                (now_msk + timedelta(days=1)).day,
                hh, mm, ss,
            )
        return dt.timestamp(), dt

    # DD.MM.YYYY HH:MM[:SS] — дата по МСК.
    m = re.fullmatch(
        r"(\d{2})\.(\d{2})\.(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?", s
    )
    if m:
        dt = _make_msk_datetime(int(m[3]), int(m[2]), int(m[1]), int(m[4]), int(m[5]), int(m[6] or 0))
        if dt.timestamp() <= now + 1:
            raise CrashCommandError(f"Время {fmt_msk(dt.timestamp())} уже прошло.")
        return dt.timestamp(), dt

    # ISO: 2026-12-22T23:20:00+03:00 / 2026-12-22T20:20:00Z / 2026-12-22 23:20 (без зоны = МСК).
    iso = re.sub(r"^(\d{4}-\d{2}-\d{2})\s+", r"\1T", s)
    iso = re.sub(r"([+-]\d{2})(\d{2})$", r"\1:\2", iso)
    try:
        dt = datetime.fromisoformat(iso.replace("Z", "+00:00").replace("z", "+00:00"))
    except ValueError:
        raise CrashCommandError("Не понял время. Пример: 23:20 или 22.12.2026 23:20") from None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=MSK)
    if dt.timestamp() <= now + 1:
        raise CrashCommandError(f"Время {fmt_msk(dt.timestamp())} уже прошло.")
    return dt.timestamp(), dt.astimezone(MSK)


def parse_crash_special(text: str, now: float | None = None) -> CrashSpecialCommand:
    """Разобрать админскую команду /crashx. Время без даты/зоны — по МСК."""
    if now is None:
        now = time.time()
    parts = (text or "").strip().split(maxsplit=1)
    args = parts[1].strip() if len(parts) > 1 else ""
    if not args:
        return CrashSpecialCommand("status")
    tokens = args.split()
    if tokens[0].lower() in {"off", "сброс", "отмена", "cancel", "стоп"}:
        if len(tokens) > 1:
            raise CrashCommandError("Для отмены напиши просто <code>/crashx off</code>.")
        return CrashSpecialCommand("off")
    if len(tokens) < 2:
        raise CrashCommandError("Укажи множитель и время взлёта.")
    multiplier = _parse_crash_x(tokens[0])
    at, at_msk = _parse_crash_when(" ".join(tokens[1:]), now)
    return CrashSpecialCommand("set", multiplier=multiplier, at=at, at_msk=at_msk)


def format_crash_special_set(cmd: CrashSpecialCommand, *, replaced: bool = False) -> str:
    assert cmd.multiplier is not None and cmd.at is not None
    text = (
        "✅ <b>Особый раунд Crash запланирован</b>\n\n"
        f"Краш: <b>×{cmd.multiplier:g}</b>\n"
        f"Взлёт: <b>{fmt_msk(cmd.at)}</b>\n"
        "Фаза ставок откроется заранее (до ~2 мин), чтобы игроки успели поставить."
    )
    if replaced:
        text += "\nПредыдущая точка заменена."
    if cmd.multiplier > 1000:
        text += (
            f"\n<i>Авто-кэшаут в API ограничен ×1000 — ×{cmd.multiplier:g} "
            "забирается кнопкой «Забрать» вручную.</i>"
        )
    return text


def format_crash_special_status(info: dict[str, Any] | None) -> str:
    if not info:
        return "Особый раунд Crash сейчас не запланирован.\n\n" + CRASH_SPECIAL_USAGE
    at = float(info["at"])
    mult = float(info["multiplier"])
    if info.get("done"):
        return (
            f"🎯 Особый раунд <b>×{mult:g}</b> на <b>{fmt_msk(at)}</b> "
            f"уже сработал (состояние: <code>{html.escape(str(info.get('state', '—')))}</code>)."
        )
    return (
        f"⏳ Запланирован особый раунд: <b>×{mult:g}</b> в <b>{fmt_msk(at)}</b>.\n"
        "Отменить: <code>/crashx off</code>"
    )
