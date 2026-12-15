"""Точка входа FastAPI: API, статика мини-приложения, Crash-цикл и бот."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from . import config
from .api import router
from .bot import start_bot, stop_bot
from .db import db
from .games.crash import crash_manager

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
log = logging.getLogger("app")


@asynccontextmanager
async def lifespan(_: FastAPI):
    await db.connect()
    await crash_manager.start()
    await start_bot()
    log.info(
        "Dragon LARP готов: %s (локально http://localhost:%s)",
        config.WEBAPP_URL,
        config.PORT,
    )
    try:
        yield
    finally:
        await stop_bot()
        await crash_manager.stop()
        await db.close()


app = FastAPI(title="Dragon LARP Demo", lifespan=lifespan, docs_url="/api/docs", openapi_url="/api/openapi.json")
app.include_router(router, prefix="/api")


@app.get("/manifest.webmanifest", include_in_schema=False)
async def manifest() -> FileResponse:
    """Статика отдаёт .webmanifest как octet-stream, а браузеру нужен свой тип."""
    return FileResponse(
        config.WEBAPP_DIR / "manifest.webmanifest",
        media_type="application/manifest+json",
    )


@app.exception_handler(Exception)
async def unhandled_exception(_, exc: Exception) -> JSONResponse:
    log.exception("Unhandled error: %s", exc)
    return JSONResponse(status_code=500, content={"detail": "Внутренняя ошибка сервера"})


app.mount("/", StaticFiles(directory=str(config.WEBAPP_DIR), html=True), name="webapp")
