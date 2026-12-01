import asyncio
import contextlib
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .api import public, router
from .auth import router as auth_router
from .config import settings
from .db import session_scope
from .live import hub
from .seed import ensure_accounts, init_db, is_seeded, seed
from .simulator import run_simulator

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("crestops")


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    init_db()
    with session_scope() as db:
        if not is_seeded(db):
            seed(db)
            log.info("database seeded with demo facility")
        ensure_accounts(db)
    hub.loop = asyncio.get_running_loop()
    task = asyncio.create_task(run_simulator()) if settings.simulator_enabled else None
    yield
    if task:
        task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await task


app = FastAPI(
    title="CrestOps API",
    version="0.2.0",
    description="IFC-native industrial digital twin — operational records, telemetry and workflows. Demo data is synthetic.",
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=settings.cors_origin_regex,
    allow_credentials=True,  # session cookie
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(public)
app.include_router(auth_router)
app.include_router(router)
