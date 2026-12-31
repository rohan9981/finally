"""Creates the FastAPI application."""

import asyncio
import contextlib
import logging
from collections.abc import AsyncIterator, Callable
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException

from . import llm
from .db import Database
from .errors import AppError
from .market import (
    MarketDataSource,
    PriceCache,
    create_market_data_source,
    create_stream_router,
)
from .routes import router
from .services import Services

logger = logging.getLogger(__name__)


def create_app(
    db_path: Path,
    static_dir: Path,
    source_factory: Callable[[PriceCache], MarketDataSource] = create_market_data_source,
    snapshot_interval: float = 30.0,
) -> FastAPI:
    """Create the app. The database and market data start when the server does."""
    cache = PriceCache()

    @contextlib.asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        db = Database(db_path)
        services = Services(db, cache, source_factory(cache))
        app.state.services = services
        await services.tracker.start()
        recorder = asyncio.create_task(services.record_periodically(snapshot_interval))
        preload = asyncio.create_task(llm.preload())
        await asyncio.sleep(0)  # Let the first snapshot be recorded before serving requests
        try:
            yield
        finally:
            for task in (recorder, preload):
                task.cancel()
                with contextlib.suppress(asyncio.CancelledError):
                    await task
            await services.tracker.stop()
            db.close()

    app = FastAPI(title="FinAlly", lifespan=lifespan)
    _add_error_handlers(app)
    app.include_router(router)
    app.include_router(create_stream_router(cache))
    if static_dir.is_dir():
        app.mount("/", StaticFiles(directory=static_dir, html=True), name="frontend")
    return app


def _add_error_handlers(app: FastAPI) -> None:
    """Report every error as {"error": message}."""

    def error(message: str, status: int) -> JSONResponse:
        return JSONResponse({"error": message}, status_code=status)

    @app.exception_handler(AppError)
    async def app_error(request: Request, exc: AppError) -> JSONResponse:
        return error(exc.message, exc.status)

    @app.exception_handler(HTTPException)
    async def http_error(request: Request, exc: HTTPException) -> JSONResponse:
        return error(str(exc.detail), exc.status_code)

    @app.exception_handler(RequestValidationError)
    async def invalid_request(request: Request, exc: RequestValidationError) -> JSONResponse:
        first = exc.errors()[0]
        field = first["loc"][-1] if first["loc"] else "request"
        return error(f"Invalid {field}: {first['msg']}", 400)

    @app.exception_handler(Exception)
    async def unexpected_error(request: Request, exc: Exception) -> JSONResponse:
        logger.error("Unexpected error on %s", request.url.path, exc_info=exc)
        return error("Internal server error", 500)
