"""Подарки Telegram, кейсы и математика демо-экономики.

Подарки существуют только внутри демо-игры: это виртуальные предметы с
анимацией из официального Lottie-файла Telegram, они не передаются в
Telegram и не являются блокчейн-активами.

Средние цены (поле ``market_avg_ton``) — это медиана 60 последних проданных
лотов каждой коллекции на Fragment (``fragment.com/gifts/<slug>?filter=sold``),
снятая 14.12.2026. Пересчёт TON → USD — по курсу 0.7595 (tonapi.io на ту же
дату). ``PRICE_SCALE`` = 1.0: игровая оценка подарка равна реальной медиане
Fragment в долларах, поэтому цены в каталоге, инвентаре и апгрейде совпадают
с рынком. ``market_avg_*`` в API — та же медиана, ``value_cents`` — цена, по
которой подарок продаётся в баланс.
"""

from __future__ import annotations

import random
from typing import Any

RNG = random.SystemRandom()

# Апгрейд-рулетка: шанс = ставка * 0.97 / цена цели. Комиссия 3%, как у остальных игр.
UPGRADE_RTP = 0.97
UPGRADE_MAX_CHANCE = 0.95
UPGRADE_MIN_CHANCE = 0.001

MARKET_SNAPSHOT_DATE = "2026-12-14"
TON_USD_SNAPSHOT = 0.7595
PRICE_SCALE = 1.0  # 1.0 = реальная медиана Fragment; было 0.04 в демо-экономике
MARKET_SOURCE = "Fragment · медиана 60 продаж"

RARITIES: dict[str, dict[str, Any]] = {
    "common": {"label": "Common", "ru": "Обычный", "tone": "#9aa0ad", "order": 0},
    "uncommon": {"label": "Uncommon", "ru": "Необычный", "tone": "#35c26b", "order": 1},
    "rare": {"label": "Rare", "ru": "Редкий", "tone": "#3b82f6", "order": 2},
    "epic": {"label": "Epic", "ru": "Эпический", "tone": "#a855f7", "order": 3},
    "legendary": {"label": "Legendary", "ru": "Легендарный", "tone": "#f59e0b", "order": 4},
    "mythic": {"label": "Mythic", "ru": "Мифический", "tone": "#ef4444", "order": 5},
}


def _price_cents(ton: float) -> int:
    return max(1, round(ton * TON_USD_SNAPSHOT * 100 * PRICE_SCALE))


def _market_usd(ton: float) -> int:
    return round(ton * TON_USD_SNAPSHOT * 100)


