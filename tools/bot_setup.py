"""Оформление Telegram-бота: имя, описания, команды, аватар и кнопка меню.

Вызывает методы Bot API от имени бота. Токен берётся из .env (BOT_TOKEN).
Кнопка меню web_app ставится только при HTTPS WEBAPP_URL, иначе остаётся
список команд.

Запуск: .venv\\Scripts\\python.exe tools\\bot_setup.py
"""

from __future__ import annotations

import json
import mimetypes
import sys
import urllib.error
import urllib.request
import uuid
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app import config  # noqa: E402

API = "https://api.telegram.org/bot{token}/{method}"
AVATAR = config.BASE_DIR / "assets" / "bot" / "avatar.jpg"

NAME = "Dragon LARP"
SHORT = (
    "Демо-казино с виртуальной валютой: слоты, Crash, Stairs, "
    "NFT-кейсы с подарками Telegram. Без реальных денег."
)
DESC = (
    "🐉 Dragon LARP — демо-казино с виртуальной валютой.\n\n"
    "Внутри: кликер с улучшениями, слоты 7×7, Plinko, Miner, Crash, Stairs, "
    "рулетка, монетка и NFT-кейсы с настоящими анимациями подарков Telegram. "
    "Подарок можно продать в баланс или отправить в NFT-апгрейд.\n\n"
    "Стартовый баланс $5.00 уже на счету. Только виртуальные деньги: "
    "без депозитов, выводов и реальных ставок. 18+"
)
COMMANDS = [
    {"command": "start", "description": "Открыть казино"},
    {"command": "play", "description": "Кнопка запуска"},
    {"command": "balance", "description": "Баланс"},
    {"command": "topup", "description": "Пополнить баланс"},
    {"command": "help", "description": "Помощь"},
]


def api(method: str, payload: dict | None = None, files: dict | None = None) -> dict:
    if files:
        boundary = f"----dragon{uuid.uuid4().hex}"
        chunks: list[bytes] = []
        for name, value in (payload or {}).items():
            chunks.append(
                f"--{boundary}\r\nContent-Disposition: form-data; name=\"{name}\"\r\n\r\n{value}\r\n".encode()
            )
        for name, path in files.items():
            mime = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
            chunks.append(
                f"--{boundary}\r\nContent-Disposition: form-data; name=\"{name}\"; filename=\"{path.name}\"\r\n"
                f"Content-Type: {mime}\r\n\r\n".encode()
                + path.read_bytes()
                + b"\r\n"
            )
        chunks.append(f"--{boundary}--\r\n".encode())
        body = b"".join(chunks)
        content_type = f"multipart/form-data; boundary={boundary}"
    else:
        body = json.dumps(payload or {}, ensure_ascii=False).encode()
        content_type = "application/json"

    req = urllib.request.Request(
        API.format(token=config.BOT_TOKEN, method=method),
        data=body,
        headers={"Content-Type": content_type},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return json.loads(resp.read().decode())
    except urllib.error.HTTPError as exc:
        return {"ok": False, "http": exc.code, "description": exc.read().decode()[:800]}


def run(method: str, payload: dict | None = None, files: dict | None = None) -> bool:
    res = api(method, payload, files)
    if res.get("ok"):
        print(f"ok: {method}")
        return True
    print(f"FAIL: {method}: HTTP {res.get('http', '?')} {res.get('description', '')}")
    return False


def main() -> int:
    if not config.BOT_TOKEN:
        print("BOT_TOKEN пуст — заполни .env")
        return 1
    if len(SHORT) > 120:
        print(f"short_description слишком длинный: {len(SHORT)}")
        return 1
    if len(DESC) > 512:
        print(f"description слишком длинный: {len(DESC)}")
        return 1

    me = api("getMe")
    if not me.get("ok"):
        print("getMe FAIL:", me)
        return 1
    bot = me["result"]
    print(f"bot: @{bot['username']} ({bot['first_name']}) id={bot['id']}")

    ok = True
    ok &= run("setMyName", {"name": NAME})
    ok &= run("setMyShortDescription", {"short_description": SHORT})
    ok &= run("setMyDescription", {"description": DESC})
    ok &= run("setMyCommands", {"commands": COMMANDS})

    if AVATAR.is_file():
        ok &= run(
            "setMyProfilePhoto",
            {"photo": json.dumps({"type": "static", "photo": "attach://avatar"})},
            {"avatar": AVATAR},
        )
    else:
        print(f"skip: нет файла аватара {AVATAR}")
        ok = False

    if config.WEBAPP_URL.startswith("https://"):
        ok &= run(
            "setChatMenuButton",
            {
                "menu_button": {
                    "type": "web_app",
                    "text": "Играть",
                    "web_app": {"url": config.webapp_entry_url()},
                }
            },
        )
    else:
        print(f"skip: WEBAPP_URL не HTTPS ({config.WEBAPP_URL}) — кнопка меню останется списком команд")

    print("\nBOT SETUP OK" if ok else "\nBOT SETUP FAILED")
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
