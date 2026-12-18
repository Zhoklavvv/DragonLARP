"""Админское пополнение баланса из Telegram-бота.

Чистые функции разбора команды и форматирования ответа плюс вызов
economy.admin_topup(). Право на команду проверяет bot.py по config.ADMIN_IDS;
здесь доступа к Telegram нет, поэтому логику можно проверять без сети.
"""

from __future__ import annotations

import html
import math
import re
from dataclasses import dataclass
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