GIFTS: list[dict[str, Any]] = [
    {
        "id": "easteregg",
        "name": "Easter Egg",
        "collection": "Easter Eggs",
        "rarity": "common",
        "emoji": "🥚",
        "animation": "/assets/gifts/easteregg.json",
        "market_avg_ton": 7.0,
    },
    {
        "id": "bdaycandle",
        "name": "Bday Candle",
        "collection": "Birthday Candles",
        "rarity": "common",
        "emoji": "🎂",
        "animation": "/assets/gifts/bdaycandle.json",
        "market_avg_ton": 7.6734250005,
    },
    {
        "id": "eternalcandle",
        "name": "Eternal Candle",
        "collection": "Eternal Candles",
        "rarity": "common",
        "emoji": "🕯️",
        "animation": "/assets/gifts/eternalcandle.json",
        "market_avg_ton": 8.0,
    },
    {
        "id": "freshsocks",
        "name": "Fresh Socks",
        "collection": "Fresh Socks",
        "rarity": "common",
        "emoji": "🧦",
        "animation": "/assets/gifts/freshsocks.json",
        "market_avg_ton": 8.035000499999999,
    },
    {
        "id": "holidaydrink",
        "name": "Holiday Drink",
        "collection": "Holiday Drinks",
        "rarity": "common",
        "emoji": "🥤",
        "animation": "/assets/gifts/holidaydrink.json",
        "market_avg_ton": 8.0,
    },
    {
        "id": "trappedheart",
        "name": "Trapped Heart",
        "collection": "Trapped Hearts",
        "rarity": "uncommon",
        "emoji": "💔",
        "animation": "/assets/gifts/trappedheart.json",
        "market_avg_ton": 9.50000005,
    },
    {
        "id": "lightsword",
        "name": "Light Sword",
        "collection": "Light Swords",
        "rarity": "uncommon",
        "emoji": "🗡️",
        "animation": "/assets/gifts/lightsword.json",
        "market_avg_ton": 11.0,
    },
    {
        "id": "santahat",
        "name": "Santa Hat",
        "collection": "Santa Hats",
        "rarity": "uncommon",
        "emoji": "🎅",
        "animation": "/assets/gifts/santahat.json",
        "market_avg_ton": 12.0,
    },
    {
        "id": "bunnymuffin",
        "name": "Bunny Muffin",
        "collection": "Bunny Muffins",
        "rarity": "uncommon",
        "emoji": "🧁",
        "animation": "/assets/gifts/bunnymuffin.json",
        "market_avg_ton": 14.0,
    },
    {
        "id": "crystalball",
        "name": "Crystal Ball",
        "collection": "Crystal Balls",
        "rarity": "rare",
        "emoji": "🔮",
        "animation": "/assets/gifts/crystalball.json",
        "market_avg_ton": 20.0,
    },
    {
        "id": "diamondring",
        "name": "Diamond Ring",
        "collection": "Diamond Rings",
        "rarity": "rare",
        "emoji": "💍",
        "animation": "/assets/gifts/diamondring.json",
        "market_avg_ton": 26.0,
    },
    {
        "id": "genielamp",
        "name": "Genie Lamp",
        "collection": "Genie Lamps",
        "rarity": "epic",
        "emoji": "🧞",
        "animation": "/assets/gifts/genielamp.json",
        "market_avg_ton": 49.4499999995,
    },
    {
        "id": "nekohelmet",
        "name": "Neko Helmet",
        "collection": "Neko Helmets",
        "rarity": "epic",
        "emoji": "🐱",
        "animation": "/assets/gifts/nekohelmet.json",
        "market_avg_ton": 52.0,
    },
    {
        "id": "durovscap",
        "name": "Durov's Cap",
        "collection": "Durov's Caps",
        "rarity": "legendary",
        "emoji": "🧢",
        "animation": "/assets/gifts/durovscap.json",
        "market_avg_ton": 411.5,
    },
    {
        "id": "plushpepe",
        "name": "Plush Pepe",
        "collection": "Plush Pepes",
        "rarity": "mythic",
        "emoji": "🧸",
        "animation": "/assets/gifts/plushpepe.json",
        "market_avg_ton": 1312.0,
    },
    # Дополнительные подарки: анимации — официальные TGS Telegram из gift_probe,
    # медианы 60 продаж сняты с Fragment 17.12.2026 (tools/fragment_prices_extra.json).
    # Редкость и название коллекции — игровая классификация по цене, не поле Fragment.
    {
        "id": "hypnolollipop",
        "name": "Hypno Lollipop",
        "collection": "Hypno Lollipops",
        "rarity": "rare",
        "emoji": "🍭",
        "animation": "/assets/gifts/hypnolollipop.json",
        "market_avg_ton": 33.0,
    },
    {
        "id": "jellybunny",
        "name": "Jelly Bunny",
        "collection": "Jelly Bunnies",
        "rarity": "epic",
        "emoji": "🐰",
        "animation": "/assets/gifts/jellybunny.json",
        "market_avg_ton": 55.0,
    },
    {
        "id": "madpumpkin",
        "name": "Mad Pumpkin",
        "collection": "Mad Pumpkins",
        "rarity": "epic",
        "emoji": "🎃",
        "animation": "/assets/gifts/madpumpkin.json",
        "market_avg_ton": 55.0,
    },
    {
        "id": "lovepotion",
        "name": "Love Potion",
        "collection": "Love Potions",
        "rarity": "epic",
        "emoji": "🧪",
        "animation": "/assets/gifts/lovepotion.json",
        "market_avg_ton": 68.0,
    },
    {
        "id": "restlessjar",
        "name": "Restless Jar",
        "collection": "Restless Jars",
        "rarity": "epic",
        "emoji": "🫙",
        "animation": "/assets/gifts/restlessjar.json",
        "market_avg_ton": 70.5,
    },
    {
        "id": "artisanbrick",
        "name": "Artisan Brick",
        "collection": "Artisan Bricks",
        "rarity": "legendary",
        "emoji": "🧱",
        "animation": "/assets/gifts/artisanbrick.json",
        "market_avg_ton": 150.0,
    },
    {
        "id": "bondedring",
        "name": "Bonded Ring",
        "collection": "Bonded Rings",
        "rarity": "legendary",
        "emoji": "💍",
        "animation": "/assets/gifts/bondedring.json",
        "market_avg_ton": 199.0,
    },
    {
        "id": "nailbracelet",
        "name": "Nail Bracelet",
        "collection": "Nail Bracelets",
        "rarity": "legendary",
        "emoji": "💅",
        "animation": "/assets/gifts/nailbracelet.json",
        "market_avg_ton": 310.0,
    },
    {
        "id": "signetring",
        "name": "Signet Ring",
        "collection": "Signet Rings",
        "rarity": "legendary",
        "emoji": "💍",
        "animation": "/assets/gifts/signetring.json",
        "market_avg_ton": 350.0,
    },
    {
        "id": "preciouspeach",
        "name": "Precious Peach",
        "collection": "Precious Peaches",
        "rarity": "legendary",
        "emoji": "🍑",
        "animation": "/assets/gifts/preciouspeach.json",
        "market_avg_ton": 451.975,
    },
]

