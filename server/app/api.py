"""REST + WebSocket API. Shapes match the frontend's lib/api contract."""

import shutil
import uuid
from datetime import timedelta
from pathlib import Path
from typing import Annotated

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    File,
    HTTPException,
    Request,
    UploadFile,
    WebSocket,
    WebSocketDisconnect,
)
from fastapi.responses import FileResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session, aliased

from . import models as m
from . import schemas as s
from . import services
from .config import settings
from .db import get_db
from .auth import COOKIE, current_user, session_user
from .db import SessionLocal
from .ifc_processing import process_revision, sha256
from .live import hub
from .permissions import require
from .seed import reset
from .simulator import simulator

Db = Annotated[Session, Depends(get_db)]
User = Annotated[m.User, Depends(current_user)]

# Everything on this router requires a signed-in user whose password is current.
router = APIRouter(dependencies=[Depends(current_user)])
public = APIRouter()


@public.get("/health")
def health(db: Db) -> dict:
    db.execute(select(1))
    return {"status": "ok", "clients": len(hub.clients)}


# ---------------------------------------------------------------- reference data


@router.get("/facility", response_model=s.FacilityOut)
def facility(db: Db):
    f = db.get(m.Facility, settings.facility_id)
    if f is None:
        raise HTTPException(404, "Facility not seeded")
    return s.FacilityOut(
        facility_id=f.facility_id, name=f.name, kind=f.kind, location=f.location_label, capacity=f.capacity,
        synthetic=f.synthetic, zones=[s.ZoneOut(zone_id=z.zone_id, name=z.name) for z in f.zones],
    )


def _model_out(r: m.ModelRevision) -> s.ModelRevisionOut:
    out = s.ModelRevisionOut.model_validate(r)
    out.has_geometry = r.geometry_path is not None
    return out


@router.get("/models", response_model=list[s.ModelRevisionOut])
def models(db: Db):
    return [_model_out(r) for r in db.scalars(select(m.ModelRevision).order_by(m.ModelRevision.uploaded_at.desc()))]


@router.post("/models", response_model=s.ModelRevisionOut, status_code=201)
def upload_model(db: Db, user: User, background: BackgroundTasks, file: UploadFile = File(...)):
    require(user, "manage_models")
    if not (file.filename or "").lower().endswith(".ifc"):
        raise HTTPException(415, "Upload an .ifc file")
    rev_id = services.uid("rev")
    folder = settings.storage_dir / "models"
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / f"{rev_id}.ifc"
    with path.open("wb") as out:
        shutil.copyfileobj(file.file, out)
    count = db.scalar(select(func.count()).select_from(m.ModelRevision)) or 0
    size_mb = path.stat().st_size / 1024 / 1024
    rev = m.ModelRevision(
        revision_id=rev_id, model_id="mdl-crestfield-solar", facility_id=settings.facility_id,
        revision=f"R{count} · {file.filename}", name="Crestfield Solar Park — Site Model", schema="pending",
        source=f"{file.filename} ({size_mb:.1f} MB)", file_path=str(path), geometry_path=None,
        file_hash=sha256(path), uploaded_at=services.now(), uploaded_by=user.name, status="processing", issues=[],
    )
    db.add(rev)
    services.audit(db, user, "upload", "model_revision", rev_id, file=file.filename)
    db.commit()
    services.notify("models")
    background.add_task(process_revision, rev_id)
    return _model_out(rev)


@router.post("/models/{revision_id}/publish", response_model=s.ModelRevisionOut)
def publish_model(revision_id: str, db: Db, user: User):
    """Make a processed revision the one the viewer and registry use. Assets keep their identity;
    only their source-model reference moves (mapping is by GlobalId)."""
    require(user, "manage_models")
    rev = db.get(m.ModelRevision, revision_id, with_for_update=True)
    if rev is None:
        raise HTTPException(404, "Revision not found")
    if rev.status != "ready":
        raise HTTPException(409, f"Revision is {rev.status}; only processed revisions can be published")
    for other in db.scalars(select(m.ModelRevision).where(m.ModelRevision.model_id == rev.model_id, m.ModelRevision.published)):
        other.published = False
    rev.published = True
    gids = set(db.scalars(select(m.IfcElement.global_id).where(m.IfcElement.revision_id == revision_id)))
    remapped = 0
    for asset in db.scalars(select(m.Asset)):
        if asset.global_id in gids:
            asset.revision_id = revision_id
            remapped += 1
    services.add_event(
        db, asset_id=None, event_type="model_published", source_type="human", actor=user.name,
        summary=f"Model {rev.revision} published", status="published",
        detail=f"{rev.element_count} elements · {remapped} assets now reference this revision"
        + ("" if rev.geometry_path else " · no geometry (viewer keeps placeholder)"),
    )
    services.audit(db, user, "publish", "model_revision", revision_id, remapped=remapped)
    db.commit()
    services.notify("models", "elements", "assets")
    return _model_out(rev)


