"""Проверка логики особого раунда Crash без запуска сервера и БД.

Запуск: .venv\\Scripts\\python.exe tools\\crash_special_test.py
"""

from __future__ import annotations

import math
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from app.games import crash as crash_mod  # noqa: E402
from app.games.crash import CrashManager, _parse_special_at  # noqa: E402

SPECIAL_AT = datetime(2026, 12, 22, 20, 20, 0, tzinfo=timezone.utc).timestamp()

failures = 0


def check(name: str, cond: bool, detail: str = "") -> None:
    global failures
    if cond:
        print(f"ok   {name}")
    else:
        failures += 1
        print(f"FAIL {name} {detail}")


def fresh_manager() -> CrashManager:
    m = CrashManager()
    m._special_at = SPECIAL_AT
    m._special_done = False
    m._special_multiplier = 10000.0
    return m


# --- парсер времени -----------------------------------------------------------
check("parse Z", _parse_special_at("2026-12-22T20:20:00Z") == SPECIAL_AT)
check("parse +03:00", _parse_special_at("2026-12-22T23:20:00+03:00") == SPECIAL_AT)
check("parse пусто", _parse_special_at("") is None)
check("parse без зоны", _parse_special_at("2026-12-22T23:20:00") is None)
check("parse мусор", _parse_special_at("not-a-date") is None)

# --- окно особого раунда ------------------------------------------------------
lead = CrashManager._special_lead_seconds()
check("запас >= худшего обычного раунда",
      lead >= CrashManager.WAIT_SECONDS + math.log(1000.0) / CrashManager.GROWTH + CrashManager.CRASH_SECONDS,
      f"lead={lead}")

m = fresh_manager()
point, ends = m._plan_round(SPECIAL_AT - lead - 1.0)
check("до окна — обычный раунд", point <= 1000.0 and not m._special_done and ends == SPECIAL_AT - lead - 1.0 + 10.0)

m = fresh_manager()
point, ends = m._plan_round(SPECIAL_AT - lead + 0.1)
check("в окне — особый x10000", point == 10000.0, f"point={point}")
check("взлёт ровно в 23:20 МСК", ends == SPECIAL_AT, f"ends={ends}")
check("особый использован один раз", m._plan_round(SPECIAL_AT - 100.0)[0] <= 1000.0)

m = fresh_manager()
point, ends = m._plan_round(SPECIAL_AT - 1.0)
check("за секунду до — минимум 3 с на ставки", point == 10000.0 and ends == SPECIAL_AT - 1.0 + 3.0,
      f"ends={ends}")

m = fresh_manager()
point, ends = m._plan_round(SPECIAL_AT + 0.5)
check("после времени — обычный раунд", point <= 1000.0 and m._special_done)

# --- полёт до 10000x и обычный кап --------------------------------------------
flight = math.log(10000.0) / CrashManager.GROWTH
check("полёт до x10000 ~131.6 с", 131.0 < flight < 132.5, f"flight={flight}")
check("multiplier_at(flight+0.05) >= 10000", CrashManager.multiplier_at(flight + 0.05) >= 10000.0)
check("multiplier_at(flight-0.1) < 10000", CrashManager.multiplier_at(flight - 0.1) < 10000.0)

m = fresh_manager()
m._special_done = True
normal = [m._generate_crash_point() for _ in range(2000)]
check("обычный краш в [1, 1000]", all(1.0 <= p <= 1000.0 for p in normal))
check("обычный краш доходит до 500+", max(normal) > 500.0)

# --- симуляция цикла: особый раунд наступает после череды обычных ------------
def simulate(start: float, normal_points: list[float]) -> tuple[float, float, float]:
    """Прокрутить раунды с заданными точками краша (без сна) до особого."""
    m = fresh_manager()
    now = start
    idx = 0
    for _ in range(200):
        # повторяем логику _plan_round без случайности для обычных раундов
        special = m._claim_special_round(now)
        if special is not None:
            point = special
            ends = max(m._special_at, now + m.SPECIAL_MIN_WAIT)
        else:
            point = normal_points[idx % len(normal_points)]
            idx += 1
            ends = now + m.WAIT_SECONDS
        if point == 10000.0:
            return now, ends, point
        flight_s = math.log(point) / m.GROWTH if point > 1.0 else 0.0
        now = ends + flight_s + m.CRASH_SECONDS
        # цикл _waiting_phase спит 0.5 с и начинает полёт в wait_ends
    raise AssertionError("особый раунд не наступил")


worst = [1000.0] * 50  # 50 подряд максимальных обычных раундов (худший случай)
wait_start, takeoff, point = simulate(SPECIAL_AT - lead - 15.0, worst)
check("худший случай: особый всё равно срабатывает", point == 10000.0)
check("худший случай: взлёт точно в 23:20:00", abs(takeoff - SPECIAL_AT) < 1e-6,
      f"takeoff-special={takeoff - SPECIAL_AT:.3f}")
check("худший случай: ставки открыты заранее", wait_start <= SPECIAL_AT - 5.0,
      f"wait={SPECIAL_AT - wait_start:.2f}s")

mild = [1.0, 2.5, 15.0, 1.2, 50.0]
wait_start, takeoff, point = simulate(SPECIAL_AT - 600.0, mild)
check("ряд обычных раундов: взлёт точно в 23:20:00", point == 10000.0 and abs(takeoff - SPECIAL_AT) < 1e-6)

print()
if failures:
    print(f"CRASH SPECIAL TEST FAILED: {failures}")
    sys.exit(1)
print("CRASH SPECIAL TEST OK")