for _gift in GIFTS:
    _gift["value_cents"] = _price_cents(float(_gift["market_avg_ton"]))
    _gift["market_avg_usd_cents"] = _market_usd(float(_gift["market_avg_ton"]))

GIFTS_BY_ID = {gift["id"]: gift for gift in GIFTS}

# Веса подобраны под RTP ≈ 97% (проверяется tools/nft_check.py и smoke_test.py).
# Цены кейсов рассчитаны от реальных цен подарков: EV / 0.97, округлённо.
# Вес указан в тысячных долях (1000 = 100%).
CASES: list[dict[str, Any]] = [
    {
        "id": "starter",
        "name": "Стартовый кейс",
        "tagline": "Тёплые подарки и шанс поймать Genie Lamp",
        "price_cents": 1250,
        "theme": "starter",
        "art": ["🎂", "🧦", "🧁"],
        "drops": [
            ("easteregg", 60),
            ("bdaycandle", 60),
            ("eternalcandle", 60),
            ("freshsocks", 70),
            ("holidaydrink", 60),
            ("trappedheart", 80),
            ("lightsword", 80),
            ("santahat", 60),
            ("bunnymuffin", 100),
            ("crystalball", 150),
            ("diamondring", 170),
            ("genielamp", 50),
        ],
    },
    {
        "id": "neon",
        "name": "Неоновый кейс",
        "tagline": "Neko Helmet, Genie Lamp и Durov's Cap",
        "price_cents": 5000,
        "theme": "neon",
        "art": ["🐱", "🧞", "🧢"],
        "drops": [
            ("bdaycandle", 7),
            ("eternalcandle", 6),
            ("holidaydrink", 6),
            ("trappedheart", 30),
            ("lightsword", 50),
            ("santahat", 80),
            ("bunnymuffin", 120),
            ("crystalball", 190),
            ("diamondring", 165),
            ("genielamp", 145),
            ("nekohelmet", 105),
            ("durovscap", 96),
        ],
    },
    {
        "id": "royal",
        "name": "Королевский кейс",
        "tagline": "Plush Pepe и Durov's Cap — главные подарки",
        "price_cents": 12500,
        "theme": "royal",
        "art": ["🧸", "🧢", "💍"],
        "drops": [
            ("bunnymuffin", 292),
            ("santahat", 280),
            ("crystalball", 170),
            ("diamondring", 40),
            ("genielamp", 30),
            ("nekohelmet", 20),
            ("durovscap", 84),
            ("plushpepe", 84),
        ],
    },
    {
        "id": "cosmic",
        "name": "Легендарный кейс",
        "tagline": "Каждый пятый дроп — Plush Pepe",
        "price_cents": 25000,
        "theme": "cosmic",
        "art": ["🧸", "🧞", "🧢"],
        "drops": [
            ("crystalball", 10),
            ("diamondring", 10),
            ("genielamp", 301),
            ("nekohelmet", 436),
            ("durovscap", 42),
            ("plushpepe", 201),
        ],
    },
    {
        "id": "sweet",
        "name": "Сладкий кейс",
        "tagline": "Hypno Lollipop, Jelly Bunny и Love Potion",
        "price_cents": 3359,
        "theme": "sweet",
        "art": ["🍭", "🐰", "🧪"],
        "drops": [
            ("easteregg", 30),
            ("bdaycandle", 30),
            ("holidaydrink", 30),
            ("bunnymuffin", 100),
            ("trappedheart", 60),
            ("hypnolollipop", 150),
            ("jellybunny", 150),
            ("madpumpkin", 150),
            ("lovepotion", 130),
            ("restlessjar", 130),
            ("crystalball", 40),
        ],
    },
    {
        "id": "craft",
        "name": "Кейс мастеров",
        "tagline": "Artisan Brick, Bonded Ring и Signet Ring",
        "price_cents": 10362,
        "theme": "craft",
        "art": ["🧱", "💍", "🫙"],
        "drops": [
            ("lightsword", 80),
            ("santahat", 70),
            ("diamondring", 120),
            ("hypnolollipop", 120),
            ("restlessjar", 130),
            ("artisanbrick", 150),
            ("bondedring", 130),
            ("signetring", 100),
            ("nailbracelet", 100),
        ],
    },
    {
        "id": "premium",
        "name": "Премиум кейс",
        "tagline": "Precious Peach, Nail Bracelet и Plush Pepe",
        "price_cents": 24003,
        "theme": "premium",
        "art": ["🍑", "💅", "🧸"],
        "drops": [
            ("crystalball", 20),
            ("genielamp", 70),
            ("nekohelmet", 90),
            ("artisanbrick", 130),
            ("bondedring", 150),
            ("signetring", 140),
            ("nailbracelet", 150),
            ("preciouspeach", 130),
            ("durovscap", 70),
            ("plushpepe", 50),
        ],
    },
]

