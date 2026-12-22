"""Crash: общие раунды для всех игроков + WebSocket-трансляция.

Множитель растёт как exp(0.07 * t). Точка краша: 0.97 / (1 - U),
минимум 1.00x, максимум 1000x. Это даёт RTP ~97% при кэшауте на любом
фиксированном коэффициенте. Особый раунд (CRASH_SPECIAL_AT /
CRASH_SPECIAL_MULTIPLIER) взлетает в заданное время с заданной точкой краша.
"""

from __future__ import annotations

import asyncio
import contextlib
import json
import logging
import math
import random
import time
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any

from fastapi import WebSocket

from .. import config, economy

log = logging.getLogger("crash")
RNG = random.SystemRandom()


def _parse_special_at(raw: str) -> float | None:
    """Разобрать ISO-время особого раунда (с таймзоной) в epoch-секунды."""
    raw = (raw or "").strip()
    if not raw:
        return None
    try:
        dt = datetime.fromisoformat(raw.replace("Z", "+00:00"))
    except ValueError:
        log.warning("CRASH_SPECIAL_AT: неверный формат %r — особый раунд отключён", raw)
        return None
    if dt.tzinfo is None:
        log.warning("CRASH_SPECIAL_AT: нет таймзоны в %r — особый раунд отключён", raw)
        return None
    return dt.timestamp()


@dataclass
class Bet:
    user_id: int
    name: str
    amount_cents: int
    auto_cashout: float | None = None
    target: float | None = None
    cashed_out: float | None = None
    payout_cents: int = 0
    demo: bool = False
    meta: dict = field(default_factory=dict)


