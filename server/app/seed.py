"""Schema creation, lightweight in-place migrations, demo seed and reset."""

import time
from datetime import timedelta

from geoalchemy2 import WKTElement
from sqlalchemy import text
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from . import models as m
from . import seed_data as sd
from .auth import hash_password
from .db import Base, engine
from .services import now

# Columns added after the first release. Applied idempotently so existing demo databases keep their data.
# (Replace with Alembic before production.)
MIGRATIONS = [
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS email VARCHAR",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash VARCHAR",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT TRUE",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ",
    "CREATE UNIQUE INDEX IF NOT EXISTS users_email_key ON users (email)",
]

# Kept across "Reset demo data": people, their sessions and the audit trail are not demo records.
PRESERVED_ON_RESET = {"organisations", "users", "sessions", "audit_log"}


def init_db() -> None:
    with engine.begin() as conn:
        conn.execute(text("CREATE EXTENSION IF NOT EXISTS postgis"))
    Base.metadata.create_all(engine)
    with engine.begin() as conn:
        for stmt in MIGRATIONS:
            conn.execute(text(stmt))


def is_seeded(db: Session) -> bool:
    return db.get(m.Facility, sd.FACILITY["facility_id"]) is not None


def ensure_accounts(db: Session) -> None:
    """Create the organisation and initial accounts if missing; give pre-login users credentials.
    Never overwrites a password that is already set."""
    if db.get(m.Organisation, sd.ORG["organisation_id"]) is None:
        db.add(m.Organisation(**sd.ORG))
        db.flush()
    for spec in sd.USERS:
        u = db.get(m.User, spec["user_id"])
        if u is None:
            u = m.User(user_id=spec["user_id"], organisation_id=sd.ORG["organisation_id"], name=spec["name"], role=spec["role"])
            db.add(u)
        u.created_at = u.created_at or now()
        if not u.email:
            u.email = spec["email"]
        if not u.password_hash:
            u.password_hash = hash_password(spec["password"])
            u.must_change_password = spec.get("must_change_password", False)
            u.role = spec["role"]
            u.name = spec["name"]
    db.commit()


def seed(db: Session) -> None:
    """Operational demo records for the fictional facility (accounts are handled by ensure_accounts)."""
    ensure_accounts(db)
    t = now()
    f = sd.FACILITY
    lon, lat = f["lon_lat"]
    db.add(m.Facility(
        facility_id=f["facility_id"], organisation_id=sd.ORG["organisation_id"], name=f["name"], kind=f["kind"],
        location_label=f["location_label"], capacity=f["capacity"], synthetic=f["synthetic"],
        location=WKTElement(f"POINT({lon} {lat})", srid=4326),
    ))
    db.flush()
    for i, (zid, name) in enumerate(sd.ZONES):
        db.add(m.Zone(zone_id=zid, facility_id=f["facility_id"], name=name, sort=i))

    db.add(m.ModelRevision(
        revision_id=sd.REVISION_ID, model_id=sd.MODEL_ID, facility_id=f["facility_id"], revision="R0 · placeholder",
        name="Crestfield Solar Park — Site Model", schema="IFC4",
        source="Generated placeholder geometry (awaiting modelling workstream)", file_path=None, geometry_path=None,
        file_hash="sha256:placeholder", uploaded_at=t - timedelta(days=6), uploaded_by="Tunde Bakare", status="ready",
        element_count=len(sd.ELEMENTS), published=True,
        issues=["Placeholder geometry — replace with delivered IFC model before go-live."],
    ))
    db.flush()
    for e in sd.ELEMENTS:
        db.add(m.IfcElement(revision_id=sd.REVISION_ID, **e))
    for a in sd.ASSETS:
        db.add(m.Asset(
            facility_id=f["facility_id"], model_id=sd.MODEL_ID, revision_id=sd.REVISION_ID,
            mapped_by="seed", mapped_at=t - timedelta(days=6),
            **{"external_id": None, "manufacturer": None, "model_number": None, "commissioned_at": None, **a},
        ))
    db.flush()
    for i, c in enumerate(sd.CHANNELS):
        db.add(m.Channel(sort=i, **c))

    rec = sd.seed_records(t)
    for a in rec["alerts"]:
        db.add(m.Alert(**a))
    for r in rec["reports"]:
        reviews = r.pop("reviews")
        db.add(m.Report(**r))
        db.flush()
        for rv in reviews:
            db.add(m.Review(report_id=r["report_id"], **rv))
    for w in rec["work_orders"]:
        db.add(m.WorkOrder(**w))
    for i, e in enumerate(rec["events"]):
        db.add(m.Event(
            event_id=f"evt-seed-{i}", organisation_id=sd.ORG["organisation_id"], facility_id=f["facility_id"],
            source_id=e["actor"], payload={}, **e,
        ))
    for name, value in rec["counters"].items():
        db.add(m.Counter(name=name, value=value))
    db.add(m.Setting(key="sim", value={"paused": False, "overheat": False}))
    db.commit()


def reset(db: Session, attempts: int = 5) -> None:
    """Truncate the operational tables and re-seed. TRUNCATE needs exclusive locks, so concurrent
    readers (open browser tabs) can deadlock it — take the locks with a timeout and retry."""
    names = ", ".join(f'"{t.name}"' for t in Base.metadata.sorted_tables if t.name not in PRESERVED_ON_RESET)
    for attempt in range(1, attempts + 1):
        try:
            db.execute(text("SET LOCAL lock_timeout = '3s'"))
            db.execute(text(f"TRUNCATE {names} RESTART IDENTITY"))
            db.commit()
            break
        except OperationalError:
            db.rollback()
            if attempt == attempts:
                raise
            time.sleep(0.3 * attempt)
    db.expunge_all()
    seed(db)