CASES_BY_ID = {case["id"]: case for case in CASES}


def _validate() -> None:
    ids = set()
    for gift in GIFTS:
        assert gift["id"] not in ids, f"duplicate gift id {gift['id']}"
        ids.add(gift["id"])
        assert gift["rarity"] in RARITIES, gift["id"]
        assert int(gift["value_cents"]) > 0, gift["id"]
        assert gift["animation"].startswith("/assets/gifts/"), gift["id"]
    for case in CASES:
        total = sum(int(weight) for _, weight in case["drops"])
        assert total == 1000, f"{case['id']}: weights must sum to 1000, got {total}"
        for gift_id, weight in case["drops"]:
            assert gift_id in GIFTS_BY_ID, f"{case['id']}: unknown gift {gift_id}"
            assert int(weight) > 0, f"{case['id']}: bad weight for {gift_id}"


_validate()


def public_gift(gift: dict[str, Any]) -> dict[str, Any]:
    rarity = RARITIES[gift["rarity"]]
    return {
        "id": gift["id"],
        "name": gift["name"],
        "collection": gift["collection"],
        "rarity": gift["rarity"],
        "rarity_label": rarity["label"],
        "rarity_ru": rarity["ru"],
        "rarity_tone": rarity["tone"],
        "emoji": gift["emoji"],
        "animation": gift["animation"],
        "value_cents": int(gift["value_cents"]),
        "market_avg_ton": round(float(gift["market_avg_ton"]), 2),
        "market_avg_usd_cents": int(gift["market_avg_usd_cents"]),
        "market_source": MARKET_SOURCE,
        "market_date": MARKET_SNAPSHOT_DATE,
        "market_ton_usd": TON_USD_SNAPSHOT,
    }


def public_gifts() -> list[dict[str, Any]]:
    return [public_gift(gift) for gift in GIFTS]


def case_total_weight(case: dict[str, Any]) -> int:
    return sum(int(weight) for _, weight in case["drops"])


def case_ev_cents(case: dict[str, Any]) -> float:
    total = case_total_weight(case)
    return sum(
        GIFTS_BY_ID[gift_id]["value_cents"] * int(weight) for gift_id, weight in case["drops"]
    ) / total


def public_case(case: dict[str, Any]) -> dict[str, Any]:
    total = case_total_weight(case)
    drops = [
        {
            "gift": public_gift(GIFTS_BY_ID[gift_id]),
            "weight": int(weight),
            "chance": round(int(weight) / total, 5),
        }
        for gift_id, weight in case["drops"]
    ]
    drops.sort(key=lambda item: item["gift"]["value_cents"])
    price = int(case["price_cents"])
    return {
        "id": case["id"],
        "name": case["name"],
        "tagline": case["tagline"],
        "price_cents": price,
        "theme": case["theme"],
        "art": list(case["art"]),
        "drops": drops,
        "rtp": round(case_ev_cents(case) / price * 100, 2),
    }


def public_cases() -> list[dict[str, Any]]:
    return [public_case(case) for case in CASES]


def weighted_gift_id(case: dict[str, Any], rng: random.Random | random.SystemRandom = RNG) -> str:
    total = case_total_weight(case)
    ticket = rng.randrange(total)
    upto = 0
    for gift_id, weight in case["drops"]:
        upto += int(weight)
        if ticket < upto:
            return gift_id
    return case["drops"][-1][0]


def upgrade_chance(stake_cents: int, target_cents: int) -> float:
    """Доля банка, которая идёт на выплату: stake * RTP / target."""
    if target_cents <= 0 or stake_cents <= 0:
        return 0.0
    return stake_cents * UPGRADE_RTP / target_cents