class CrashManager:
    WAIT_SECONDS = 10.0
    CRASH_SECONDS = 4.0
    GROWTH = 0.07
    HISTORY_LEN = 24
    MAX_CRASH_POINT = 1000.0
    DEFAULT_SPECIAL_MULTIPLIER = 10000.0
    # Минимальная фаза ставок, если до особого взлёта осталось меньше секунд.
    SPECIAL_MIN_WAIT = 3.0
    SPECIAL_META_KEY = "crash_special"

    DEMO_NAMES = [
        "Vladislav U.",
        "Арсений Б.",
        "Добрый Доден",
        "Ponomarenko V.",
        "Артем А.",
        "keyae U.",
        "oqtka U.",
        "Евгения П.",
        "ккоотт U.",
        "Лёвчик U.",
        "Мария К.",
        "Никита С.",
        "Алиса В.",
        "DragonFan",
    ]

    def __init__(self) -> None:
        self.state = "idle"
        self.round_id = 0
        self.crash_point = 1.0
        self.start_time = 0.0
        self.wait_ends = 0.0
        self.bets: list[Bet] = []
        self.history: list[dict[str, Any]] = []
        self._sockets: dict[WebSocket, int] = {}
        self._task: asyncio.Task | None = None
        self._lock = asyncio.Lock()
        self._bc_lock = asyncio.Lock()
        self._demo_seq = 0
        self._bootstrapped = False
        self._special_at = _parse_special_at(config.CRASH_SPECIAL_AT)
        self._special_multiplier = (
            config.CRASH_SPECIAL_MULTIPLIER
            if config.CRASH_SPECIAL_MULTIPLIER > 1.0
            else self.DEFAULT_SPECIAL_MULTIPLIER
        )
        self._special_done = False
        if self._special_at is not None:
            log.info(
                "Crash special round configured: at=%s multiplier=%.2fx",
                datetime.fromtimestamp(self._special_at).astimezone().isoformat(timespec="seconds"),
                self._special_multiplier,
            )

    # ------------------------------------------------------------------ lifecycle
    async def start(self) -> None:
        if self._task and not self._task.done():
            return
        if not self._bootstrapped:
            now = time.time()
            for i in range(12):
                self.history.append(
                    {"round_id": -12 + i, "crash_point": self._generate_crash_point()}
                )
            self._bootstrapped = True
        await self.load_special()
        self._task = asyncio.create_task(self._run(), name="crash-loop")

    async def stop(self) -> None:
        if self._task:
            self._task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._task
            self._task = None

    async def _run(self) -> None:
        log.info("Crash loop started")
        while True:
            try:
                await self._waiting_phase()
                await self._flying_phase()
                await self._crashed_phase()
            except asyncio.CancelledError:
                raise
            except Exception:  # noqa: BLE001 — цикл не должен умирать
                log.exception("Crash loop error")
                await asyncio.sleep(1.0)

    # ------------------------------------------------------------------ phases
    async def _waiting_phase(self) -> None:
        crash_point, wait_ends = self._plan_round(time.time())
        async with self._lock:
            self.round_id += 1
            self.state = "waiting"
            self.crash_point = crash_point
            self.bets = []
            self.start_time = 0.0
            self.wait_ends = wait_ends
            self._spawn_demo_bets()
        while time.time() < self.wait_ends:
            # Админ может поставить особую точку прямо во время фазы ставок.
            self._arm_special_if_due(time.time())
            await self.broadcast()
            await asyncio.sleep(0.5)
        await self.broadcast()

    async def _flying_phase(self) -> None:
        async with self._lock:
            self.state = "running"
            self.start_time = time.time()
        while True:
            now = time.time()
            current = self.multiplier_at(now - self.start_time)
            await self._process_auto_cashouts(current)
            if current >= self.crash_point:
                async with self._lock:
                    self.state = "crashed"
                    for bet in self.bets:
                        if bet.cashed_out is None:
                            bet.payout_cents = 0
                    self.history.append(
                        {"round_id": self.round_id, "crash_point": self.crash_point}
                    )
                    self.history = self.history[-self.HISTORY_LEN :]
                await self.broadcast()
                return
            await self.broadcast()
            await asyncio.sleep(0.1)

    async def _crashed_phase(self) -> None:
        deadline = time.time() + self.CRASH_SECONDS
        while time.time() < deadline:
            await asyncio.sleep(0.5)

    # ------------------------------------------------------------------ math
    @classmethod
    def multiplier_at(cls, elapsed: float) -> float:
        if elapsed <= 0:
            return 1.0
        return math.floor(math.exp(cls.GROWTH * elapsed) * 100) / 100

    @classmethod
    def _generate_crash_point(cls) -> float:
        u = RNG.random()
        raw = 0.97 / (1.0 - u)
        return min(cls.MAX_CRASH_POINT, max(1.0, math.floor(raw * 100) / 100))

    # ------------------------------------------------------------------ special round
    @classmethod
    def _special_lead_seconds(cls) -> float:
        """За сколько до особого времени начинать фазу ставок особого раунда.

        Запас должен покрывать худший обычный раунд: ставки, полёт до MAX_CRASH_POINT
        и паузу после краша, плюс 10 секунд. Тогда ни один обычный раунд, начатый до
        этого окна, не помешает особому взлететь ровно в CRASH_SPECIAL_AT.
        """
        return (
            cls.WAIT_SECONDS
            + math.log(cls.MAX_CRASH_POINT) / cls.GROWTH
            + cls.CRASH_SECONDS
            + 10.0
        )

    def _claim_special_round(self, now: float) -> float | None:
        """Вернуть точку краша особого раунда, если сейчас его окно; иначе None."""
        if self._special_done or self._special_at is None:
            return None
        if now > self._special_at:
            self._special_done = True
            self._mark_special_done()
            log.info("Crash special round time already passed — skipped")
            return None
        if now < self._special_at - self._special_lead_seconds():
            return None
        self._special_done = True
        self._mark_special_done()
        log.info(
            "Crash special round armed: crash_point=%.2fx, takeoff in %.1fs",
            self._special_multiplier,
            self._special_at - now,
        )
        return self._special_multiplier

    def _plan_round(self, now: float) -> tuple[float, float]:
        """Точка краша и время конца фазы ставок для нового раунда."""
        special_point = self._claim_special_round(now)
        if special_point is not None:
            assert self._special_at is not None
            # Особый раунд держит ставки до точного времени взлёта (минимум SPECIAL_MIN_WAIT).
            return special_point, max(self._special_at, now + self.SPECIAL_MIN_WAIT)
        return self._generate_crash_point(), now + self.WAIT_SECONDS

    def _arm_special_if_due(self, now: float) -> None:
        """Перевести уже идущую фазу ставок в особую, если наступило её окно."""
        if self._special_done or self._special_at is None or self.state != "waiting":
            return
        special_point = self._claim_special_round(now)
        if special_point is None:
            return
        self.crash_point = special_point
        self.wait_ends = max(self._special_at, now + self.SPECIAL_MIN_WAIT)
        log.info("Crash special round armed mid-wait: wait_ends=%.1f", self.wait_ends)

    # ------------------------------------------------------------------ special persistence / admin
    async def _save_special_meta(self, payload: dict[str, Any]) -> None:
        from ..db import db

        async with db.tx() as conn:
            await conn.execute(
                "INSERT OR REPLACE INTO app_meta(key, value) VALUES (?, ?)",
                (self.SPECIAL_META_KEY, json.dumps(payload, ensure_ascii=False)),
            )

    def _mark_special_done(self) -> None:
        """Пометить особую точку использованной, чтобы рестарт не повторил её."""
        try:
            asyncio.get_running_loop()
        except RuntimeError:
            return  # чистые проверки расписания без event loop
        async def _write() -> None:
            try:
                await self._save_special_meta({"status": "done", "ts": time.time()})
            except Exception:  # noqa: BLE001
                log.exception("crash special done persist failed")

        asyncio.create_task(_write())

    async def load_special(self) -> None:
        """Загрузить запланированную точку из БД (приоритет) или env CRASH_SPECIAL_AT."""
        from ..db import db

        self._special_at = None
        self._special_done = False
        now = time.time()
        row = await db.fetchone(
            "SELECT value FROM app_meta WHERE key = ?", (self.SPECIAL_META_KEY,)
        )
        if row:
            try:
                data = json.loads(row["value"])
                at = float(data["at"])
                mult = float(data["multiplier"])
                status = data.get("status")
            except (ValueError, TypeError, KeyError, json.JSONDecodeError):
                log.warning("crash_special: не удалось разобрать запись app_meta")
                at, mult, status = None, None, None
            if status == "scheduled" and at is not None and mult is not None and at > now:
                self._special_at = at
                self._special_multiplier = mult
                log.info("Crash special loaded from DB: at=%.0f multiplier=%.2fx", at, mult)
                return
            if status == "scheduled":
                await self._save_special_meta({"status": "done", "ts": now})

        env_at = _parse_special_at(config.CRASH_SPECIAL_AT)
        if env_at is not None and env_at > now:
            self._special_at = env_at
            self._special_multiplier = (
                config.CRASH_SPECIAL_MULTIPLIER
                if config.CRASH_SPECIAL_MULTIPLIER > 1.0
                else self.DEFAULT_SPECIAL_MULTIPLIER
            )
            log.info("Crash special loaded from env: at=%.0f multiplier=%.2fx", env_at, self._special_multiplier)

    async def schedule_special(self, at: float, multiplier: float) -> None:
        """Запланировать особый раунд из админской команды и сохранить в БД."""
        self._special_at = at
        self._special_multiplier = multiplier
        self._special_done = False
        await self._save_special_meta(
            {"at": at, "multiplier": multiplier, "status": "scheduled", "ts": time.time()}
        )
        self._arm_special_if_due(time.time())
        log.info("Crash special scheduled via bot: at=%.0f multiplier=%.2fx", at, multiplier)

    async def cancel_special(self) -> tuple[bool, str]:
        """Отменить запланированный (ещё не взлетевший) особый раунд."""
        if (
            self.state == "running"
            and self._special_at is not None
            and self.crash_point == self._special_multiplier
        ):
            return False, "Особый раунд уже в полёте — отменить его нельзя."
        now = time.time()
        if (
            self._special_done
            and self.state == "waiting"
            and self.crash_point == self._special_multiplier
        ):
            self.crash_point = self._generate_crash_point()
            self.wait_ends = now + self.WAIT_SECONDS
        self._special_at = None
        self._special_done = False
        await self._save_special_meta({"status": "cancelled", "ts": now})
        log.info("Crash special cancelled via bot")
        return True, "Особый раунд отменён, расписание очищено."

    def special_info(self) -> dict[str, Any] | None:
        if self._special_at is None:
            return None
        return {
            "at": self._special_at,
            "multiplier": self._special_multiplier,
            "done": self._special_done,
            "state": self.state,
        }

    # ------------------------------------------------------------------ demo room
    def _spawn_demo_bets(self) -> None:
        count = RNG.randint(3, 8)
        for _ in range(count):
            self._demo_seq += 1
            amount = int(math.exp(RNG.uniform(math.log(10), math.log(20_000))))
            amount = max(10, int(round(amount / 5) * 5))
            r = RNG.random()
            if r < 0.55:
                target = round(RNG.uniform(1.15, 2.0), 2)
            elif r < 0.85:
                target = round(RNG.uniform(2.0, 4.0), 2)
            elif r < 0.97:
                target = round(RNG.uniform(4.0, 10.0), 2)
            else:
                target = round(RNG.uniform(10.0, 30.0), 2)
            self.bets.append(
                Bet(
                    user_id=-self._demo_seq,
                    name=RNG.choice(self.DEMO_NAMES),
                    amount_cents=amount,
                    target=target,
                    demo=True,
                )
            )

    # ------------------------------------------------------------------ actions
    async def place_bet(
        self, user_id: int, amount_cents: int, auto_cashout: float | None
    ) -> tuple[dict[str, Any] | None, dict[str, Any] | None, str | None]:
        async with self._lock:
            if self.state != "waiting":
                return None, None, "Ставки на этот раунд закрыты"
            if any(b.user_id == user_id and not b.demo for b in self.bets):
                return None, None, "Ты уже поставил в этом раунде"

            row = await economy.game_bet(
                user_id,
                amount_cents,
                "crash_bet",
                {"round_id": self.round_id, "auto_cashout": auto_cashout},
            )
            if row is None:
                return None, None, "Недостаточно средств"

            bet = Bet(
                user_id=user_id,
                name=row["first_name"] or "Игрок",
                amount_cents=amount_cents,
                auto_cashout=auto_cashout,
            )
            self.bets.append(bet)
            self._record_crash_bet(bet, self.round_id)
        await self.broadcast()
        return self.snapshot(), row, None

    async def cashout(
        self, user_id: int
    ) -> tuple[dict[str, Any] | None, dict[str, Any] | None, str | None]:
        async with self._lock:
            if self.state != "running":
                return None, None, "Раунд не идёт"
            bet = next((b for b in self.bets if b.user_id == user_id and not b.demo), None)
            if bet is None:
                return None, None, "У тебя нет ставки"
            if bet.cashed_out is not None:
                return None, None, "Ты уже забрал выигрыш"

            now = time.time()
            current = self.multiplier_at(now - self.start_time)
            if current >= self.crash_point:
                return None, None, "Поздно — уже краш"

            multiplier = current
            payout = int(round(bet.amount_cents * multiplier))
            bet.cashed_out = multiplier
            bet.payout_cents = payout
            row = await economy.game_win(
                user_id,
                payout,
                "crash_win",
                {"round_id": self.round_id, "multiplier": multiplier},
            )
            self._update_crash_bet(bet, self.round_id)
        await self.broadcast()
        return self.snapshot(), row, None

    async def _process_auto_cashouts(self, current: float) -> None:
        async with self._lock:
            changed = False
            for bet in self.bets:
                if bet.cashed_out is not None:
                    continue
                target = bet.target if bet.demo else bet.auto_cashout
                if target is None:
                    continue
                if target >= self.crash_point or current < target:
                    continue
                bet.cashed_out = target
                bet.payout_cents = int(round(bet.amount_cents * target))
                changed = True
                if bet.demo:
                    continue
                try:
                    await economy.game_win(
                        bet.user_id,
                        bet.payout_cents,
                        "crash_win",
                        {"round_id": self.round_id, "multiplier": target, "auto": True},
                    )
                    self._update_crash_bet(bet, self.round_id)
                except Exception:  # noqa: BLE001
                    log.exception("auto cashout failed for %s", bet.user_id)
            if changed:
                pass  # снимок уйдёт следующим тиком

    # ------------------------------------------------------------------ websocket
    async def add_socket(self, ws: WebSocket, user_id: int) -> None:
        self._sockets[ws] = user_id
        await ws.send_text(json.dumps(self.snapshot(), ensure_ascii=False))

    def remove_socket(self, ws: WebSocket) -> None:
        self._sockets.pop(ws, None)

    async def broadcast(self) -> None:
        if not self._sockets:
            return
        async with self._bc_lock:
            payload = json.dumps(self.snapshot(), ensure_ascii=False)
            dead: list[WebSocket] = []
            for ws in list(self._sockets):
                try:
                    await asyncio.wait_for(ws.send_text(payload), timeout=1.5)
                except Exception:  # noqa: BLE001
                    dead.append(ws)
            for ws in dead:
                self._sockets.pop(ws, None)

    # ------------------------------------------------------------------ snapshot
    def snapshot(self) -> dict[str, Any]:
        now = time.time()
        if self.state == "running":
            current = self.multiplier_at(now - self.start_time)
        elif self.state == "crashed":
            current = self.crash_point
        else:
            current = 1.0

        return {
            "state": self.state,
            "round_id": self.round_id,
            "server_time": now,
            "wait_ends": self.wait_ends,
            "start_time": self.start_time,
            "growth": self.GROWTH,
            "multiplier": current,
            "crash_point": self.crash_point if self.state == "crashed" else None,
            "wait_seconds": self.WAIT_SECONDS,
            "history": self.history[-self.HISTORY_LEN :],
            "bets": [
                {
                    "user_id": b.user_id,
                    "name": b.name,
                    "amount_cents": b.amount_cents,
                    "cashed_out": b.cashed_out,
                    "payout_cents": b.payout_cents,
                    "demo": b.demo,
                }
                for b in self.bets
            ],
        }

    # ------------------------------------------------------------------ persistence
    def _record_crash_bet(self, bet: Bet, round_id: int) -> None:
        # Пишем в фоне, чтобы не задерживать игровой цикл. Ошибки только логируем.
        async def _write() -> None:
            from ..db import db

            try:
                async with db.tx() as conn:
                    await conn.execute(
                        "INSERT INTO crash_bets (round_id, user_id, amount_cents, auto_cashout, created_at) "
                        "VALUES (?,?,?,?,?)",
                        (round_id, bet.user_id, bet.amount_cents, bet.auto_cashout, time.time()),
                    )
            except Exception:  # noqa: BLE001
                log.exception("crash bet persist failed")

        asyncio.create_task(_write())

    def _update_crash_bet(self, bet: Bet, round_id: int) -> None:
        async def _write() -> None:
            from ..db import db

            try:
                async with db.tx() as conn:
                    await conn.execute(
                        "UPDATE crash_bets SET cashed_out = ?, payout_cents = ? "
                        "WHERE round_id = ? AND user_id = ? AND payout_cents IS NULL",
                        (bet.cashed_out, bet.payout_cents, round_id, bet.user_id),
                    )
            except Exception:  # noqa: BLE001
                log.exception("crash bet update failed")

        asyncio.create_task(_write())


crash_manager = CrashManager()
