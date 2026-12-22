"""Проверка админской команды /crashx и сохранения особого раунда в БД.

Запуск: .venv\\Scripts\\python.exe tools\\crash_admin_test.py
"""

from __future__ import annotations

import asyncio
import json
import sys
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from app import admin_ops, db as db_mod  # noqa: E402
from app.games.crash import CrashManager  # noqa: E402

NOW = datetime(2026, 12, 22, 20, 25, 0, tzinfo=timezone.utc).timestamp()  # 23:25 МСК
MSK3 = admin_ops.MSK
failures = 0


def check(name: str, cond: bool, detail: str = "") -> None:
    global failures
    if cond:
        print(f"ok   {name}")
    else:
        failures += 1
        print(f"FAIL {name} {detail}")


def epoch(year: int, month: int, day: int, hour: int, minute: int, second: int = 0, tz=MSK3) -> float:
    return datetime(year, month, day, hour, minute, second, tzinfo=tz).timestamp()


# ---------------------------------------------------------------------- парсер
check("status без аргументов", admin_ops.parse_crash_special("/crashx", NOW).kind == "status")
check("status с упоминанием бота",
      admin_ops.parse_crash_special("/crashx@dragonlarp_bot", NOW).kind == "status")
check("off", admin_ops.parse_crash_special("/crashx off", NOW).kind == "off")
check("off по-русски", admin_ops.parse_crash_special("/crashx сброс", NOW).kind == "off")

r = admin_ops.parse_crash_special("/crashx 10000 23:30", NOW)
check("HH:MM сегодня", r.kind == "set" and r.multiplier == 10000.0 and r.at == epoch(2026, 12, 22, 23, 30),
      f"{r}")

r = admin_ops.parse_crash_special("/crashx 250 23:20", NOW)
check("HH:MM прошло → завтра", r.multiplier == 250.0 and r.at == epoch(2026, 12, 23, 23, 20), f"{r}")

r = admin_ops.parse_crash_special("/crashx 12,5 23.12.2026 00:30", NOW)
check("DD.MM.YYYY HH:MM + запятая", r.multiplier == 12.5 and r.at == epoch(2026, 12, 23, 0, 30), f"{r}")

r = admin_ops.parse_crash_special("/crashx 10000 2026-12-23T20:20:00Z", NOW)
check("ISO Z", r.at == epoch(2026, 12, 23, 20, 20, 0, timezone.utc), f"{r}")
r = admin_ops.parse_crash_special("/crashx 10000 2026-12-23T23:20:00+03:00", NOW)
check("ISO +03:00", r.at == epoch(2026, 12, 23, 20, 20, 0, timezone.utc), f"{r}")
r = admin_ops.parse_crash_special("/crashx 10000 2026-12-23 23:20", NOW)
check("ISO без зоны = МСК", r.at == epoch(2026, 12, 23, 23, 20), f"{r}")

for bad in (
    "/crashx 0.5 23:30",
    "/crashx 200000 23:30",
    "/crashx 10000",
    "/crashx 10000 99:99",
    "/crashx 10000 22.12.2026 23:20",
    "/crashx 10000 2026-12-22T20:20:00Z",
    "/crashx off 123",
):
    try:
        admin_ops.parse_crash_special(bad, NOW)
        check(f"ошибка на {bad!r}", False, "не выбросил исключение")
    except admin_ops.CrashCommandError:
        check(f"ошибка на {bad!r}", True)

check("fmt МСК", admin_ops.fmt_msk(epoch(2026, 12, 22, 23, 20)) == "22.12.2026 23:20:00 МСК")


