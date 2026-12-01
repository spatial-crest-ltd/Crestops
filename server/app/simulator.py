"""Synthetic telemetry for the demo. Feeds readings through the same ingestion path as the API."""

import asyncio
import logging
import math
import random
import threading
import time
from datetime import timedelta

from sqlalchemy import func, select

from . import models as m
from . import schemas as s
from . import services
from .config import settings
from .db import session_scope
from .live import hub

log = logging.getLogger("crestops.simulator")


def _gauss() -> float:
    return (random.random() + random.random() + random.random() - 1.5) / 1.5


class Simulator:
    def __init__(self) -> None:
        # Held by each tick and by demo reset, so a reset never truncates tables mid-tick.
        self.lock = threading.Lock()
        self.values: dict[str, float] = {}
        self.tick = 0
        self.channels: list[m.Channel] = []

    def load(self) -> None:
        with session_scope() as db:
            self.channels = list(db.scalars(select(m.Channel).order_by(m.Channel.sort)))
            db.expunge_all()
            for c in self.channels:
                last = db.scalar(
                    select(m.Reading.value).where(m.Reading.channel_id == c.channel_id).order_by(m.Reading.received_at.desc()).limit(1)
                )
                if last is not None:
                    self.values[c.channel_id] = last

    def due(self, c: m.Channel) -> bool:
        step = max(1, round(c.expected_interval_s / settings.simulator_tick_s))
        return self.tick % step == 0

    def next_value(self, c: m.Channel, overheat: bool) -> float:
        prev = self.values.get(c.channel_id)
        irr = self.values.get("WS-001.irradiance", 840.0)
        f = irr / 1000
        inv_temp = self.values.get("SOL-INV-001.temperature", 52.0)
        derate = max(0.55, 1 - max(0.0, inv_temp - 64) * 0.06)
        faulty = c.asset_id == "SOL-INV-001"
        key = f"{'PV' if c.asset_id.startswith('PV-BLK') else c.asset_id}.{c.key}"
        rate = 0.3
        match key:
            case "WS-001.irradiance":
                target, noise = 840 + math.sin(time.time() / 90) * 40, 12
            case "WS-001.ambient_temp":
                target, noise = 31.5, 0.15
            case "WS-001.wind_speed":
                target, noise = 3.4, 0.5
            case "SOL-INV-001.ac_power" | "SOL-INV-002.ac_power":
                target, noise = 500 * f * (derate if faulty else 1), 5
            case "SOL-INV-001.temperature":
                target, noise = (79, 0.25) if overheat else (52, 0.25)
                rate = 0.06 if overheat else 0.12
            case "SOL-INV-002.temperature":
                target, noise = 51, 0.25
            case "SOL-INV-001.efficiency" | "SOL-INV-002.efficiency":
                target, noise = (95.4 if faulty and inv_temp > 64 else 97.6), 0.08
            case "PV.dc_power":
                target, noise = 262 * f * (0.99 if c.asset_id == "PV-BLK-C" else 1), 3
            case "PV.module_temp":
                target, noise = 47, 0.3
            case "BESS-001.soc":
                target, noise, rate = min(96.0, (prev or 62) + 0.05), 0, 1
            case "BESS-001.power":
                target, noise = 180, 6
            case "BESS-001.temperature":
                target, noise = 28.5, 0.15
            case "TX-001.load":
                target, noise = 72 * f, 0.8
            case "TX-001.oil_temp":
                target, noise = 61, 0.2
            case _:
                target, noise = (c.range_min + c.range_max) / 2, 1
        v = target if prev is None else prev + (target - prev) * rate + _gauss() * noise
        v = min(c.range_max, max(c.range_min, v))
        self.values[c.channel_id] = v
        return v

    def backfill(self) -> None:
        """Give charts some history after a cold start; skipped if data is recent."""
        with session_scope() as db:
            latest = db.scalar(select(func.max(m.Reading.received_at)))
            t = services.now()
            if latest and (t - latest) < timedelta(minutes=5):
                return
            rows = []
            for i in range(60, 0, -1):
                ts = t - timedelta(seconds=i * settings.simulator_tick_s)
                self.tick = i
                for c in self.channels:
                    if not self.due(c):
                        continue
                    rows.append(m.Reading(
                        channel_id=c.channel_id, asset_id=c.asset_id, value=round(self.next_value(c, False), c.decimals),
                        unit=c.unit, event_time=ts, received_at=ts, quality="good", source_id=c.source_id,
                    ))
            db.add_all(rows)
        self.tick = 0
        log.info("backfilled %d readings", len(rows))

    def step(self) -> None:
        with self.lock:
            self._step()

    def _step(self) -> None:
        self.tick += 1
        with session_scope() as db:
            sim = services.get_sim(db)
            if sim.paused:
                return
            items = [
                s.ReadingIn(channel_id=c.channel_id, value=self.next_value(c, sim.overheat), source_id=c.source_id)
                for c in self.channels
                if self.due(c)
            ]
            if not items:
                return
            readings, changed = services.ingest(db, items)
            db.flush()
            out = [s.ReadingOut.model_validate(r).model_dump() for r in readings]
        for r in out:
            hub.publish({"type": "reading", "reading": r})
        if changed:
            services.notify("alerts")


simulator = Simulator()


async def run_simulator() -> None:
    await asyncio.to_thread(simulator.load)
    await asyncio.to_thread(simulator.backfill)
    while True:
        started = time.monotonic()
        try:
            await asyncio.to_thread(simulator.step)
        except Exception:
            log.exception("simulator step failed")
        await asyncio.sleep(max(0.1, settings.simulator_tick_s - (time.monotonic() - started)))
