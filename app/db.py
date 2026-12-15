"""SQLite-слой. Одно соединение + asyncio.Lock: все транзакции сериализуются.

Для нагрузки мини-приложения этого достаточно, а гонки на балансе исчезают.
"""

from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, AsyncIterator, Iterable

import aiosqlite

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id              INTEGER PRIMARY KEY,
    username        TEXT,
    first_name      TEXT,
    photo_url       TEXT,
    balance_cents   INTEGER NOT NULL DEFAULT 0,
    currency        TEXT NOT NULL DEFAULT 'USD',
    tap_level       INTEGER NOT NULL DEFAULT 0,
    energy_level    INTEGER NOT NULL DEFAULT 0,
    auto_level      INTEGER NOT NULL DEFAULT 0,
    energy          REAL NOT NULL DEFAULT 1000,
    energy_ts       REAL NOT NULL,
    auto_ts         REAL NOT NULL,
    total_earned_cents INTEGER NOT NULL DEFAULT 0,
    total_wagered_cents INTEGER NOT NULL DEFAULT 0,
    clicks          INTEGER NOT NULL DEFAULT 0,
    created_at      REAL NOT NULL,
    last_seen       REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS transactions (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL,
    kind        TEXT NOT NULL,
    amount_cents INTEGER NOT NULL,
    meta        TEXT,
    created_at  REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tx_user ON transactions(user_id, id DESC);

CREATE TABLE IF NOT EXISTS mines_games (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL,
    bet_cents   INTEGER NOT NULL,
    mines       INTEGER NOT NULL,
    mine_positions TEXT NOT NULL,
    revealed    TEXT NOT NULL DEFAULT '[]',
    status      TEXT NOT NULL DEFAULT 'active',
    payout_cents INTEGER,
    created_at  REAL NOT NULL,
    ended_at    REAL
);
CREATE INDEX IF NOT EXISTS idx_mines_user ON mines_games(user_id, status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_mines_one_active ON mines_games(user_id) WHERE status = 'active';

CREATE TABLE IF NOT EXISTS crash_bets (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    round_id    INTEGER NOT NULL,
    user_id     INTEGER NOT NULL,
    amount_cents INTEGER NOT NULL,
    auto_cashout REAL,
    cashed_out  REAL,
    payout_cents INTEGER,
    created_at  REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_crash_bets_user ON crash_bets(user_id, id DESC);

CREATE TABLE IF NOT EXISTS stairs_games (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL,
    bet_cents   INTEGER NOT NULL,
    path        TEXT NOT NULL DEFAULT '[]',
    status      TEXT NOT NULL DEFAULT 'active',
    payout_cents INTEGER,
    created_at  REAL NOT NULL,
    ended_at    REAL
);
CREATE INDEX IF NOT EXISTS idx_stairs_user ON stairs_games(user_id, status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_stairs_one_active ON stairs_games(user_id) WHERE status = 'active';

CREATE TABLE IF NOT EXISTS shells_games (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL,
    bet_cents   INTEGER NOT NULL,
    cups        INTEGER NOT NULL,
    winning_cup INTEGER NOT NULL,
    picked_cup  INTEGER,
    status      TEXT NOT NULL DEFAULT 'active',
    payout_cents INTEGER,
    created_at  REAL NOT NULL,
    ended_at    REAL
);
CREATE INDEX IF NOT EXISTS idx_shells_user ON shells_games(user_id, status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_shells_one_active ON shells_games(user_id) WHERE status = 'active';

CREATE TABLE IF NOT EXISTS nft_items (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL,
    gift_id     TEXT NOT NULL,
    source      TEXT NOT NULL DEFAULT 'case',
    status      TEXT NOT NULL DEFAULT 'owned',
    created_at  REAL NOT NULL,
    ended_at    REAL
);
CREATE INDEX IF NOT EXISTS idx_nft_user ON nft_items(user_id, status, id DESC);

CREATE TABLE IF NOT EXISTS upgrade_games (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id         INTEGER NOT NULL,
    stake_cents     INTEGER NOT NULL,
    cash_cents      INTEGER NOT NULL,
    item_ids        TEXT NOT NULL,
    target_gift_id  TEXT NOT NULL,
    chance          REAL NOT NULL,
    roll            REAL NOT NULL,
    won             INTEGER NOT NULL,
    result_item_id  INTEGER,
    created_at      REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_upgrade_user ON upgrade_games(user_id, id DESC);

CREATE TABLE IF NOT EXISTS device_logins (
    code        TEXT PRIMARY KEY,
    device      TEXT,
    created_at  REAL NOT NULL,
    expires_at  REAL NOT NULL,
    approved_by INTEGER,
    approved_at REAL,
    claimed_at  REAL
);
CREATE INDEX IF NOT EXISTS idx_device_logins_exp ON device_logins(expires_at);

CREATE TABLE IF NOT EXISTS app_meta (
    key         TEXT PRIMARY KEY,
    value       TEXT NOT NULL
);
"""


class Database:
    def __init__(self, path: Path) -> None:
        self.path = path
        self._conn: aiosqlite.Connection | None = None
        self.lock = asyncio.Lock()

    async def connect(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self._conn = await aiosqlite.connect(self.path)
        self._conn.row_factory = aiosqlite.Row
        await self._conn.execute("PRAGMA journal_mode=WAL")
        await self._conn.execute("PRAGMA synchronous=NORMAL")
        await self._conn.execute("PRAGMA foreign_keys=ON")
        await self._conn.execute("PRAGMA busy_timeout=5000")
        await self._conn.executescript(SCHEMA)
        await self._migrate_economy()
        await self._conn.commit()

    async def _migrate_economy(self) -> None:
        """v2: цены подарков стали реальными медианами Fragment (было 4%).

        Вместе с ценами тем же множителем пересчитываются балансы, история и
        активные ставки, иначе старые суммы потеряли бы покупательную
        способность. Баланс не опускается ниже стартового: после смены
        масштаба цен у обедневших игроков не должно быть тупика.
        """
        if self._conn is None:
            raise RuntimeError("Database is not connected")
        cur = await self._conn.execute("SELECT value FROM app_meta WHERE key='economy_version'")
        row = await cur.fetchone()
        await cur.close()
        if row is not None and int(row["value"]) >= ECONOMY_VERSION:
            return

        rebase = PRICE_REBASE
        await self._conn.execute("BEGIN IMMEDIATE")
        try:
            statements = [
                ("UPDATE users SET balance_cents=balance_cents*?, "
                 "total_earned_cents=total_earned_cents*?, total_wagered_cents=total_wagered_cents*?",
                 (rebase, rebase, rebase)),
                ("UPDATE transactions SET amount_cents=amount_cents*?", (rebase,)),
                ("UPDATE mines_games SET bet_cents=bet_cents*?, payout_cents=payout_cents*?", (rebase, rebase)),
                ("UPDATE crash_bets SET amount_cents=amount_cents*?, payout_cents=payout_cents*?", (rebase, rebase)),
                ("UPDATE stairs_games SET bet_cents=bet_cents*?, payout_cents=payout_cents*?", (rebase, rebase)),
                ("UPDATE upgrade_games SET stake_cents=stake_cents*?, cash_cents=cash_cents*?", (rebase, rebase)),
                ("UPDATE users SET balance_cents=? WHERE balance_cents<?", (START_BALANCE_CENTS, START_BALANCE_CENTS)),
                ("INSERT OR REPLACE INTO app_meta(key, value) VALUES('economy_version', ?)", (str(ECONOMY_VERSION),)),
            ]
            for sql, params in statements:
                await self._conn.execute(sql, params)
        except BaseException:
            await self._conn.rollback()
            raise
        else:
            await self._conn.commit()

    async def close(self) -> None:
        if self._conn is not None:
            await self._conn.close()
            self._conn = None

    @asynccontextmanager
    async def tx(self) -> AsyncIterator[aiosqlite.Connection]:
        if self._conn is None:
            raise RuntimeError("Database is not connected")
        async with self.lock:
            await self._conn.execute("BEGIN IMMEDIATE")
            try:
                yield self._conn
            except BaseException:
                await self._conn.rollback()
                raise
            else:
                await self._conn.commit()

    async def fetchone(self, sql: str, params: Iterable[Any] = ()) -> aiosqlite.Row | None:
        if self._conn is None:
            raise RuntimeError("Database is not connected")
        async with self.lock:
            cur = await self._conn.execute(sql, tuple(params))
            row = await cur.fetchone()
            await cur.close()
            return row

    async def fetchall(self, sql: str, params: Iterable[Any] = ()) -> list[aiosqlite.Row]:
        if self._conn is None:
            raise RuntimeError("Database is not connected")
        async with self.lock:
            cur = await self._conn.execute(sql, tuple(params))
            rows = await cur.fetchall()
            await cur.close()
            return list(rows)


from .config import DATABASE_PATH, START_BALANCE_CENTS  # noqa: E402  (после класса, чтобы не плодить циклы)

# Старые демо-цены были 4% от медианы Fragment: при переходе на реальные
# цены все денежные поля умножаются на 25 (см. Database._migrate_economy).
PRICE_REBASE = 25
ECONOMY_VERSION = 2

db = Database(DATABASE_PATH)
