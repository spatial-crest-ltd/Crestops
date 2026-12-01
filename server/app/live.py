"""WebSocket fan-out. Messages match the frontend's LiveMessage type."""

import asyncio
import json
from datetime import UTC, datetime
from typing import Any

from fastapi import WebSocket


def _default(o: Any) -> Any:
    if isinstance(o, datetime):
        return o.astimezone(UTC).isoformat().replace("+00:00", "Z")
    raise TypeError(f"not serialisable: {type(o)}")


class Hub:
    def __init__(self) -> None:
        self.clients: set[WebSocket] = set()
        self.loop: asyncio.AbstractEventLoop | None = None

    async def connect(self, ws: WebSocket) -> None:
        await ws.accept()
        self.clients.add(ws)

    def disconnect(self, ws: WebSocket) -> None:
        self.clients.discard(ws)

    async def _send_all(self, text: str) -> None:
        dead = []
        for ws in list(self.clients):
            try:
                await ws.send_text(text)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.clients.discard(ws)

    def publish(self, msg: dict[str, Any]) -> None:
        """Thread-safe: callable from sync request handlers and worker threads."""
        if not self.loop or not self.clients:
            return
        text = json.dumps(msg, default=_default)
        asyncio.run_coroutine_threadsafe(self._send_all(text), self.loop)

    def invalidate(self, *keys: str) -> None:
        # asset-state and events derive from every record change, so always refresh them too.
        all_keys = sorted({*keys, "asset-state", "events"})
        self.publish({"type": "invalidate", "keys": all_keys})


hub = Hub()