@router.get("/models/{revision_id}/geometry")
def model_geometry(revision_id: str, db: Db):
    rev = db.get(m.ModelRevision, revision_id)
    if rev is None or not rev.geometry_path:
        raise HTTPException(404, "No geometry for this revision")
    return FileResponse(rev.geometry_path, media_type="model/gltf-binary")


@router.get("/elements", response_model=list[s.IfcElementOut])
def elements(db: Db, revision_id: str | None = None):
    """Elements of the requested (default: published) revision, with their mapped asset."""
    rev_id = revision_id or db.scalar(
        select(m.ModelRevision.revision_id).where(m.ModelRevision.published).order_by(m.ModelRevision.uploaded_at.desc()).limit(1)
    )
    rows = db.execute(
        select(m.IfcElement, m.Asset.asset_id)
        .outerjoin(m.Asset, m.Asset.global_id == m.IfcElement.global_id)
        .where(m.IfcElement.revision_id == rev_id)
        .order_by(m.IfcElement.id)
    ).all()
    return [
        s.IfcElementOut(
            global_id=e.global_id, ifc_class=e.ifc_class, predefined_type=e.predefined_type, name=e.name,
            category=e.category, zone_id=e.zone_id, asset_id=asset_id, properties=e.properties,
        )
        for e, asset_id in rows
    ]


@router.get("/assets", response_model=list[s.AssetOut])
def assets(db: Db):
    return db.scalars(select(m.Asset).order_by(m.Asset.zone_id, m.Asset.asset_id)).all()


@router.get("/channels", response_model=list[s.ChannelOut])
def channels(db: Db):
    return [services.channel_out(c) for c in db.scalars(select(m.Channel).order_by(m.Channel.sort))]


@router.get("/asset-states", response_model=list[s.AssetStateOut])
def asset_states(db: Db):
    return services.asset_states(db)


# ---------------------------------------------------------------- telemetry


@router.get("/telemetry/latest", response_model=list[s.ReadingOut])
def telemetry_latest(db: Db):
    return db.scalars(
        select(m.Reading).distinct(m.Reading.channel_id).order_by(m.Reading.channel_id, m.Reading.received_at.desc())
    ).all()


@router.get("/telemetry/history", response_model=dict[str, list[s.ReadingOut]])
def telemetry_history(db: Db, limit: int = 150, minutes: int = 60):
    since = services.now() - timedelta(minutes=minutes)
    rn = func.row_number().over(partition_by=m.Reading.channel_id, order_by=m.Reading.received_at.desc()).label("rn")
    sub = select(m.Reading, rn).where(m.Reading.received_at >= since).subquery()
    r = aliased(m.Reading, sub)
    out: dict[str, list] = {}
    for row in db.scalars(select(r).where(sub.c.rn <= limit).order_by(sub.c.channel_id, sub.c.received_at)):
        out.setdefault(row.channel_id, []).append(row)
    return out


@router.post("/telemetry", response_model=list[s.ReadingOut], status_code=201)
def telemetry_ingest(items: list[s.ReadingIn], db: Db):
    """Ingestion endpoint for gateways/adapters. Same validation and rules as the simulator."""
    if not items:
        raise HTTPException(422, "No readings")
    readings, changed = services.ingest(db, items)
    db.commit()
    out = [s.ReadingOut.model_validate(r) for r in readings]
    for r in out:
        hub.publish({"type": "reading", "reading": r.model_dump()})
    if changed:
        services.notify("alerts")
    return out


# ---------------------------------------------------------------- events


@router.get("/events", response_model=list[s.TimelineEventOut])
def events(db: Db, asset_id: str | None = None, limit: int = 200):
    q = select(m.Event).order_by(m.Event.event_time.desc()).limit(min(limit, 1000))
    if asset_id:
        q = q.where(m.Event.asset_id == asset_id)
    return [services.event_out(e) for e in db.scalars(q)]


# ---------------------------------------------------------------- alerts


@router.get("/alerts", response_model=list[s.AlertOut])
def alerts(db: Db):
    return db.scalars(select(m.Alert).order_by(m.Alert.event_time.desc())).all()


@router.post("/alerts/{alert_id}/acknowledge", response_model=s.AlertOut)
def acknowledge(alert_id: str, body: s.CommentIn, db: Db, user: User):
    a = services.acknowledge_alert(db, user, alert_id, body.comment.strip())
    db.commit()
    services.notify("alerts")
    return a


@router.post("/alerts/{alert_id}/resolve", response_model=s.AlertOut)
def resolve(alert_id: str, body: s.CommentIn, db: Db, user: User):
    if not body.comment.strip():
        raise HTTPException(422, "A resolution note is required")
    a = services.get_alert(db, alert_id)
    if a.status == "resolved":
        raise HTTPException(409, "Alert already resolved")
    services.resolve_alert(db, user.name, a, body.comment.strip())
    db.commit()
    services.notify("alerts")
    return a


