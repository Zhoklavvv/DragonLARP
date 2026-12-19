/* Сгенерировано tools/gen_offline_data.py — не редактировать вручную.
   Источник: app/gifts.py, app/games/*, app/config.py. */

export const DATA = {
 "config":{
  "rate":90.0,
  "dev_mode":false,
  "bot_username":"dragonlarp_bot",
  "device_login":false,
  "min_bet_cents":1,
  "start_balance_cents":12500,
  "currencies":[
   {
    "id":"USD",
    "symbol":"$",
    "name":"Доллар США"
   },
   {
    "id":"RUB",
    "symbol":"₽",
    "name":"Российский рубль"
   }
  ]
 },
 "games":{
  "slots":[
   {
    "id":"sugar",
    "name":"Sugar Megarush",
    "provider":"Dragon Soft",
    "theme":"candy",
    "tagline":"Карамельный scatter-pay 7×7",
    "symbols":[
     "🍬",
     "🍭",
     "🍩",
     "🍫",
     "🍒",
     "🧸",
     "💎",
     "⭐",
     "👑"
    ],
    "rtp":96.03,
    "rows":7,
    "cols":7,
    "min_match":10
   },
   {
    "id":"gates",
    "name":"Gates of Olympus",
    "provider":"Dragon Soft",
    "theme":"greek",
    "tagline":"Молнии Зевса и scatter-pay 7×7",
    "symbols":[
     "🍇",
     "🏺",
     "🦉",
     "🛡️",
     "💎",
     "👑",
     "⚡",
     "🔱",
     "🌩️"
    ],
    "rtp":96.03,
    "rows":7,
    "cols":7,
    "min_match":10
   },
   {
    "id":"bonanza",
    "name":"Sweet Bonanza",
    "provider":"Dragon Soft",
    "theme":"fruit",
    "tagline":"Фруктовая бомба 7×7",
    "symbols":[
     "🍏",
     "🍌",
     "🍇",
     "🍓",
     "🍑",
     "🍬",
     "💣",
     "🍭",
     "🌈"
    ],
    "rtp":96.03,
    "rows":7,
    "cols":7,
    "min_match":10
   },
   {
    "id":"santa",
    "name":"Book of Santa 2",
    "provider":"Dragon Soft",
    "theme":"santa",
    "tagline":"Праздничный scatter-pay",
    "symbols":[
     "🔔",
     "❄️",
     "🧦",
     "🎄",
     "🦌",
     "🎁",
     "📖",
     "⭐",
     "🎅"
    ],
    "rtp":96.03,
    "rows":7,
    "cols":7,
    "min_match":10
   },
   {
    "id":"anubis",
    "name":"Anubis Wrath",
    "provider":"Dragon Soft",
    "theme":"egypt",
    "tagline":"Проклятие Анубиса 7×7",
    "symbols":[
     "🏺",
     "🐍",
     "🦂",
     "☀️",
     "🦅",
     "👁️",
     "🐺",
     "⚱️",
     "👑"
    ],
    "rtp":96.03,
    "rows":7,
    "cols":7,
    "min_match":10
   },
   {
    "id":"trillion",
    "name":"Bonanza Trillion",
    "provider":"Dragon Soft",
    "theme":"clover",
    "tagline":"Клевер удачи и большие кластеры",
    "symbols":[
     "🍋",
     "🍒",
     "🔔",
     "🪙",
     "🍀",
     "💎",
     "⭐",
     "🌈",
     "👑"
    ],
    "rtp":96.03,
    "rows":7,
    "cols":7,
    "min_match":10
   },
   {
    "id":"doghouse",
    "name":"The Dog House",
    "provider":"Dragon Soft",
    "theme":"dogs",
    "tagline":"Псы удачи и scatter-pay 7×7",
    "symbols":[
     "🦴",
     "🐶",
     "🐕",
     "🐩",
     "🦮",
     "🐕‍🦺",
     "🏠",
     "⭐",
     "👑"
    ],
    "rtp":96.03,
    "rows":7,
    "cols":7,
    "min_match":10
   },
   {
    "id":"bigbass",
    "name":"Big Bass Bonanza",
    "provider":"Dragon Soft",
    "theme":"fishing",
    "tagline":"Рыбалка на big wins 7×7",
    "symbols":[
     "🐟",
     "🎣",
     "🪣",
     "🐠",
     "🦑",
     "💧",
     "💰",
     "🎣",
     "👑"
    ],
    "rtp":96.03,
    "rows":7,
    "cols":7,
    "min_match":10
   },
   {
    "id":"olympus1000",
    "name":"Gates of Olympus 1000",
    "provider":"Dragon Soft",
    "theme":"storm",
    "tagline":"Молнии Зевса в thousand-версии",
    "symbols":[
     "💎",
     "🏺",
     "🦉",
     "🛡️",
     "🔱",
     "⚡",
     "🌩️",
     "🌟",
     "👑"
    ],
    "rtp":96.03,
    "rows":7,
    "cols":7,
    "min_match":10
   },
   {
    "id":"westgold",
    "name":"Wild West Gold",
    "provider":"Dragon Soft",
    "theme":"west",
    "tagline":"Золото Дикого Запада 7×7",
    "symbols":[
     "🤠",
     "🐎",
     "🌵",
     "🪙",
     "🔫",
     "🧨",
     "⭐",
     "💰",
     "👑"
    ],
    "rtp":96.03,
    "rows":7,
    "cols":7,
    "min_match":10
   }
  ],
  "plinko":{
   "rows":[
    8,
    10,
    12,
    14,
    16
   ],
   "risks":[
    "low",
    "medium",
    "high"
   ],
   "tables":{
    "8":{
     "low":[
      2.7,
      1.86,
      1.28,
      0.89,
      0.61,
      0.89,
      1.28,
      1.86,
      2.7
     ],
     "medium":[
      5.53,
      2.84,
      1.46,
      0.75,
      0.38,
      0.75,
      1.46,
      2.84,
      5.53
     ],
     "high":[
      10.6,
      4.0,
      1.51,
      0.57,
      0.22,
      0.57,
      1.51,
      4.0,
      10.6
     ]
    },
    "10":{
     "low":[
      3.65,
      2.52,
      1.73,
      1.2,
      0.82,
      0.57,
      0.82,
      1.2,
      1.73,
      2.52,
      3.65
     ],
     "medium":[
      9.33,
      4.78,
      2.45,
      1.26,
      0.64,
      0.33,
      0.64,
      1.26,
      2.45,
      4.78,
      9.33
     ],
     "high":[
      21.49,
      8.11,
      3.06,
      1.16,
      0.44,
      0.2,
      0.44,
      1.16,
      3.06,
      8.11,
      21.49
     ]
    },
    "12":{
     "low":[
      4.97,
      3.43,
      2.37,
      1.63,
      1.13,
      0.78,
      0.54,
      0.78,
      1.13,
      1.63,
      2.37,
      3.43,
      4.97
     ],
     "medium":[
      15.93,
      8.17,
      4.19,
      2.15,
      1.1,
      0.56,
      0.29,
      0.56,
      1.1,
      2.15,
      4.19,
      8.17,
      15.93
     ],
     "high":[
      44.14,
      16.66,
      6.29,
      2.37,
      0.89,
      0.34,
      0.2,
      0.34,
      0.89,
      2.37,
      6.29,
      16.66,
      44.14
     ]
    },
    "14":{
     "low":[
      6.83,
      4.71,
      3.25,
      2.24,
      1.55,
      1.07,
      0.73,
      0.51,
      0.73,
      1.07,
      1.55,
      2.24,
      3.25,
      4.71,
      6.83
     ],
     "medium":[
      27.22,
      13.96,
      7.16,
      3.67,
      1.88,
      0.97,
      0.49,
      0.25,
      0.49,
      0.97,
      1.88,
      3.67,
      7.16,
      13.96,
      27.22
     ],
     "high":[
      91.68,
      34.6,
      13.05,
      4.93,
      1.86,
      0.7,
      0.26,
      0.2,
      0.26,
      0.7,
      1.86,
      4.93,
      13.05,
      34.6,
      91.68
     ]
    },
    "16":{
     "low":[
      9.37,
      6.46,
      4.45,
      3.07,
      2.12,
      1.46,
      1.01,
      0.7,
      0.48,
      0.7,
      1.01,
      1.46,
      2.12,
      3.07,
      4.45,
      6.46,
      9.37
     ],
     "medium":[
      46.66,
      23.93,
      12.27,
      6.29,
      3.23,
      1.65,
      0.85,
      0.44,
      0.22,
      0.44,
      0.85,
      1.65,
      3.23,
      6.29,
      12.27,
      23.93,
      46.66
     ],
     "high":[
      190.15,
      71.75,
      27.08,
      10.22,
      3.86,
      1.46,
      0.55,
      0.21,
      0.2,
      0.21,
      0.55,
      1.46,
      3.86,
      10.22,
      27.08,
      71.75,
      190.15
     ]
    }
   },
   "rtp":{
    "low":97.0,
    "medium":96.94,
    "high":97.07
   }
  },
  "mines":{
   "grid":5,
   "cells":25,
   "max_mines":24,
   "min_mines":1
  },
  "stairs":{
   "lanes":7,
   "steps":12,
   "multipliers":[
    1.0,
    1.13,
    1.32,
    1.54,
    1.8,
    2.1,
    2.45,
    2.85,
    3.33,
    3.88,
    4.53,
    5.29,
    6.17
   ],
   "chance":0.8571
  },
  "roulette":{
   "wheel":[
    0,
    1,
    8,
    2,
    9,
    3,
    10,
    4,
    11,
    5,
    12,
    6,
    13,
    7,
    14
   ],
   "color_multiplier":2.08,
   "number_multiplier":14.55
  },
  "coinflip":{
   "multiplier":1.94
  },
  "shells":{
   "cups":[
    3,
    5,
    8
   ],
   "options":[
    {
     "cups":3,
     "multiplier":2.91,
     "chance":0.333333,
     "rtp":0.97
    },
    {
     "cups":5,
     "multiplier":4.85,
     "chance":0.2,
     "rtp":0.97
    },
    {
     "cups":8,
     "multiplier":7.76,
     "chance":0.125,
     "rtp":0.97
    }
   ],
   "rtp":0.97
  },
  "limits":{
   "min_bet_cents":1
  }
 },
 "cases":{
  "cases":[
   {
    "id":"starter",
    "name":"Стартовый кейс",
    "tagline":"Тёплые подарки и шанс поймать Genie Lamp",
    "price_cents":1250,
    "theme":"starter",
    "art":[
     "🎂",
     "🧦",
     "🧁"
    ],
    "drops":[
     {
      "gift":{
       "id":"easteregg",
       "name":"Easter Egg",
       "collection":"Easter Eggs",
       "rarity":"common",
       "rarity_label":"Common",
       "rarity_ru":"Обычный",
       "rarity_tone":"#9aa0ad",
       "emoji":"🥚",
       "animation":"/assets/gifts/easteregg.json",
       "value_cents":532,
       "market_avg_ton":7.0,
       "market_avg_usd_cents":532,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":60,
      "chance":0.06
     },
     {
      "gift":{
       "id":"bdaycandle",
       "name":"Bday Candle",
       "collection":"Birthday Candles",
       "rarity":"common",
       "rarity_label":"Common",
       "rarity_ru":"Обычный",
       "rarity_tone":"#9aa0ad",
       "emoji":"🎂",
       "animation":"/assets/gifts/bdaycandle.json",
       "value_cents":583,
       "market_avg_ton":7.67,
       "market_avg_usd_cents":583,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":60,
      "chance":0.06
     },
     {
      "gift":{
       "id":"eternalcandle",
       "name":"Eternal Candle",
       "collection":"Eternal Candles",
       "rarity":"common",
       "rarity_label":"Common",
       "rarity_ru":"Обычный",
       "rarity_tone":"#9aa0ad",
       "emoji":"🕯️",
       "animation":"/assets/gifts/eternalcandle.json",
       "value_cents":608,
       "market_avg_ton":8.0,
       "market_avg_usd_cents":608,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":60,
      "chance":0.06
     },
     {
      "gift":{
       "id":"holidaydrink",
       "name":"Holiday Drink",
       "collection":"Holiday Drinks",
       "rarity":"common",
       "rarity_label":"Common",
       "rarity_ru":"Обычный",
       "rarity_tone":"#9aa0ad",
       "emoji":"🥤",
       "animation":"/assets/gifts/holidaydrink.json",
       "value_cents":608,
       "market_avg_ton":8.0,
       "market_avg_usd_cents":608,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":60,
      "chance":0.06
     },
     {
      "gift":{
       "id":"freshsocks",
       "name":"Fresh Socks",
       "collection":"Fresh Socks",
       "rarity":"common",
       "rarity_label":"Common",
       "rarity_ru":"Обычный",
       "rarity_tone":"#9aa0ad",
       "emoji":"🧦",
       "animation":"/assets/gifts/freshsocks.json",
       "value_cents":610,
       "market_avg_ton":8.04,
       "market_avg_usd_cents":610,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":70,
      "chance":0.07
     },
     {
      "gift":{
       "id":"trappedheart",
       "name":"Trapped Heart",
       "collection":"Trapped Hearts",
       "rarity":"uncommon",
       "rarity_label":"Uncommon",
       "rarity_ru":"Необычный",
       "rarity_tone":"#35c26b",
       "emoji":"💔",
       "animation":"/assets/gifts/trappedheart.json",
       "value_cents":722,
       "market_avg_ton":9.5,
       "market_avg_usd_cents":722,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":80,
      "chance":0.08
     },
     {
      "gift":{
       "id":"lightsword",
       "name":"Light Sword",
       "collection":"Light Swords",
       "rarity":"uncommon",
       "rarity_label":"Uncommon",
       "rarity_ru":"Необычный",
       "rarity_tone":"#35c26b",
       "emoji":"🗡️",
       "animation":"/assets/gifts/lightsword.json",
       "value_cents":835,
       "market_avg_ton":11.0,
       "market_avg_usd_cents":835,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":80,
      "chance":0.08
     },
     {
      "gift":{
       "id":"santahat",
       "name":"Santa Hat",
       "collection":"Santa Hats",
       "rarity":"uncommon",
       "rarity_label":"Uncommon",
       "rarity_ru":"Необычный",
       "rarity_tone":"#35c26b",
       "emoji":"🎅",
       "animation":"/assets/gifts/santahat.json",
       "value_cents":911,
       "market_avg_ton":12.0,
       "market_avg_usd_cents":911,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":60,
      "chance":0.06
     },
     {
      "gift":{
       "id":"bunnymuffin",
       "name":"Bunny Muffin",
       "collection":"Bunny Muffins",
       "rarity":"uncommon",
       "rarity_label":"Uncommon",
       "rarity_ru":"Необычный",
       "rarity_tone":"#35c26b",
       "emoji":"🧁",
       "animation":"/assets/gifts/bunnymuffin.json",
       "value_cents":1063,
       "market_avg_ton":14.0,
       "market_avg_usd_cents":1063,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":100,
      "chance":0.1
     },
     {
      "gift":{
       "id":"crystalball",
       "name":"Crystal Ball",
       "collection":"Crystal Balls",
       "rarity":"rare",
       "rarity_label":"Rare",
       "rarity_ru":"Редкий",
       "rarity_tone":"#3b82f6",
       "emoji":"🔮",
       "animation":"/assets/gifts/crystalball.json",
       "value_cents":1519,
       "market_avg_ton":20.0,
       "market_avg_usd_cents":1519,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":150,
      "chance":0.15
     },
     {
      "gift":{
       "id":"diamondring",
       "name":"Diamond Ring",
       "collection":"Diamond Rings",
       "rarity":"rare",
       "rarity_label":"Rare",
       "rarity_ru":"Редкий",
       "rarity_tone":"#3b82f6",
       "emoji":"💍",
       "animation":"/assets/gifts/diamondring.json",
       "value_cents":1975,
       "market_avg_ton":26.0,
       "market_avg_usd_cents":1975,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":170,
      "chance":0.17
     },
     {
      "gift":{
       "id":"genielamp",
       "name":"Genie Lamp",
       "collection":"Genie Lamps",
       "rarity":"epic",
       "rarity_label":"Epic",
       "rarity_ru":"Эпический",
       "rarity_tone":"#a855f7",
       "emoji":"🧞",
       "animation":"/assets/gifts/genielamp.json",
       "value_cents":3756,
       "market_avg_ton":49.45,
       "market_avg_usd_cents":3756,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":50,
      "chance":0.05
     }
    ],
    "rtp":97.56
   },
   {
    "id":"neon",
    "name":"Неоновый кейс",
    "tagline":"Neko Helmet, Genie Lamp и Durov's Cap",
    "price_cents":5000,
    "theme":"neon",
    "art":[
     "🐱",
     "🧞",
     "🧢"
    ],
    "drops":[
     {
      "gift":{
       "id":"bdaycandle",
       "name":"Bday Candle",
       "collection":"Birthday Candles",
       "rarity":"common",
       "rarity_label":"Common",
       "rarity_ru":"Обычный",
       "rarity_tone":"#9aa0ad",
       "emoji":"🎂",
       "animation":"/assets/gifts/bdaycandle.json",
       "value_cents":583,
       "market_avg_ton":7.67,
       "market_avg_usd_cents":583,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":7,
      "chance":0.007
     },
     {
      "gift":{
       "id":"eternalcandle",
       "name":"Eternal Candle",
       "collection":"Eternal Candles",
       "rarity":"common",
       "rarity_label":"Common",
       "rarity_ru":"Обычный",
       "rarity_tone":"#9aa0ad",
       "emoji":"🕯️",
       "animation":"/assets/gifts/eternalcandle.json",
       "value_cents":608,
       "market_avg_ton":8.0,
       "market_avg_usd_cents":608,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":6,
      "chance":0.006
     },
     {
      "gift":{
       "id":"holidaydrink",
       "name":"Holiday Drink",
       "collection":"Holiday Drinks",
       "rarity":"common",
       "rarity_label":"Common",
       "rarity_ru":"Обычный",
       "rarity_tone":"#9aa0ad",
       "emoji":"🥤",
       "animation":"/assets/gifts/holidaydrink.json",
       "value_cents":608,
       "market_avg_ton":8.0,
       "market_avg_usd_cents":608,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":6,
      "chance":0.006
     },
     {
      "gift":{
       "id":"trappedheart",
       "name":"Trapped Heart",
       "collection":"Trapped Hearts",
       "rarity":"uncommon",
       "rarity_label":"Uncommon",
       "rarity_ru":"Необычный",
       "rarity_tone":"#35c26b",
       "emoji":"💔",
       "animation":"/assets/gifts/trappedheart.json",
       "value_cents":722,
       "market_avg_ton":9.5,
       "market_avg_usd_cents":722,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":30,
      "chance":0.03
     },
     {
      "gift":{
       "id":"lightsword",
       "name":"Light Sword",
       "collection":"Light Swords",
       "rarity":"uncommon",
       "rarity_label":"Uncommon",
       "rarity_ru":"Необычный",
       "rarity_tone":"#35c26b",
       "emoji":"🗡️",
       "animation":"/assets/gifts/lightsword.json",
       "value_cents":835,
       "market_avg_ton":11.0,
       "market_avg_usd_cents":835,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":50,
      "chance":0.05
     },
     {
      "gift":{
       "id":"santahat",
       "name":"Santa Hat",
       "collection":"Santa Hats",
       "rarity":"uncommon",
       "rarity_label":"Uncommon",
       "rarity_ru":"Необычный",
       "rarity_tone":"#35c26b",
       "emoji":"🎅",
       "animation":"/assets/gifts/santahat.json",
       "value_cents":911,
       "market_avg_ton":12.0,
       "market_avg_usd_cents":911,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":80,
      "chance":0.08
     },
     {
      "gift":{
       "id":"bunnymuffin",
       "name":"Bunny Muffin",
       "collection":"Bunny Muffins",
       "rarity":"uncommon",
       "rarity_label":"Uncommon",
       "rarity_ru":"Необычный",
       "rarity_tone":"#35c26b",
       "emoji":"🧁",
       "animation":"/assets/gifts/bunnymuffin.json",
       "value_cents":1063,
       "market_avg_ton":14.0,
       "market_avg_usd_cents":1063,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":120,
      "chance":0.12
     },
     {
      "gift":{
       "id":"crystalball",
       "name":"Crystal Ball",
       "collection":"Crystal Balls",
       "rarity":"rare",
       "rarity_label":"Rare",
       "rarity_ru":"Редкий",
       "rarity_tone":"#3b82f6",
       "emoji":"🔮",
       "animation":"/assets/gifts/crystalball.json",
       "value_cents":1519,
       "market_avg_ton":20.0,
       "market_avg_usd_cents":1519,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":190,
      "chance":0.19
     },
     {
      "gift":{
       "id":"diamondring",
       "name":"Diamond Ring",
       "collection":"Diamond Rings",
       "rarity":"rare",
       "rarity_label":"Rare",
       "rarity_ru":"Редкий",
       "rarity_tone":"#3b82f6",
       "emoji":"💍",
       "animation":"/assets/gifts/diamondring.json",
       "value_cents":1975,
       "market_avg_ton":26.0,
       "market_avg_usd_cents":1975,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":165,
      "chance":0.165
     },
     {
      "gift":{
       "id":"genielamp",
       "name":"Genie Lamp",
       "collection":"Genie Lamps",
       "rarity":"epic",
       "rarity_label":"Epic",
       "rarity_ru":"Эпический",
       "rarity_tone":"#a855f7",
       "emoji":"🧞",
       "animation":"/assets/gifts/genielamp.json",
       "value_cents":3756,
       "market_avg_ton":49.45,
       "market_avg_usd_cents":3756,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":145,
      "chance":0.145
     },
     {
      "gift":{
       "id":"nekohelmet",
       "name":"Neko Helmet",
       "collection":"Neko Helmets",
       "rarity":"epic",
       "rarity_label":"Epic",
       "rarity_ru":"Эпический",
       "rarity_tone":"#a855f7",
       "emoji":"🐱",
       "animation":"/assets/gifts/nekohelmet.json",
       "value_cents":3949,
       "market_avg_ton":52.0,
       "market_avg_usd_cents":3949,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":105,
      "chance":0.105
     },
     {
      "gift":{
       "id":"durovscap",
       "name":"Durov's Cap",
       "collection":"Durov's Caps",
       "rarity":"legendary",
       "rarity_label":"Legendary",
       "rarity_ru":"Легендарный",
       "rarity_tone":"#f59e0b",
       "emoji":"🧢",
       "animation":"/assets/gifts/durovscap.json",
       "value_cents":31253,
       "market_avg_ton":411.5,
       "market_avg_usd_cents":31253,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":96,
      "chance":0.096
     }
    ],
    "rtp":96.99
   },
   {
    "id":"royal",
    "name":"Королевский кейс",
    "tagline":"Plush Pepe и Durov's Cap — главные подарки",
    "price_cents":12500,
    "theme":"royal",
    "art":[
     "🧸",
     "🧢",
     "💍"
    ],
    "drops":[
     {
      "gift":{
       "id":"santahat",
       "name":"Santa Hat",
       "collection":"Santa Hats",
       "rarity":"uncommon",
       "rarity_label":"Uncommon",
       "rarity_ru":"Необычный",
       "rarity_tone":"#35c26b",
       "emoji":"🎅",
       "animation":"/assets/gifts/santahat.json",
       "value_cents":911,
       "market_avg_ton":12.0,
       "market_avg_usd_cents":911,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":280,
      "chance":0.28
     },
     {
      "gift":{
       "id":"bunnymuffin",
       "name":"Bunny Muffin",
       "collection":"Bunny Muffins",
       "rarity":"uncommon",
       "rarity_label":"Uncommon",
       "rarity_ru":"Необычный",
       "rarity_tone":"#35c26b",
       "emoji":"🧁",
       "animation":"/assets/gifts/bunnymuffin.json",
       "value_cents":1063,
       "market_avg_ton":14.0,
       "market_avg_usd_cents":1063,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":292,
      "chance":0.292
     },
     {
      "gift":{
       "id":"crystalball",
       "name":"Crystal Ball",
       "collection":"Crystal Balls",
       "rarity":"rare",
       "rarity_label":"Rare",
       "rarity_ru":"Редкий",
       "rarity_tone":"#3b82f6",
       "emoji":"🔮",
       "animation":"/assets/gifts/crystalball.json",
       "value_cents":1519,
       "market_avg_ton":20.0,
       "market_avg_usd_cents":1519,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":170,
      "chance":0.17
     },
     {
      "gift":{
       "id":"diamondring",
       "name":"Diamond Ring",
       "collection":"Diamond Rings",
       "rarity":"rare",
       "rarity_label":"Rare",
       "rarity_ru":"Редкий",
       "rarity_tone":"#3b82f6",
       "emoji":"💍",
       "animation":"/assets/gifts/diamondring.json",
       "value_cents":1975,
       "market_avg_ton":26.0,
       "market_avg_usd_cents":1975,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":40,
      "chance":0.04
     },
     {
      "gift":{
       "id":"genielamp",
       "name":"Genie Lamp",
       "collection":"Genie Lamps",
       "rarity":"epic",
       "rarity_label":"Epic",
       "rarity_ru":"Эпический",
       "rarity_tone":"#a855f7",
       "emoji":"🧞",
       "animation":"/assets/gifts/genielamp.json",
       "value_cents":3756,
       "market_avg_ton":49.45,
       "market_avg_usd_cents":3756,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":30,
      "chance":0.03
     },
     {
      "gift":{
       "id":"nekohelmet",
       "name":"Neko Helmet",
       "collection":"Neko Helmets",
       "rarity":"epic",
       "rarity_label":"Epic",
       "rarity_ru":"Эпический",
       "rarity_tone":"#a855f7",
       "emoji":"🐱",
       "animation":"/assets/gifts/nekohelmet.json",
       "value_cents":3949,
       "market_avg_ton":52.0,
       "market_avg_usd_cents":3949,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":20,
      "chance":0.02
     },
     {
      "gift":{
       "id":"durovscap",
       "name":"Durov's Cap",
       "collection":"Durov's Caps",
       "rarity":"legendary",
       "rarity_label":"Legendary",
       "rarity_ru":"Легендарный",
       "rarity_tone":"#f59e0b",
       "emoji":"🧢",
       "animation":"/assets/gifts/durovscap.json",
       "value_cents":31253,
       "market_avg_ton":411.5,
       "market_avg_usd_cents":31253,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":84,
      "chance":0.084
     },
     {
      "gift":{
       "id":"plushpepe",
       "name":"Plush Pepe",
       "collection":"Plush Pepes",
       "rarity":"mythic",
       "rarity_label":"Mythic",
       "rarity_ru":"Мифический",
       "rarity_tone":"#ef4444",
       "emoji":"🧸",
       "animation":"/assets/gifts/plushpepe.json",
       "value_cents":99646,
       "market_avg_ton":1312.0,
       "market_avg_usd_cents":99646,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":84,
      "chance":0.084
     }
    ],
    "rtp":96.72
   },
   {
    "id":"cosmic",
    "name":"Легендарный кейс",
    "tagline":"Каждый пятый дроп — Plush Pepe",
    "price_cents":25000,
    "theme":"cosmic",
    "art":[
     "🧸",
     "🧞",
     "🧢"
    ],
    "drops":[
     {
      "gift":{
       "id":"crystalball",
       "name":"Crystal Ball",
       "collection":"Crystal Balls",
       "rarity":"rare",
       "rarity_label":"Rare",
       "rarity_ru":"Редкий",
       "rarity_tone":"#3b82f6",
       "emoji":"🔮",
       "animation":"/assets/gifts/crystalball.json",
       "value_cents":1519,
       "market_avg_ton":20.0,
       "market_avg_usd_cents":1519,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":10,
      "chance":0.01
     },
     {
      "gift":{
       "id":"diamondring",
       "name":"Diamond Ring",
       "collection":"Diamond Rings",
       "rarity":"rare",
       "rarity_label":"Rare",
       "rarity_ru":"Редкий",
       "rarity_tone":"#3b82f6",
       "emoji":"💍",
       "animation":"/assets/gifts/diamondring.json",
       "value_cents":1975,
       "market_avg_ton":26.0,
       "market_avg_usd_cents":1975,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":10,
      "chance":0.01
     },
     {
      "gift":{
       "id":"genielamp",
       "name":"Genie Lamp",
       "collection":"Genie Lamps",
       "rarity":"epic",
       "rarity_label":"Epic",
       "rarity_ru":"Эпический",
       "rarity_tone":"#a855f7",
       "emoji":"🧞",
       "animation":"/assets/gifts/genielamp.json",
       "value_cents":3756,
       "market_avg_ton":49.45,
       "market_avg_usd_cents":3756,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":301,
      "chance":0.301
     },
     {
      "gift":{
       "id":"nekohelmet",
       "name":"Neko Helmet",
       "collection":"Neko Helmets",
       "rarity":"epic",
       "rarity_label":"Epic",
       "rarity_ru":"Эпический",
       "rarity_tone":"#a855f7",
       "emoji":"🐱",
       "animation":"/assets/gifts/nekohelmet.json",
       "value_cents":3949,
       "market_avg_ton":52.0,
       "market_avg_usd_cents":3949,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":436,
      "chance":0.436
     },
     {
      "gift":{
       "id":"durovscap",
       "name":"Durov's Cap",
       "collection":"Durov's Caps",
       "rarity":"legendary",
       "rarity_label":"Legendary",
       "rarity_ru":"Легендарный",
       "rarity_tone":"#f59e0b",
       "emoji":"🧢",
       "animation":"/assets/gifts/durovscap.json",
       "value_cents":31253,
       "market_avg_ton":411.5,
       "market_avg_usd_cents":31253,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":42,
      "chance":0.042
     },
     {
      "gift":{
       "id":"plushpepe",
       "name":"Plush Pepe",
       "collection":"Plush Pepes",
       "rarity":"mythic",
       "rarity_label":"Mythic",
       "rarity_ru":"Мифический",
       "rarity_tone":"#ef4444",
       "emoji":"🧸",
       "animation":"/assets/gifts/plushpepe.json",
       "value_cents":99646,
       "market_avg_ton":1312.0,
       "market_avg_usd_cents":99646,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":201,
      "chance":0.201
     }
    ],
    "rtp":96.91
   },
   {
    "id":"sweet",
    "name":"Сладкий кейс",
    "tagline":"Hypno Lollipop, Jelly Bunny и Love Potion",
    "price_cents":3359,
    "theme":"sweet",
    "art":[
     "🍭",
     "🐰",
     "🧪"
    ],
    "drops":[
     {
      "gift":{
       "id":"easteregg",
       "name":"Easter Egg",
       "collection":"Easter Eggs",
       "rarity":"common",
       "rarity_label":"Common",
       "rarity_ru":"Обычный",
       "rarity_tone":"#9aa0ad",
       "emoji":"🥚",
       "animation":"/assets/gifts/easteregg.json",
       "value_cents":532,
       "market_avg_ton":7.0,
       "market_avg_usd_cents":532,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":30,
      "chance":0.03
     },
     {
      "gift":{
       "id":"bdaycandle",
       "name":"Bday Candle",
       "collection":"Birthday Candles",
       "rarity":"common",
       "rarity_label":"Common",
       "rarity_ru":"Обычный",
       "rarity_tone":"#9aa0ad",
       "emoji":"🎂",
       "animation":"/assets/gifts/bdaycandle.json",
       "value_cents":583,
       "market_avg_ton":7.67,
       "market_avg_usd_cents":583,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":30,
      "chance":0.03
     },
     {
      "gift":{
       "id":"holidaydrink",
       "name":"Holiday Drink",
       "collection":"Holiday Drinks",
       "rarity":"common",
       "rarity_label":"Common",
       "rarity_ru":"Обычный",
       "rarity_tone":"#9aa0ad",
       "emoji":"🥤",
       "animation":"/assets/gifts/holidaydrink.json",
       "value_cents":608,
       "market_avg_ton":8.0,
       "market_avg_usd_cents":608,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":30,
      "chance":0.03
     },
     {
      "gift":{
       "id":"trappedheart",
       "name":"Trapped Heart",
       "collection":"Trapped Hearts",
       "rarity":"uncommon",
       "rarity_label":"Uncommon",
       "rarity_ru":"Необычный",
       "rarity_tone":"#35c26b",
       "emoji":"💔",
       "animation":"/assets/gifts/trappedheart.json",
       "value_cents":722,
       "market_avg_ton":9.5,
       "market_avg_usd_cents":722,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":60,
      "chance":0.06
     },
     {
      "gift":{
       "id":"bunnymuffin",
       "name":"Bunny Muffin",
       "collection":"Bunny Muffins",
       "rarity":"uncommon",
       "rarity_label":"Uncommon",
       "rarity_ru":"Необычный",
       "rarity_tone":"#35c26b",
       "emoji":"🧁",
       "animation":"/assets/gifts/bunnymuffin.json",
       "value_cents":1063,
       "market_avg_ton":14.0,
       "market_avg_usd_cents":1063,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":100,
      "chance":0.1
     },
     {
      "gift":{
       "id":"crystalball",
       "name":"Crystal Ball",
       "collection":"Crystal Balls",
       "rarity":"rare",
       "rarity_label":"Rare",
       "rarity_ru":"Редкий",
       "rarity_tone":"#3b82f6",
       "emoji":"🔮",
       "animation":"/assets/gifts/crystalball.json",
       "value_cents":1519,
       "market_avg_ton":20.0,
       "market_avg_usd_cents":1519,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":40,
      "chance":0.04
     },
     {
      "gift":{
       "id":"hypnolollipop",
       "name":"Hypno Lollipop",
       "collection":"Hypno Lollipops",
       "rarity":"rare",
       "rarity_label":"Rare",
       "rarity_ru":"Редкий",
       "rarity_tone":"#3b82f6",
       "emoji":"🍭",
       "animation":"/assets/gifts/hypnolollipop.json",
       "value_cents":2506,
       "market_avg_ton":33.0,
       "market_avg_usd_cents":2506,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":150,
      "chance":0.15
     },
     {
      "gift":{
       "id":"jellybunny",
       "name":"Jelly Bunny",
       "collection":"Jelly Bunnies",
       "rarity":"epic",
       "rarity_label":"Epic",
       "rarity_ru":"Эпический",
       "rarity_tone":"#a855f7",
       "emoji":"🐰",
       "animation":"/assets/gifts/jellybunny.json",
       "value_cents":4177,
       "market_avg_ton":55.0,
       "market_avg_usd_cents":4177,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":150,
      "chance":0.15
     },
     {
      "gift":{
       "id":"madpumpkin",
       "name":"Mad Pumpkin",
       "collection":"Mad Pumpkins",
       "rarity":"epic",
       "rarity_label":"Epic",
       "rarity_ru":"Эпический",
       "rarity_tone":"#a855f7",
       "emoji":"🎃",
       "animation":"/assets/gifts/madpumpkin.json",
       "value_cents":4177,
       "market_avg_ton":55.0,
       "market_avg_usd_cents":4177,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":150,
      "chance":0.15
     },
     {
      "gift":{
       "id":"lovepotion",
       "name":"Love Potion",
       "collection":"Love Potions",
       "rarity":"epic",
       "rarity_label":"Epic",
       "rarity_ru":"Эпический",
       "rarity_tone":"#a855f7",
       "emoji":"🧪",
       "animation":"/assets/gifts/lovepotion.json",
       "value_cents":5165,
       "market_avg_ton":68.0,
       "market_avg_usd_cents":5165,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":130,
      "chance":0.13
     },
     {
      "gift":{
       "id":"restlessjar",
       "name":"Restless Jar",
       "collection":"Restless Jars",
       "rarity":"epic",
       "rarity_label":"Epic",
       "rarity_ru":"Эпический",
       "rarity_tone":"#a855f7",
       "emoji":"🫙",
       "animation":"/assets/gifts/restlessjar.json",
       "value_cents":5354,
       "market_avg_ton":70.5,
       "market_avg_usd_cents":5354,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":130,
      "chance":0.13
     }
    ],
    "rtp":97.01
   },
   {
    "id":"craft",
    "name":"Кейс мастеров",
    "tagline":"Artisan Brick, Bonded Ring и Signet Ring",
    "price_cents":10362,
    "theme":"craft",
    "art":[
     "🧱",
     "💍",
     "🫙"
    ],
    "drops":[
     {
      "gift":{
       "id":"lightsword",
       "name":"Light Sword",
       "collection":"Light Swords",
       "rarity":"uncommon",
       "rarity_label":"Uncommon",
       "rarity_ru":"Необычный",
       "rarity_tone":"#35c26b",
       "emoji":"🗡️",
       "animation":"/assets/gifts/lightsword.json",
       "value_cents":835,
       "market_avg_ton":11.0,
       "market_avg_usd_cents":835,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":80,
      "chance":0.08
     },
     {
      "gift":{
       "id":"santahat",
       "name":"Santa Hat",
       "collection":"Santa Hats",
       "rarity":"uncommon",
       "rarity_label":"Uncommon",
       "rarity_ru":"Необычный",
       "rarity_tone":"#35c26b",
       "emoji":"🎅",
       "animation":"/assets/gifts/santahat.json",
       "value_cents":911,
       "market_avg_ton":12.0,
       "market_avg_usd_cents":911,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":70,
      "chance":0.07
     },
     {
      "gift":{
       "id":"diamondring",
       "name":"Diamond Ring",
       "collection":"Diamond Rings",
       "rarity":"rare",
       "rarity_label":"Rare",
       "rarity_ru":"Редкий",
       "rarity_tone":"#3b82f6",
       "emoji":"💍",
       "animation":"/assets/gifts/diamondring.json",
       "value_cents":1975,
       "market_avg_ton":26.0,
       "market_avg_usd_cents":1975,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":120,
      "chance":0.12
     },
     {
      "gift":{
       "id":"hypnolollipop",
       "name":"Hypno Lollipop",
       "collection":"Hypno Lollipops",
       "rarity":"rare",
       "rarity_label":"Rare",
       "rarity_ru":"Редкий",
       "rarity_tone":"#3b82f6",
       "emoji":"🍭",
       "animation":"/assets/gifts/hypnolollipop.json",
       "value_cents":2506,
       "market_avg_ton":33.0,
       "market_avg_usd_cents":2506,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":120,
      "chance":0.12
     },
     {
      "gift":{
       "id":"restlessjar",
       "name":"Restless Jar",
       "collection":"Restless Jars",
       "rarity":"epic",
       "rarity_label":"Epic",
       "rarity_ru":"Эпический",
       "rarity_tone":"#a855f7",
       "emoji":"🫙",
       "animation":"/assets/gifts/restlessjar.json",
       "value_cents":5354,
       "market_avg_ton":70.5,
       "market_avg_usd_cents":5354,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":130,
      "chance":0.13
     },
     {
      "gift":{
       "id":"artisanbrick",
       "name":"Artisan Brick",
       "collection":"Artisan Bricks",
       "rarity":"legendary",
       "rarity_label":"Legendary",
       "rarity_ru":"Легендарный",
       "rarity_tone":"#f59e0b",
       "emoji":"🧱",
       "animation":"/assets/gifts/artisanbrick.json",
       "value_cents":11392,
       "market_avg_ton":150.0,
       "market_avg_usd_cents":11392,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":150,
      "chance":0.15
     },
     {
      "gift":{
       "id":"bondedring",
       "name":"Bonded Ring",
       "collection":"Bonded Rings",
       "rarity":"legendary",
       "rarity_label":"Legendary",
       "rarity_ru":"Легендарный",
       "rarity_tone":"#f59e0b",
       "emoji":"💍",
       "animation":"/assets/gifts/bondedring.json",
       "value_cents":15114,
       "market_avg_ton":199.0,
       "market_avg_usd_cents":15114,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":130,
      "chance":0.13
     },
     {
      "gift":{
       "id":"nailbracelet",
       "name":"Nail Bracelet",
       "collection":"Nail Bracelets",
       "rarity":"legendary",
       "rarity_label":"Legendary",
       "rarity_ru":"Легендарный",
       "rarity_tone":"#f59e0b",
       "emoji":"💅",
       "animation":"/assets/gifts/nailbracelet.json",
       "value_cents":23544,
       "market_avg_ton":310.0,
       "market_avg_usd_cents":23544,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":100,
      "chance":0.1
     },
     {
      "gift":{
       "id":"signetring",
       "name":"Signet Ring",
       "collection":"Signet Rings",
       "rarity":"legendary",
       "rarity_label":"Legendary",
       "rarity_ru":"Легендарный",
       "rarity_tone":"#f59e0b",
       "emoji":"💍",
       "animation":"/assets/gifts/signetring.json",
       "value_cents":26582,
       "market_avg_ton":350.0,
       "market_avg_usd_cents":26582,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":100,
      "chance":0.1
     }
    ],
    "rtp":96.99
   },
   {
    "id":"premium",
    "name":"Премиум кейс",
    "tagline":"Precious Peach, Nail Bracelet и Plush Pepe",
    "price_cents":24003,
    "theme":"premium",
    "art":[
     "🍑",
     "💅",
     "🧸"
    ],
    "drops":[
     {
      "gift":{
       "id":"crystalball",
       "name":"Crystal Ball",
       "collection":"Crystal Balls",
       "rarity":"rare",
       "rarity_label":"Rare",
       "rarity_ru":"Редкий",
       "rarity_tone":"#3b82f6",
       "emoji":"🔮",
       "animation":"/assets/gifts/crystalball.json",
       "value_cents":1519,
       "market_avg_ton":20.0,
       "market_avg_usd_cents":1519,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":20,
      "chance":0.02
     },
     {
      "gift":{
       "id":"genielamp",
       "name":"Genie Lamp",
       "collection":"Genie Lamps",
       "rarity":"epic",
       "rarity_label":"Epic",
       "rarity_ru":"Эпический",
       "rarity_tone":"#a855f7",
       "emoji":"🧞",
       "animation":"/assets/gifts/genielamp.json",
       "value_cents":3756,
       "market_avg_ton":49.45,
       "market_avg_usd_cents":3756,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":70,
      "chance":0.07
     },
     {
      "gift":{
       "id":"nekohelmet",
       "name":"Neko Helmet",
       "collection":"Neko Helmets",
       "rarity":"epic",
       "rarity_label":"Epic",
       "rarity_ru":"Эпический",
       "rarity_tone":"#a855f7",
       "emoji":"🐱",
       "animation":"/assets/gifts/nekohelmet.json",
       "value_cents":3949,
       "market_avg_ton":52.0,
       "market_avg_usd_cents":3949,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":90,
      "chance":0.09
     },
     {
      "gift":{
       "id":"artisanbrick",
       "name":"Artisan Brick",
       "collection":"Artisan Bricks",
       "rarity":"legendary",
       "rarity_label":"Legendary",
       "rarity_ru":"Легендарный",
       "rarity_tone":"#f59e0b",
       "emoji":"🧱",
       "animation":"/assets/gifts/artisanbrick.json",
       "value_cents":11392,
       "market_avg_ton":150.0,
       "market_avg_usd_cents":11392,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":130,
      "chance":0.13
     },
     {
      "gift":{
       "id":"bondedring",
       "name":"Bonded Ring",
       "collection":"Bonded Rings",
       "rarity":"legendary",
       "rarity_label":"Legendary",
       "rarity_ru":"Легендарный",
       "rarity_tone":"#f59e0b",
       "emoji":"💍",
       "animation":"/assets/gifts/bondedring.json",
       "value_cents":15114,
       "market_avg_ton":199.0,
       "market_avg_usd_cents":15114,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":150,
      "chance":0.15
     },
     {
      "gift":{
       "id":"nailbracelet",
       "name":"Nail Bracelet",
       "collection":"Nail Bracelets",
       "rarity":"legendary",
       "rarity_label":"Legendary",
       "rarity_ru":"Легендарный",
       "rarity_tone":"#f59e0b",
       "emoji":"💅",
       "animation":"/assets/gifts/nailbracelet.json",
       "value_cents":23544,
       "market_avg_ton":310.0,
       "market_avg_usd_cents":23544,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":150,
      "chance":0.15
     },
     {
      "gift":{
       "id":"signetring",
       "name":"Signet Ring",
       "collection":"Signet Rings",
       "rarity":"legendary",
       "rarity_label":"Legendary",
       "rarity_ru":"Легендарный",
       "rarity_tone":"#f59e0b",
       "emoji":"💍",
       "animation":"/assets/gifts/signetring.json",
       "value_cents":26582,
       "market_avg_ton":350.0,
       "market_avg_usd_cents":26582,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":140,
      "chance":0.14
     },
     {
      "gift":{
       "id":"durovscap",
       "name":"Durov's Cap",
       "collection":"Durov's Caps",
       "rarity":"legendary",
       "rarity_label":"Legendary",
       "rarity_ru":"Легендарный",
       "rarity_tone":"#f59e0b",
       "emoji":"🧢",
       "animation":"/assets/gifts/durovscap.json",
       "value_cents":31253,
       "market_avg_ton":411.5,
       "market_avg_usd_cents":31253,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":70,
      "chance":0.07
     },
     {
      "gift":{
       "id":"preciouspeach",
       "name":"Precious Peach",
       "collection":"Precious Peaches",
       "rarity":"legendary",
       "rarity_label":"Legendary",
       "rarity_ru":"Легендарный",
       "rarity_tone":"#f59e0b",
       "emoji":"🍑",
       "animation":"/assets/gifts/preciouspeach.json",
       "value_cents":34328,
       "market_avg_ton":451.98,
       "market_avg_usd_cents":34328,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":130,
      "chance":0.13
     },
     {
      "gift":{
       "id":"plushpepe",
       "name":"Plush Pepe",
       "collection":"Plush Pepes",
       "rarity":"mythic",
       "rarity_label":"Mythic",
       "rarity_ru":"Мифический",
       "rarity_tone":"#ef4444",
       "emoji":"🧸",
       "animation":"/assets/gifts/plushpepe.json",
       "value_cents":99646,
       "market_avg_ton":1312.0,
       "market_avg_usd_cents":99646,
       "market_source":"Fragment · медиана 60 продаж",
       "market_date":"2026-12-14",
       "market_ton_usd":0.7595
      },
      "weight":50,
      "chance":0.05
     }
    ],
    "rtp":97.0
   }
  ],
  "gifts":[
   {
    "id":"easteregg",
    "name":"Easter Egg",
    "collection":"Easter Eggs",
    "rarity":"common",
    "rarity_label":"Common",
    "rarity_ru":"Обычный",
    "rarity_tone":"#9aa0ad",
    "emoji":"🥚",
    "animation":"/assets/gifts/easteregg.json",
    "value_cents":532,
    "market_avg_ton":7.0,
    "market_avg_usd_cents":532,
    "market_source":"Fragment · медиана 60 продаж",
    "market_date":"2026-12-14",
    "market_ton_usd":0.7595
   },
   {
    "id":"bdaycandle",
    "name":"Bday Candle",
    "collection":"Birthday Candles",
    "rarity":"common",
    "rarity_label":"Common",
    "rarity_ru":"Обычный",
    "rarity_tone":"#9aa0ad",
    "emoji":"🎂",
    "animation":"/assets/gifts/bdaycandle.json",
    "value_cents":583,
    "market_avg_ton":7.67,
    "market_avg_usd_cents":583,
    "market_source":"Fragment · медиана 60 продаж",
    "market_date":"2026-12-14",
    "market_ton_usd":0.7595
   },
   {
    "id":"eternalcandle",
    "name":"Eternal Candle",
    "collection":"Eternal Candles",
    "rarity":"common",
    "rarity_label":"Common",
    "rarity_ru":"Обычный",
    "rarity_tone":"#9aa0ad",
    "emoji":"🕯️",
    "animation":"/assets/gifts/eternalcandle.json",
    "value_cents":608,
    "market_avg_ton":8.0,
    "market_avg_usd_cents":608,
    "market_source":"Fragment · медиана 60 продаж",
    "market_date":"2026-12-14",
    "market_ton_usd":0.7595
   },
   {
    "id":"freshsocks",
    "name":"Fresh Socks",
    "collection":"Fresh Socks",
    "rarity":"common",
    "rarity_label":"Common",
    "rarity_ru":"Обычный",
    "rarity_tone":"#9aa0ad",
    "emoji":"🧦",
    "animation":"/assets/gifts/freshsocks.json",
    "value_cents":610,
    "market_avg_ton":8.04,
    "market_avg_usd_cents":610,
    "market_source":"Fragment · медиана 60 продаж",
    "market_date":"2026-12-14",
    "market_ton_usd":0.7595
   },
   {
    "id":"holidaydrink",
    "name":"Holiday Drink",
    "collection":"Holiday Drinks",
    "rarity":"common",
    "rarity_label":"Common",
    "rarity_ru":"Обычный",
    "rarity_tone":"#9aa0ad",
    "emoji":"🥤",
    "animation":"/assets/gifts/holidaydrink.json",
    "value_cents":608,
    "market_avg_ton":8.0,
    "market_avg_usd_cents":608,
    "market_source":"Fragment · медиана 60 продаж",
    "market_date":"2026-12-14",
    "market_ton_usd":0.7595
   },
   {
    "id":"trappedheart",
    "name":"Trapped Heart",
    "collection":"Trapped Hearts",
    "rarity":"uncommon",
    "rarity_label":"Uncommon",
    "rarity_ru":"Необычный",
    "rarity_tone":"#35c26b",
    "emoji":"💔",
    "animation":"/assets/gifts/trappedheart.json",
    "value_cents":722,
    "market_avg_ton":9.5,
    "market_avg_usd_cents":722,
    "market_source":"Fragment · медиана 60 продаж",
    "market_date":"2026-12-14",
    "market_ton_usd":0.7595
   },
   {
    "id":"lightsword",
    "name":"Light Sword",
    "collection":"Light Swords",
    "rarity":"uncommon",
    "rarity_label":"Uncommon",
    "rarity_ru":"Необычный",
    "rarity_tone":"#35c26b",
    "emoji":"🗡️",
    "animation":"/assets/gifts/lightsword.json",
    "value_cents":835,
    "market_avg_ton":11.0,
    "market_avg_usd_cents":835,
    "market_source":"Fragment · медиана 60 продаж",
    "market_date":"2026-12-14",
    "market_ton_usd":0.7595
   },
   {
    "id":"santahat",
    "name":"Santa Hat",
    "collection":"Santa Hats",
    "rarity":"uncommon",
    "rarity_label":"Uncommon",
    "rarity_ru":"Необычный",
    "rarity_tone":"#35c26b",
    "emoji":"🎅",
    "animation":"/assets/gifts/santahat.json",
    "value_cents":911,
    "market_avg_ton":12.0,
    "market_avg_usd_cents":911,
    "market_source":"Fragment · медиана 60 продаж",
    "market_date":"2026-12-14",
    "market_ton_usd":0.7595
   },
   {
    "id":"bunnymuffin",
    "name":"Bunny Muffin",
    "collection":"Bunny Muffins",
    "rarity":"uncommon",
    "rarity_label":"Uncommon",
    "rarity_ru":"Необычный",
    "rarity_tone":"#35c26b",
    "emoji":"🧁",
    "animation":"/assets/gifts/bunnymuffin.json",
    "value_cents":1063,
    "market_avg_ton":14.0,
    "market_avg_usd_cents":1063,
    "market_source":"Fragment · медиана 60 продаж",
    "market_date":"2026-12-14",
    "market_ton_usd":0.7595
   },
   {
    "id":"crystalball",
    "name":"Crystal Ball",
    "collection":"Crystal Balls",
    "rarity":"rare",
    "rarity_label":"Rare",
    "rarity_ru":"Редкий",
    "rarity_tone":"#3b82f6",
    "emoji":"🔮",
    "animation":"/assets/gifts/crystalball.json",
    "value_cents":1519,
    "market_avg_ton":20.0,
    "market_avg_usd_cents":1519,
    "market_source":"Fragment · медиана 60 продаж",
    "market_date":"2026-12-14",
    "market_ton_usd":0.7595
   },
   {
    "id":"diamondring",
    "name":"Diamond Ring",
    "collection":"Diamond Rings",
    "rarity":"rare",
    "rarity_label":"Rare",
    "rarity_ru":"Редкий",
    "rarity_tone":"#3b82f6",
    "emoji":"💍",
    "animation":"/assets/gifts/diamondring.json",
    "value_cents":1975,
    "market_avg_ton":26.0,
    "market_avg_usd_cents":1975,
    "market_source":"Fragment · медиана 60 продаж",
    "market_date":"2026-12-14",
    "market_ton_usd":0.7595
   },
   {
    "id":"genielamp",
    "name":"Genie Lamp",
    "collection":"Genie Lamps",
    "rarity":"epic",
    "rarity_label":"Epic",
    "rarity_ru":"Эпический",
    "rarity_tone":"#a855f7",
    "emoji":"🧞",
    "animation":"/assets/gifts/genielamp.json",
    "value_cents":3756,
    "market_avg_ton":49.45,
    "market_avg_usd_cents":3756,
    "market_source":"Fragment · медиана 60 продаж",
    "market_date":"2026-12-14",
    "market_ton_usd":0.7595
   },
   {
    "id":"nekohelmet",
    "name":"Neko Helmet",
    "collection":"Neko Helmets",
    "rarity":"epic",
    "rarity_label":"Epic",
    "rarity_ru":"Эпический",
    "rarity_tone":"#a855f7",
    "emoji":"🐱",
    "animation":"/assets/gifts/nekohelmet.json",
    "value_cents":3949,
    "market_avg_ton":52.0,
    "market_avg_usd_cents":3949,
    "market_source":"Fragment · медиана 60 продаж",
    "market_date":"2026-12-14",
    "market_ton_usd":0.7595
   },
   {
    "id":"durovscap",
    "name":"Durov's Cap",
    "collection":"Durov's Caps",
    "rarity":"legendary",
    "rarity_label":"Legendary",
    "rarity_ru":"Легендарный",
    "rarity_tone":"#f59e0b",
    "emoji":"🧢",
    "animation":"/assets/gifts/durovscap.json",
    "value_cents":31253,
    "market_avg_ton":411.5,
    "market_avg_usd_cents":31253,
    "market_source":"Fragment · медиана 60 продаж",
    "market_date":"2026-12-14",
    "market_ton_usd":0.7595
   },
   {
    "id":"plushpepe",
    "name":"Plush Pepe",
    "collection":"Plush Pepes",
    "rarity":"mythic",
    "rarity_label":"Mythic",
    "rarity_ru":"Мифический",
    "rarity_tone":"#ef4444",
    "emoji":"🧸",
    "animation":"/assets/gifts/plushpepe.json",
    "value_cents":99646,
    "market_avg_ton":1312.0,
    "market_avg_usd_cents":99646,
    "market_source":"Fragment · медиана 60 продаж",
    "market_date":"2026-12-14",
    "market_ton_usd":0.7595
   },
   {
    "id":"hypnolollipop",
    "name":"Hypno Lollipop",
    "collection":"Hypno Lollipops",
    "rarity":"rare",
    "rarity_label":"Rare",
    "rarity_ru":"Редкий",
    "rarity_tone":"#3b82f6",
    "emoji":"🍭",
    "animation":"/assets/gifts/hypnolollipop.json",
    "value_cents":2506,
    "market_avg_ton":33.0,
    "market_avg_usd_cents":2506,
    "market_source":"Fragment · медиана 60 продаж",
    "market_date":"2026-12-14",
    "market_ton_usd":0.7595
   },
   {
    "id":"jellybunny",
    "name":"Jelly Bunny",
    "collection":"Jelly Bunnies",
    "rarity":"epic",
    "rarity_label":"Epic",
    "rarity_ru":"Эпический",
    "rarity_tone":"#a855f7",
    "emoji":"🐰",
    "animation":"/assets/gifts/jellybunny.json",
    "value_cents":4177,
    "market_avg_ton":55.0,
    "market_avg_usd_cents":4177,
    "market_source":"Fragment · медиана 60 продаж",
    "market_date":"2026-12-14",
    "market_ton_usd":0.7595
   },
   {
    "id":"madpumpkin",
    "name":"Mad Pumpkin",
    "collection":"Mad Pumpkins",
    "rarity":"epic",
    "rarity_label":"Epic",
    "rarity_ru":"Эпический",
    "rarity_tone":"#a855f7",
    "emoji":"🎃",
    "animation":"/assets/gifts/madpumpkin.json",
    "value_cents":4177,
    "market_avg_ton":55.0,
    "market_avg_usd_cents":4177,
    "market_source":"Fragment · медиана 60 продаж",
    "market_date":"2026-12-14",
    "market_ton_usd":0.7595
   },
   {
    "id":"lovepotion",
    "name":"Love Potion",
    "collection":"Love Potions",
    "rarity":"epic",
    "rarity_label":"Epic",
    "rarity_ru":"Эпический",
    "rarity_tone":"#a855f7",
    "emoji":"🧪",
    "animation":"/assets/gifts/lovepotion.json",
    "value_cents":5165,
    "market_avg_ton":68.0,
    "market_avg_usd_cents":5165,
    "market_source":"Fragment · медиана 60 продаж",
    "market_date":"2026-12-14",
    "market_ton_usd":0.7595
   },
   {
    "id":"restlessjar",
    "name":"Restless Jar",
    "collection":"Restless Jars",
    "rarity":"epic",
    "rarity_label":"Epic",
    "rarity_ru":"Эпический",
    "rarity_tone":"#a855f7",
    "emoji":"🫙",
    "animation":"/assets/gifts/restlessjar.json",
    "value_cents":5354,
    "market_avg_ton":70.5,
    "market_avg_usd_cents":5354,
    "market_source":"Fragment · медиана 60 продаж",
    "market_date":"2026-12-14",
    "market_ton_usd":0.7595
   },
   {
    "id":"artisanbrick",
    "name":"Artisan Brick",
    "collection":"Artisan Bricks",
    "rarity":"legendary",
    "rarity_label":"Legendary",
    "rarity_ru":"Легендарный",
    "rarity_tone":"#f59e0b",
    "emoji":"🧱",
    "animation":"/assets/gifts/artisanbrick.json",
    "value_cents":11392,
    "market_avg_ton":150.0,
    "market_avg_usd_cents":11392,
    "market_source":"Fragment · медиана 60 продаж",
    "market_date":"2026-12-14",
    "market_ton_usd":0.7595
   },
   {
    "id":"bondedring",
    "name":"Bonded Ring",
    "collection":"Bonded Rings",
    "rarity":"legendary",
    "rarity_label":"Legendary",
    "rarity_ru":"Легендарный",
    "rarity_tone":"#f59e0b",
    "emoji":"💍",
    "animation":"/assets/gifts/bondedring.json",
    "value_cents":15114,
    "market_avg_ton":199.0,
    "market_avg_usd_cents":15114,
    "market_source":"Fragment · медиана 60 продаж",
    "market_date":"2026-12-14",
    "market_ton_usd":0.7595
   },
   {
    "id":"nailbracelet",
    "name":"Nail Bracelet",
    "collection":"Nail Bracelets",
    "rarity":"legendary",
    "rarity_label":"Legendary",
    "rarity_ru":"Легендарный",
    "rarity_tone":"#f59e0b",
    "emoji":"💅",
    "animation":"/assets/gifts/nailbracelet.json",
    "value_cents":23544,
    "market_avg_ton":310.0,
    "market_avg_usd_cents":23544,
    "market_source":"Fragment · медиана 60 продаж",
    "market_date":"2026-12-14",
    "market_ton_usd":0.7595
   },
   {
    "id":"signetring",
    "name":"Signet Ring",
    "collection":"Signet Rings",
    "rarity":"legendary",
    "rarity_label":"Legendary",
    "rarity_ru":"Легендарный",
    "rarity_tone":"#f59e0b",
    "emoji":"💍",
    "animation":"/assets/gifts/signetring.json",
    "value_cents":26582,
    "market_avg_ton":350.0,
    "market_avg_usd_cents":26582,
    "market_source":"Fragment · медиана 60 продаж",
    "market_date":"2026-12-14",
    "market_ton_usd":0.7595
   },
   {
    "id":"preciouspeach",
    "name":"Precious Peach",
    "collection":"Precious Peaches",
    "rarity":"legendary",
    "rarity_label":"Legendary",
    "rarity_ru":"Легендарный",
    "rarity_tone":"#f59e0b",
    "emoji":"🍑",
    "animation":"/assets/gifts/preciouspeach.json",
    "value_cents":34328,
    "market_avg_ton":451.98,
    "market_avg_usd_cents":34328,
    "market_source":"Fragment · медиана 60 продаж",
    "market_date":"2026-12-14",
    "market_ton_usd":0.7595
   }
  ],
  "upgrade":{
   "rtp":0.97,
   "max_chance":0.95,
   "min_chance":0.001,
   "max_items":30
  }
 },
 "slots":{
  "defs":[
   {
    "id":"sugar",
    "name":"Sugar Megarush",
    "provider":"Dragon Soft",
    "theme":"candy",
    "tagline":"Карамельный scatter-pay 7×7",
    "symbols":[
     "🍬",
     "🍭",
     "🍩",
     "🍫",
     "🍒",
     "🧸",
     "💎",
     "⭐",
     "👑"
    ]
   },
   {
    "id":"gates",
    "name":"Gates of Olympus",
    "provider":"Dragon Soft",
    "theme":"greek",
    "tagline":"Молнии Зевса и scatter-pay 7×7",
    "symbols":[
     "🍇",
     "🏺",
     "🦉",
     "🛡️",
     "💎",
     "👑",
     "⚡",
     "🔱",
     "🌩️"
    ]
   },
   {
    "id":"bonanza",
    "name":"Sweet Bonanza",
    "provider":"Dragon Soft",
    "theme":"fruit",
    "tagline":"Фруктовая бомба 7×7",
    "symbols":[
     "🍏",
     "🍌",
     "🍇",
     "🍓",
     "🍑",
     "🍬",
     "💣",
     "🍭",
     "🌈"
    ]
   },
   {
    "id":"santa",
    "name":"Book of Santa 2",
    "provider":"Dragon Soft",
    "theme":"santa",
    "tagline":"Праздничный scatter-pay",
    "symbols":[
     "🔔",
     "❄️",
     "🧦",
     "🎄",
     "🦌",
     "🎁",
     "📖",
     "⭐",
     "🎅"
    ]
   },
   {
    "id":"anubis",
    "name":"Anubis Wrath",
    "provider":"Dragon Soft",
    "theme":"egypt",
    "tagline":"Проклятие Анубиса 7×7",
    "symbols":[
     "🏺",
     "🐍",
     "🦂",
     "☀️",
     "🦅",
     "👁️",
     "🐺",
     "⚱️",
     "👑"
    ]
   },
   {
    "id":"trillion",
    "name":"Bonanza Trillion",
    "provider":"Dragon Soft",
    "theme":"clover",
    "tagline":"Клевер удачи и большие кластеры",
    "symbols":[
     "🍋",
     "🍒",
     "🔔",
     "🪙",
     "🍀",
     "💎",
     "⭐",
     "🌈",
     "👑"
    ]
   },
   {
    "id":"doghouse",
    "name":"The Dog House",
    "provider":"Dragon Soft",
    "theme":"dogs",
    "tagline":"Псы удачи и scatter-pay 7×7",
    "symbols":[
     "🦴",
     "🐶",
     "🐕",
     "🐩",
     "🦮",
     "🐕‍🦺",
     "🏠",
     "⭐",
     "👑"
    ]
   },
   {
    "id":"bigbass",
    "name":"Big Bass Bonanza",
    "provider":"Dragon Soft",
    "theme":"fishing",
    "tagline":"Рыбалка на big wins 7×7",
    "symbols":[
     "🐟",
     "🎣",
     "🪣",
     "🐠",
     "🦑",
     "💧",
     "💰",
     "🎣",
     "👑"
    ]
   },
   {
    "id":"olympus1000",
    "name":"Gates of Olympus 1000",
    "provider":"Dragon Soft",
    "theme":"storm",
    "tagline":"Молнии Зевса в thousand-версии",
    "symbols":[
     "💎",
     "🏺",
     "🦉",
     "🛡️",
     "🔱",
     "⚡",
     "🌩️",
     "🌟",
     "👑"
    ]
   },
   {
    "id":"westgold",
    "name":"Wild West Gold",
    "provider":"Dragon Soft",
    "theme":"west",
    "tagline":"Золото Дикого Запада 7×7",
    "symbols":[
     "🤠",
     "🐎",
     "🌵",
     "🪙",
     "🔫",
     "🧨",
     "⭐",
     "💰",
     "👑"
    ]
   }
  ],
  "rows":7,
  "cols":7,
  "tiers":[
   10,
   12,
   14,
   17,
   21,
   25
  ],
  "weights":[
   16,
   15,
   14,
   13,
   12,
   10,
   8,
   7,
   5
  ],
  "pays":[
   [
    0.41,
    1.01,
    2.44,
    6.09,
    16.24,
    32.48
   ],
   [
    0.61,
    1.42,
    3.25,
    8.12,
    20.3,
    40.6
   ],
   [
    0.81,
    2.03,
    4.87,
    12.18,
    28.42,
    56.83
   ],
   [
    1.22,
    2.84,
    6.5,
    16.24,
    40.6,
    81.19
   ],
   [
    1.62,
    4.06,
    8.93,
    22.33,
    56.83,
    113.67
   ],
   [
    2.84,
    6.5,
    14.21,
    34.51,
    89.31,
    178.62
   ],
   [
    4.87,
    11.37,
    24.36,
    60.89,
    154.27,
    308.53
   ],
   [
    8.12,
    18.27,
    40.6,
    97.43,
    243.58,
    487.15
   ],
   [
    16.24,
    36.54,
    81.19,
    202.98,
    487.15,
    974.31
   ]
  ],
  "rtp":96.03,
  "hit_rate":63.79
 },
 "stairs":{
  "lanes":7,
  "steps":12,
  "multipliers":[
   1.0,
   1.13,
   1.32,
   1.54,
   1.8,
   2.1,
   2.45,
   2.85,
   3.33,
   3.88,
   4.53,
   5.29,
   6.17
  ]
 },
 "roulette":{
  "wheel":[
   0,
   1,
   8,
   2,
   9,
   3,
   10,
   4,
   11,
   5,
   12,
   6,
   13,
   7,
   14
  ],
  "color_multiplier":2.08,
  "number_multiplier":14.55
 },
 "coinflip":{
  "multiplier":1.94
 },
 "shells":{
  "cups":[
   3,
   5,
   8
  ],
  "rtp":0.97,
  "options":[
   {
    "cups":3,
    "multiplier":2.91,
    "chance":0.333333,
    "rtp":0.97
   },
   {
    "cups":5,
    "multiplier":4.85,
    "chance":0.2,
    "rtp":0.97
   },
   {
    "cups":8,
    "multiplier":7.76,
    "chance":0.125,
    "rtp":0.97
   }
  ]
 },
 "market":{
  "source":"Fragment · медиана 60 продаж",
  "date":"2026-12-14",
  "ton_usd":0.7595
 },
 "clicker":{
  "tap_base_cents":1,
  "energy_base":1000,
  "energy_per_level":200,
  "energy_regen_per_sec":2.0,
  "auto_cents_per_hour_per_level":60,
  "max_offline_auto_hours":8.0,
  "upgrades":{
   "tap":{
    "name":"Сила клика",
    "desc":"Каждый тап приносит больше",
    "base_cost":200,
    "growth":1.35,
    "max_level":60
   },
   "energy":{
    "name":"Ёмкость энергии",
    "desc":"Больше тапов до восстановления",
    "base_cost":500,
    "growth":1.5,
    "max_level":20
   },
   "auto":{
    "name":"Автоклик",
    "desc":"Пассивный доход, даже когда ты офлайн",
    "base_cost":1000,
    "growth":1.6,
    "max_level":40
   }
  }
 }
};
