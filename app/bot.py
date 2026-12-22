"""Telegram-бот: /start, меню и кнопка запуска мини-приложения."""

from __future__ import annotations

import asyncio
import contextlib
import html
import logging
import os

from aiogram import Bot, Dispatcher, F
from aiogram.client.default import DefaultBotProperties
from aiogram.client.session.aiohttp import AiohttpSession
from aiogram.filters import Command, CommandStart
from aiogram.types import (
    BotCommand,
    CallbackQuery,
    InlineKeyboardButton,
    InlineKeyboardMarkup,
    MenuButtonWebApp,
    Message,
    WebAppInfo,
)

from . import admin_ops, config, device_login, economy
from .games.crash import crash_manager

log = logging.getLogger("bot")

_bot: Bot | None = None
_dp: Dispatcher | None = None
_task: asyncio.Task | None = None


def _webapp_keyboard() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [
                InlineKeyboardButton(
                    text="🐉 Открыть Dragon LARP",
                    web_app=WebAppInfo(url=config.webapp_entry_url()),
                )
            ]
        ]
    )


async def _cmd_start(message: Message) -> None:
    parts = (message.text or "").split(maxsplit=1)
    payload = parts[1].strip() if len(parts) > 1 else ""
    if payload.startswith("login_"):
        await _login_prompt(message, payload[len("login_"):])
        return

    name = message.from_user.first_name if message.from_user else "бро"
    text = (
        f"🐉 <b>Dragon LARP</b> — демо-казино с виртуальной валютой.\n\n"
        f"Привет, {name}! Внутри: кликер с улучшениями, слоты 7×7, "
        f"Plinko, Crash, Miner, Stairs, рулетка, монетка, NFT-кейсы "
        f"с подарками Telegram и NFT-апгрейд. "
        f"Стартовый баланс уже на счету.\n\n"
        f"<i>Только виртуальные деньги. Никаких реальных ставок и выплат.</i>"
    )
    await message.answer(text, reply_markup=_webapp_keyboard())


async def _cmd_play(message: Message) -> None:
    await message.answer("Открывай мини-приложение 👇", reply_markup=_webapp_keyboard())


def _confirm_keyboard(code: str) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [InlineKeyboardButton(text="✅ Подтвердить вход", callback_data=f"dl:{code}")]
        ]
    )


async def _login_prompt(message: Message, raw_code: str) -> None:
    """Экран подтверждения входа из автономного приложения (Android/iOS/PWA)."""
    code = device_login.normalize(raw_code)
    if len(code) != device_login.CODE_LEN:
        await message.answer(
            "Ссылка входа не распознана. Вернись в приложение и нажми «Новый код»."
        )
        return
    await message.answer(
        "🔐 <b>Вход в Dragon LARP</b>\n\n"
        f"Код: <code>{code}</code>\n\n"
        "Подтверди вход — приложение откроется под твоим Telegram-аккаунтом. "
        "Код действует 10 минут и работает один раз.\n\n"
        "<i>Если ты не запускал игру на другом устройстве — просто закрой сообщение.</i>",
        reply_markup=_confirm_keyboard(code),
    )


async def _cmd_login(message: Message) -> None:
    parts = (message.text or "").split(maxsplit=1)
    if len(parts) < 2:
        await message.answer(
            "Пришли код из приложения: <code>/login ABCDEFGH</code>\n"
            "Код показан на экране входа."
        )
        return
    await _login_prompt(message, parts[1])


async def _on_login_confirm(callback: CallbackQuery) -> None:
    code = (callback.data or "")[3:]
    user = callback.from_user
    tg_user = {
        "id": user.id,
        "first_name": user.first_name,
        "username": user.username,
    }
    result = await device_login.approve(code, tg_user)
    if result == "ok":
        await callback.answer("Готово! Возвращайся в приложение.")
        if callback.message is not None:
            with contextlib.suppress(Exception):
                await callback.message.edit_text(
                    "✅ <b>Вход подтверждён.</b>\n\n"
                    "Вернись в приложение — оно откроется само. "
                    "Это сообщение можно удалить.",
                    reply_markup=None,
                )
        return
    text = {
        "unknown": "Код не найден. Нажми «Новый код» в приложении.",
        "expired": "Код истёк — он живёт 10 минут. Нажми «Новый код» в приложении.",
        "used": "Этот код уже использован. Запроси новый в приложении.",
    }.get(result, "Не удалось подтвердить вход. Запроси новый код.")
    await callback.answer(text, show_alert=True)


async def _cmd_balance(message: Message) -> None:
    if message.from_user is None:
        return
    try:
        row = await economy.touch_user(int(message.from_user.id))
    except KeyError:
        await message.answer("Открой мини-приложение через /start — баланс появится автоматически.")
        return
    bal = int(row["balance_cents"])
    if row["currency"] == "RUB":
        amount = f"{bal / 100 * config.USD_RUB_RATE:,.0f} ₽".replace(",", " ")
    else:
        amount = f"${bal / 100:,.2f}"
    await message.answer(f"💰 Баланс: <b>{amount}</b>\nКурс: 1 $ = {config.USD_RUB_RATE:g} ₽")


async def _cmd_help(message: Message) -> None:
    text = (
        "Команды:\n"
        "/start — открыть казино\n"
        "/play — кнопка запуска\n"
        "/balance — баланс\n"
        "/topup СУММА [rub|usd] — пополнить свой баланс (работает в группе)\n"
        "/login КОД — подтвердить вход в приложении\n\n"
        "Виртуальная валюта, демо-режим."
    )
    if message.from_user is not None and int(message.from_user.id) in config.ADMIN_IDS:
        text += (
            "\n\nАдмин (только владелец):\n"
            "/topup ID СУММА [rub|usd] — пополнить баланс игрока\n"
            "/crashx X ВРЕМЯ — особый краш в заданное время (МСК)\n"
            "/crashx — статус, /crashx off — отменить"
        )
    await message.answer(text)