# ---------------------------------------------------------------------- БД / менеджер
async def db_tests() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        old_db = db_mod.db
        test_db = db_mod.Database(Path(tmp) / "casino.db")
        db_mod.db = test_db
        try:
            await test_db.connect()
            m = CrashManager()
            m._special_at = None
            m._special_done = False
            at = epoch(2026, 12, 23, 23, 20)
            await m.schedule_special(at, 10000.0)
            check("schedule: in-memory", m.special_info()["at"] == at and m.special_info()["multiplier"] == 10000.0)

            row = await test_db.fetchone("SELECT value FROM app_meta WHERE key='crash_special'")
            payload = json.loads(row["value"])
            check("schedule: записано в app_meta",
                  payload["status"] == "scheduled" and payload["at"] == at and payload["multiplier"] == 10000.0,
                  str(payload))

            m2 = CrashManager()
            await m2.load_special()
            check("перезапуск: точка восстановлена из БД",
                  m2._special_at == at and m2._special_multiplier == 10000.0 and not m2._special_done)

            # срабатывание помечает запись done
            m2.state = "waiting"
            point = m2._claim_special_round(at - 30.0)
            await asyncio.sleep(0.15)
            row = await test_db.fetchone("SELECT value FROM app_meta WHERE key='crash_special'")
            check("срабатывание → status done в БД",
                  point == 10000.0 and json.loads(row["value"])["status"] == "done",
                  str(row["value"] if row else None))
            m3 = CrashManager()
            await m3.load_special()
            check("перезапуск после срабатывания: нет особого раунда", m3._special_at is None)

            # отмена
            await m.schedule_special(at, 500.0)
            ok, note = await m.cancel_special()
            check("cancel: ok", ok and m.special_info() is None, note)
            m4 = CrashManager()
            await m4.load_special()
            check("перезапуск после отмены: нет особого раунда", m4._special_at is None)

            # назначение прямо во время фазы ставок (реальное время)
            m5 = CrashManager()
            m5._special_at = None
            m5.state = "waiting"
            real_now = time.time()
            at5 = real_now + 5.0
            m5.wait_ends = real_now + 20.0
            m5.crash_point = 2.5
            await m5.schedule_special(at5, 777.0)
            check("назначение во время waiting: подхвачено сразу",
                  m5.crash_point == 777.0 and abs(m5.wait_ends - at5) < 1e-6,
                  f"point={m5.crash_point} ends={m5.wait_ends}")

            # нельзя отменить уже летящий особый раунд
            m5.state = "running"
            ok, note = await m5.cancel_special()
            check("отмена в полёте запрещена", not ok, note)

            # обработчик бота: чужой не может, админ может
            from app import bot as bot_mod, config as config_mod  # noqa: E402

            class _FakeMessage:
                def __init__(self, uid: int, text: str) -> None:
                    self.from_user = type("U", (), {"id": uid})()
                    self.text = text
                    self.replies: list[str] = []

                async def answer(self, text: str, **_: Any) -> None:
                    self.replies.append(text)

            old_admins = config_mod.ADMIN_IDS
            config_mod.ADMIN_IDS = frozenset({6646618952})
            try:
                alien = _FakeMessage(12345, "/crashx 10000 23:20")
                await bot_mod._cmd_crashx(alien)
                check("бот: чужому отказ", alien.replies and "недоступна" in alien.replies[0])

                admin = _FakeMessage(6646618952, "/crashx 10000 23:20")
                await bot_mod._cmd_crashx(admin)
                check("бот: админ поставил",
                      admin.replies and "×10000" in admin.replies[0] and "МСК" in admin.replies[0],
                      str(admin.replies))

                status = _FakeMessage(6646618952, "/crashx")
                await bot_mod._cmd_crashx(status)
                check("бот: статус", status.replies and "×10000" in status.replies[0], str(status.replies))

                off = _FakeMessage(6646618952, "/crashx off")
                await bot_mod._cmd_crashx(off)
                check("бот: отмена", off.replies and "отменён" in off.replies[0], str(off.replies))
            finally:
                config_mod.ADMIN_IDS = old_admins

            await asyncio.sleep(0.2)  # дождаться фоновых записей app_meta перед закрытием БД
        finally:
            db_mod.db = old_db
            await test_db.close()


asyncio.run(db_tests())

print()
if failures:
    print(f"CRASH ADMIN TEST FAILED: {failures}")
    sys.exit(1)
print("CRASH ADMIN TEST OK")