# ---------------------------------------------------------------- reports


@router.get("/reports", response_model=list[s.ReportOut])
def reports(db: Db):
    return db.scalars(select(m.Report).order_by(m.Report.received_at.desc())).all()


@router.post("/reports", response_model=s.ReportOut)
def create_report(body: s.ReportIn, db: Db, user: User):
    r, created = services.create_report(db, user, body)
    if created:
        db.commit()
        services.notify("reports")
    return r


@router.post("/reports/{report_id}/reviews", response_model=s.ReportOut)
def review(report_id: str, body: s.ReviewIn, db: Db, user: User):
    r = services.review_report(db, user, report_id, body)
    db.commit()
    services.notify("reports")
    return r


# ---------------------------------------------------------------- work orders


@router.get("/work-orders", response_model=list[s.WorkOrderOut])
def work_orders(db: Db):
    return db.scalars(select(m.WorkOrder).order_by(m.WorkOrder.created_at.desc())).all()


@router.post("/work-orders", response_model=s.WorkOrderOut, status_code=201)
def create_work_order(body: s.WorkOrderIn, db: Db, user: User):
    wo = services.create_work_order(db, user, body)
    db.commit()
    services.notify("work-orders", "reports")
    return wo


@router.patch("/work-orders/{wo_id}", response_model=s.WorkOrderOut)
def update_work_order(wo_id: str, body: s.WorkOrderPatch, db: Db, user: User):
    wo = services.update_work_order(db, user, wo_id, body)
    db.commit()
    services.notify("work-orders")
    return wo


@router.post("/work-orders/{wo_id}/complete", response_model=s.WorkOrderOut)
def complete_work_order(wo_id: str, body: s.CompletionIn, db: Db, user: User):
    wo = services.complete_work_order(db, user, wo_id, body)
    db.commit()
    services.notify("work-orders", "reports", "alerts")
    return wo


# ---------------------------------------------------------------- attachments


ALLOWED_TYPES = ("image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf")
MAX_BYTES = 15 * 1024 * 1024


@router.post("/attachments", response_model=s.AttachmentOut, status_code=201)
def upload_attachment(request: Request, user: User, file: UploadFile = File(...)):
    ctype = file.content_type or "application/octet-stream"
    if ctype not in ALLOWED_TYPES:
        raise HTTPException(415, f"Unsupported file type {ctype}")
    att_id = f"att-{uuid.uuid4().hex[:16]}"
    ext = Path(file.filename or "").suffix.lower()[:8] or ".bin"
    folder = settings.storage_dir / "attachments"
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / f"{att_id}{ext}"
    size = 0
    with path.open("wb") as out:
        while chunk := file.file.read(1 << 20):
            size += len(chunk)
            if size > MAX_BYTES:
                out.close()
                path.unlink(missing_ok=True)
                raise HTTPException(413, "File larger than 15 MB")
            out.write(chunk)
    return s.AttachmentOut(
        attachment_id=att_id, file_name=file.filename or path.name, content_type=ctype, size=size,
        url=str(request.url_for("attachment_file", name=path.name)),
    )


@router.get("/files/attachments/{name}", name="attachment_file")
def attachment_file(name: str):
    path = (settings.storage_dir / "attachments" / name).resolve()
    root = (settings.storage_dir / "attachments").resolve()
    if root not in path.parents or not path.is_file():
        raise HTTPException(404, "Not found")
    return FileResponse(path)


# ---------------------------------------------------------------- demo simulator


@router.get("/sim", response_model=s.SimState)
def sim(db: Db):
    return services.get_sim(db)


@router.patch("/sim", response_model=s.SimState)
def set_sim(body: s.SimPatch, db: Db):
    state = services.set_sim(db, body)
    db.commit()
    return state


@router.post("/sim/reset")
def reset_demo(db: Db, user: User):
    """Restores the seeded operational records. Accounts, sessions and the audit log are kept."""
    require(user, "reset_demo")
    actor, role, uid_ = user.name, user.role, user.user_id
    with simulator.lock:
        reset(db)
        simulator.values.clear()
    db.add(m.AuditLog(at=services.now(), actor=actor, role=role, action="reset", entity="demo", entity_id=uid_, detail={}))
    db.commit()
    hub.invalidate("assets", "alerts", "reports", "work-orders", "models", "elements")
    return {"ok": True}


# ---------------------------------------------------------------- live stream


@public.websocket("/ws")
async def ws(websocket: WebSocket):
    # Same session cookie as REST (sent on the handshake because the API is same-site).
    db = SessionLocal()
    try:
        user = session_user(db, websocket.cookies.get(COOKIE))
    finally:
        db.close()
    if user is None:
        await websocket.close(code=4401)
        return
    await hub.connect(websocket)
    try:
        while True:
            await websocket.receive_text()  # keep-alive; clients don't send commands
    except WebSocketDisconnect:
        hub.disconnect(websocket)