async def _cmd_topup(message: Message) -> None:
    """Пополнение баланса: админ — любого игрока, остальные — только себя."""
    user = message.from_user
    if user is None:
        return
    actor = int(user.id)
    is_admin = actor in config.ADMIN_IDS

    try:
        req = admin_ops.parse_topup_request(
            message.text or "",
            actor,
            config.USD_RUB_RATE,
            allow_target_id=is_admin,
        )
    except admin_ops.TopupError as exc:
        usage = admin_ops.TOPUP_USAGE if is_admin else admin_ops.SELF_TOPUP_USAGE
        await message.answer(f"⚠️ {html.escape(str(exc))}\n\n{usage}")
        return

    if not is_admin:
        # Участник группы может пополнить себя, даже если ещё не открывал Mini App.
        await economy.ensure_user(
            {
                "id": actor,
                "first_name": user.first_name,
                "username": user.username,
            }
        )

    try:
        result = await admin_ops.apply_topup(
            req, actor, source=None if is_admin else "self"
        )
    except KeyError:
        await message.answer(
            f"❌ Игрок <code>{req.user_id}</code> не найден. "
            "Пусть сначала нажмёт /start в боте."
        )
        return
    await message.answer(admin_ops.format_topup_result(result, req))


async def _cmd_crashx(message: Message) -> None:
    """Админская команда: назначить/показать/отменить особый раунд Crash."""
    user = message.from_user
    if user is None or int(user.id) not in config.ADMIN_IDS:
        await message.answer("⛔ Команда недоступна.")
        return
    try:
        req = admin_ops.parse_crash_special(message.text or "")
    except admin_ops.CrashCommandError as exc:
        await message.answer(
            f"⚠️ {html.escape(str(exc))}\n\n{admin_ops.CRASH_SPECIAL_USAGE}"
        )
        return
    if req.kind == "status":
        await message.answer(admin_ops.format_crash_special_status(crash_manager.special_info()))
        return
    if req.kind == "off":
        ok, note = await crash_manager.cancel_special()
        await message.answer(("✅ " if ok else "⚠️ ") + html.escape(note))
        return
    replaced = crash_manager.special_info() is not None
    await crash_manager.schedule_special(req.at, req.multiplier)
    await message.answer(admin_ops.format_crash_special_set(req, replaced=replaced))


async def _any_text(message: Message) -> None:
    await message.answer("Нажми /start, чтобы открыть мини-приложение.", reply_markup=_webapp_keyboard())


async def start_bot() -> None:
    global _bot, _dp, _task
    if not config.BOT_TOKEN:
        log.warning("BOT_TOKEN не задан — Telegram-бот не запущен (доступен dev-режим в браузере)")
        return
    proxy = (
        os.getenv("HTTPS_PROXY")
        or os.getenv("https_proxy")
        or os.getenv("HTTP_PROXY")
        or os.getenv("http_proxy")
        or None
    )
    session = AiohttpSession(proxy=proxy) if proxy else None
    _bot = Bot(
        config.BOT_TOKEN,
        session=session,
        default=DefaultBotProperties(parse_mode="HTML"),
    )
    _dp = Dispatcher()
    _dp.message.register(_cmd_start, CommandStart())
    _dp.message.register(_cmd_play, Command("play"))
    _dp.message.register(_cmd_balance, Command("balance"))
    _dp.message.register(_cmd_login, Command("login"))
    _dp.message.register(_cmd_help, Command("help"))
    _dp.message.register(_cmd_topup, Command("topup"))
    _dp.message.register(_cmd_crashx, Command("crashx"))
    _dp.callback_query.register(_on_login_confirm, F.data.startswith("dl:"))
    _dp.message.register(_any_text, F.text)

    try:
        await _bot.set_my_commands(
            [
                BotCommand(command="start", description="Открыть казино"),
                BotCommand(command="play", description="Кнопка запуска"),
                BotCommand(command="balance", description="Баланс"),
                BotCommand(command="topup", description="Пополнить баланс"),
                BotCommand(command="help", description="Помощь"),
            ]
        )
        if config.WEBAPP_URL.startswith("https://"):
            await _bot.set_chat_menu_button(
                menu_button=MenuButtonWebApp(
                    text="Играть", web_app=WebAppInfo(url=config.webapp_entry_url())
                )
            )
        else:
            log.warning("WEBAPP_URL не HTTPS — кнопка меню Telegram не установлена")
    except Exception:  # noqa: BLE001
        log.exception("Не удалось настроить меню бота")

    _task = asyncio.create_task(_poll(), name="tg-bot")
    log.info("Telegram-бот запущен")


async def _poll() -> None:
    assert _dp is not None and _bot is not None
    delay = 3.0
    while True:
        try:
            await _dp.start_polling(_bot, handle_signals=False)
            return
        except asyncio.CancelledError:
            raise
        except Exception:  # noqa: BLE001
            # Сеть или api.telegram.org могут быть временно недоступны при старте:
            # не теряем бота, а переподключаемся с нарастающей паузой.
            log.exception("Polling упал, переподключаюсь через %.0f с", delay)
            await asyncio.sleep(delay)
            delay = min(delay * 2, 60.0)


async def stop_bot() -> None:
    global _bot, _dp, _task
    if _dp is not None:
        with contextlib.suppress(Exception):
            await _dp.stop_polling()
    if _task is not None:
        _task.cancel()
        with contextlib.suppress(asyncio.CancelledError, Exception):
            await _task
        _task = None
    if _bot is not None:
        with contextlib.suppress(Exception):
            await _bot.session.close()
    _bot = None
    _dp = None
