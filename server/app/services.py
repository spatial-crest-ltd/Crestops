"""Domain logic: event log, rule engine, telemetry ingestion, state projection and workflows.

Handlers commit, then call hub.invalidate(...) so clients never refetch uncommitted data.
"""

import uuid
from datetime import UTC, datetime
from typing import Any

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import models as m
from . import schemas as s
from .config import settings
from .live import hub
from .permissions import ASSIGNABLE_ROLES, require


def now() -> datetime:
    return datetime.now(UTC)


def uid(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:12]}"


def next_number(db: Session, name: str) -> int:
    row = db.get(m.Counter, name, with_for_update=True)
    if row is None:
        raise RuntimeError(f"counter {name} missing — run the seed")
    value = row.value
    row.value += 1
    return value


def add_event(
    db: Session,
    *,
    asset_id: str | None,
    event_type: str,
    source_type: str,
    actor: str,
    summary: str,
    detail: str | None = None,
    status: str | None = None,
    correlation_id: str | None = None,
    ref: tuple[str, str] | None = None,
    event_time: datetime | None = None,
    source_id: str | None = None,
    payload: dict[str, Any] | None = None,
) -> m.Event:
    t = now()
    e = m.Event(
        event_id=uid("evt"),
        organisation_id=settings.organisation_id,
        facility_id=settings.facility_id,
        asset_id=asset_id,
        source_type=source_type,
        source_id=source_id or actor,
        event_type=event_type,
        event_time=event_time or t,
        received_at=t,
        actor=actor,
        summary=summary,
        detail=detail,
        status=status,
        correlation_id=correlation_id,
        ref_kind=ref[0] if ref else None,
        ref_id=ref[1] if ref else None,
        payload=payload or {},
    )
    db.add(e)
    return e


def audit(db: Session, user: m.User, action: str, entity: str, entity_id: str, **detail: Any) -> None:
    db.add(m.AuditLog(at=now(), actor=user.name, role=user.role, action=action, entity=entity, entity_id=entity_id, detail=detail))


def validate_assignee(db: Session, name: str) -> None:
    """Work goes to an active technician or supervisor (assignee is stored by name for display)."""
    target = db.scalar(select(m.User).where(m.User.name == name, m.User.active))
    if target is None or target.role not in ASSIGNABLE_ROLES:
        raise HTTPException(422, f"{name} is not an active technician or supervisor")


def require_own_work(user: m.User, wo: m.WorkOrder) -> None:
    """Technicians act only on work assigned to them; supervisors and the proprietor can act on any."""
    if user.role == "technician" and wo.assignee != user.name:
        raise HTTPException(403, "This work order is assigned to someone else")


# ---------------------------------------------------------------- DTO mapping


def channel_out(c: m.Channel) -> s.ChannelOut:
    return s.ChannelOut(
        channel_id=c.channel_id, asset_id=c.asset_id, key=c.key, label=c.label, unit=c.unit,
        expected_interval_s=c.expected_interval_s, decimals=c.decimals, warn_high=c.warn_high,
        alarm_high=c.alarm_high, warn_low=c.warn_low, range=(c.range_min, c.range_max), source_id=c.source_id,
    )


def event_out(e: m.Event) -> s.TimelineEventOut:
    return s.TimelineEventOut(
        event_id=e.event_id, asset_id=e.asset_id, event_type=e.event_type, source_type=e.source_type,
        actor=e.actor, event_time=e.event_time, received_at=e.received_at, summary=e.summary,
        detail=e.detail, status=e.status, correlation_id=e.correlation_id,
        ref=s.RefOut(kind=e.ref_kind, id=e.ref_id) if e.ref_kind and e.ref_id else None,  # type: ignore[arg-type]
    )


# ---------------------------------------------------------------- state projection


def asset_states(db: Session) -> list[s.AssetStateOut]:
    open_alerts = dict(
        db.execute(select(m.Alert.asset_id, func.count()).where(m.Alert.status != "resolved").group_by(m.Alert.asset_id)).all()
    )
    critical = set(
        db.scalars(select(m.Alert.asset_id).where(m.Alert.status != "resolved", m.Alert.severity == "critical")).all()
    )
    open_reports = dict(
        db.execute(
            select(m.Report.asset_id, func.count())
            .where(m.Report.status.not_in(["resolved", "rejected"]), m.Report.asset_id.is_not(None))
            .group_by(m.Report.asset_id)
        ).all()
    )
    open_wos = dict(
        db.execute(
            select(m.WorkOrder.asset_id, func.count()).where(m.WorkOrder.status.not_in(["completed", "closed"])).group_by(m.WorkOrder.asset_id)
        ).all()
    )
    in_progress = set(db.scalars(select(m.WorkOrder.asset_id).where(m.WorkOrder.status == "in_progress")).all())
    t = now()
    out = []
    for asset_id in db.scalars(select(m.Asset.asset_id)).all():
        if asset_id in critical:
            condition = "alarm"
        elif open_alerts.get(asset_id):
            condition = "warning"
        elif asset_id in in_progress:
            condition = "maintenance"
        else:
            condition = "normal"
        out.append(
            s.AssetStateOut(
                asset_id=asset_id, condition=condition, open_alerts=open_alerts.get(asset_id, 0),
                open_reports=open_reports.get(asset_id, 0), open_work_orders=open_wos.get(asset_id, 0), updated_at=t,
            )
        )
    return out


def active_correlation(db: Session, asset_id: str | None) -> str | None:
    if not asset_id:
        return None
    return db.scalar(
        select(m.Alert.correlation_id).where(m.Alert.asset_id == asset_id, m.Alert.status != "resolved").limit(1)
    )


# ---------------------------------------------------------------- telemetry + rules


def ingest(db: Session, items: list[s.ReadingIn]) -> tuple[list[m.Reading], bool]:
    """Validate and store readings, then evaluate rules. Returns (readings, records_changed)."""
    channels = {c.channel_id: c for c in db.scalars(select(m.Channel).where(m.Channel.channel_id.in_({i.channel_id for i in items})))}
    received = now()
    stored: list[m.Reading] = []
    changed = False
    for item in items:
        c = channels.get(item.channel_id)
        if c is None:
            raise HTTPException(422, f"Unknown channel {item.channel_id}")
        if item.unit and item.unit != c.unit:
            raise HTTPException(422, f"Unit mismatch on {c.channel_id}: got {item.unit}, expected {c.unit}")
        if item.source_id and item.source_id != c.source_id:
            raise HTTPException(422, f"Source {item.source_id} is not registered for {c.channel_id}")
        event_time = item.event_time or received
        if event_time.tzinfo is None:
            event_time = event_time.replace(tzinfo=UTC)
        if (event_time - received).total_seconds() > 60:
            raise HTTPException(422, f"event_time is in the future for {c.channel_id}")
        quality = "good" if c.range_min <= item.value <= c.range_max else "bad"
        r = m.Reading(
            channel_id=c.channel_id, asset_id=c.asset_id, value=round(item.value, c.decimals), unit=c.unit,
            event_time=event_time, received_at=received, quality=quality, source_id=c.source_id,
        )
        db.add(r)
        stored.append(r)
        if quality == "good":
            changed |= evaluate(db, c, r)
    return stored, changed


def evaluate(db: Session, c: m.Channel, r: m.Reading) -> bool:
    """Threshold rules. Low-side warnings show on the value but do not raise alerts in the demo."""
    high_warn = c.warn_high is not None and r.value >= c.warn_high
    high_alarm = c.alarm_high is not None and r.value >= c.alarm_high
    if not high_warn and not high_alarm:
        return False
    severity = "critical" if high_alarm else "warning"
    threshold = (c.alarm_high if high_alarm else c.warn_high) or 0
    rule = f"{c.label} ≥ {threshold:g} {c.unit}"
    active = db.scalar(select(m.Alert).where(m.Alert.channel_id == c.channel_id, m.Alert.status != "resolved").limit(1))
    when = r.event_time.astimezone(UTC).strftime("%H:%M:%S")

    if active:
        if active.severity == "warning" and severity == "critical":
            active.severity = "critical"
            active.threshold = threshold
            active.trigger_value = r.value
            active.rule = rule
            active.message = f"{c.label} critical"
            add_event(
                db, asset_id=c.asset_id, event_type="alert_raised", source_type="system", actor="Rule engine",
                summary=f"Escalated to critical: {c.label.lower()} {r.value:g} {c.unit} ≥ {threshold:g} {c.unit}",
                detail=f"Source: {c.source_id} · reading at {when} UTC", status="critical",
                correlation_id=active.correlation_id, ref=("alert", active.alert_id),
            )
            return True
        return False

    n = next_number(db, "alert")
    correlation_id = f"COR-{n}"
    alert = m.Alert(
        alert_id=f"ALT-{n}", asset_id=c.asset_id, channel_id=c.channel_id, severity=severity, rule=rule,
        message=f"{c.label} {'critical' if severity == 'critical' else 'high'}", trigger_value=r.value,
        threshold=threshold, unit=c.unit, event_time=r.event_time, status="open", correlation_id=correlation_id,
    )
    db.add(alert)
    add_event(
        db, asset_id=c.asset_id, event_type="threshold_crossed", source_type="sensor", actor=c.source_id,
        source_id=c.source_id, summary=f"{c.label} reading {r.value:g} {c.unit} crossed {threshold:g} {c.unit}",
        detail=f"Channel {c.channel_id} · quality {r.quality}", status="recorded", correlation_id=correlation_id,
        event_time=r.event_time, payload={"channel_id": c.channel_id, "value": r.value, "unit": c.unit},
    )
    add_event(
        db, asset_id=c.asset_id, event_type="alert_raised", source_type="system", actor="Rule engine",
        summary=f"{'Critical' if severity == 'critical' else 'Warning'}: {rule}",
        detail=f"Triggered by {r.value:g} {c.unit} from {c.source_id}", status="open",
        correlation_id=correlation_id, ref=("alert", alert.alert_id),
    )
    return True


# ---------------------------------------------------------------- alerts


def get_alert(db: Session, alert_id: str) -> m.Alert:
    a = db.get(m.Alert, alert_id, with_for_update=True)
    if a is None:
        raise HTTPException(404, "Alert not found")
    return a


def acknowledge_alert(db: Session, user: m.User, alert_id: str, comment: str) -> m.Alert:
    a = get_alert(db, alert_id)
    if a.status != "open":
        raise HTTPException(409, "Alert is not open")
    a.status = "acknowledged"
    a.acknowledged_by = user.name
    a.acknowledged_at = now()
    a.ack_comment = comment or None
    add_event(
        db, asset_id=a.asset_id, event_type="alert_acknowledged", source_type="human", actor=user.name,
        summary=f"Alert {a.alert_id} acknowledged", detail=comment or None, status="acknowledged",
        correlation_id=a.correlation_id, ref=("alert", a.alert_id),
    )
    return a


def resolve_alert(db: Session, user_name: str, a: m.Alert, note: str | None = None, system: bool = False) -> None:
    a.status = "resolved"
    a.resolved_by = user_name
    a.resolved_at = now()
    add_event(
        db, asset_id=a.asset_id, event_type="alert_resolved", source_type="system" if system else "human",
        actor=user_name, summary=f"Alert {a.alert_id} resolved", detail=note or None, status="resolved",
        correlation_id=a.correlation_id, ref=("alert", a.alert_id),
    )


# ---------------------------------------------------------------- reports


def create_report(db: Session, user: m.User, data: s.ReportIn) -> tuple[m.Report, bool]:
    """Idempotent on client_report_id: a re-sent offline submission returns the original."""
    existing = db.scalar(select(m.Report).where(m.Report.client_report_id == data.client_report_id))
    if existing:
        return existing, False
    zone_id = data.zone_id
    if data.asset_id:
        asset = db.get(m.Asset, data.asset_id)
        if asset is None:
            raise HTTPException(422, f"Unknown asset {data.asset_id}")
        zone_id = zone_id or asset.zone_id
    elif not zone_id:
        raise HTTPException(422, "A report needs an asset or a zone")
    n = next_number(db, "report")
    r = m.Report(
        report_id=f"RPT-{n}", client_report_id=data.client_report_id, asset_id=data.asset_id, zone_id=zone_id,
        type=data.type, severity=data.severity, title=data.title.strip(), description=data.description,
        observed_at=data.observed_at, received_at=now(), reporter=user.name, reporter_role=user.role,
        status="submitted", attachments=[a.model_dump() for a in data.attachments],
        correlation_id=active_correlation(db, data.asset_id) or f"COR-R{n}",
    )
    db.add(r)
    att = f" · {len(data.attachments)} attachment(s)" if data.attachments else ""
    add_event(
        db, asset_id=data.asset_id, event_type="inspection_recorded" if data.type == "inspection" else "report_submitted",
        source_type="human", actor=user.name, event_time=data.observed_at,
        summary=f"{'Inspection' if data.type == 'inspection' else 'Report'}: {r.title}",
        detail=f"{r.report_id} · severity {data.severity}{att}", status="submitted",
        correlation_id=r.correlation_id, ref=("report", r.report_id),
    )
    return r, True


def review_report(db: Session, user: m.User, report_id: str, data: s.ReviewIn) -> m.Report:
    require(user, "review_report")
    r = db.get(m.Report, report_id, with_for_update=True)
    if r is None:
        raise HTTPException(404, "Report not found")
    if r.status in ("resolved", "rejected"):
        raise HTTPException(409, f"Report is already {r.status}")
    db.add(m.Review(review_id=uid("rv"), report_id=r.report_id, reviewer=user.name, reviewer_role=user.role,
                    decision=data.decision, comment=data.comment, decided_at=now()))
    r.status = data.decision
    label = {
        "verified": "verified",
        "rejected": "rejected",
        "under_review": "set to under review — inspection requested",
        "action_required": "marked action required",
    }[data.decision]
    add_event(
        db, asset_id=r.asset_id, event_type="report_reviewed", source_type="human", actor=user.name,
        summary=f"{r.report_id} {label}", detail=data.comment, status=data.decision,
        correlation_id=r.correlation_id, ref=("report", r.report_id),
    )
    audit(db, user, "review", "report", r.report_id, decision=data.decision)
    db.flush()
    db.refresh(r)
    return r


# ---------------------------------------------------------------- work orders


def create_work_order(db: Session, user: m.User, data: s.WorkOrderIn) -> m.WorkOrder:
    if db.get(m.Asset, data.asset_id) is None:
        raise HTTPException(422, f"Unknown asset {data.asset_id}")
    if data.assignee:
        require(user, "assign_work")
        validate_assignee(db, data.assignee)
    report = db.get(m.Report, data.source_report_id) if data.source_report_id else None
    alert = db.get(m.Alert, data.source_alert_id) if data.source_alert_id else None
    n = next_number(db, "work_order")
    correlation_id = (
        (report.correlation_id if report else None)
        or (alert.correlation_id if alert else None)
        or active_correlation(db, data.asset_id)
        or f"COR-W{n}"
    )
    wo = m.WorkOrder(
        work_order_id=f"wo-{n}", number=f"WO-{n}", asset_id=data.asset_id, title=data.title.strip(),
        scope=data.scope.strip(), priority=data.priority, assignee=data.assignee, due_date=data.due_date,
        status="assigned" if data.assignee else "open", created_at=now(), created_by=user.name,
        source_report_id=data.source_report_id, source_alert_id=data.source_alert_id, correlation_id=correlation_id,
    )
    db.add(wo)
    if report and report.status != "resolved":
        report.status = "action_required"
    add_event(
        db, asset_id=wo.asset_id, event_type="work_order_created", source_type="human", actor=user.name,
        summary=f"{wo.number} created — {wo.title}",
        detail=f"Priority {wo.priority}" + (f" · assigned to {wo.assignee}" if wo.assignee else ""),
        status=wo.status, correlation_id=correlation_id, ref=("work_order", wo.work_order_id),
    )
    return wo


ALLOWED = {
    "open": {"assigned"},
    "assigned": {"in_progress", "assigned"},
    "in_progress": {"completed"},
    "completed": {"closed"},
    "closed": set(),
}


def update_work_order(db: Session, user: m.User, wo_id: str, patch: s.WorkOrderPatch) -> m.WorkOrder:
    wo = db.get(m.WorkOrder, wo_id, with_for_update=True)
    if wo is None:
        raise HTTPException(404, "Work order not found")
    if patch.assignee is not None:
        require(user, "assign_work")
        validate_assignee(db, patch.assignee)
        if wo.status not in ("open", "assigned"):
            raise HTTPException(409, "Only open or assigned work orders can be reassigned")
        wo.assignee = patch.assignee
        if wo.status == "open":
            wo.status = "assigned"
    if patch.status and patch.status != wo.status:
        if patch.status not in ALLOWED[wo.status]:
            raise HTTPException(409, f"Cannot move work order from {wo.status} to {patch.status}")
        if patch.status == "in_progress":
            require(user, "execute_work")
            require_own_work(user, wo)
        if patch.status == "closed":
            require(user, "close_work")
        if patch.status == "completed":
            raise HTTPException(409, "Use the completion endpoint to complete a work order")
        wo.status = patch.status
    closing = wo.status == "closed"
    add_event(
        db, asset_id=wo.asset_id, event_type="work_order_closed" if closing else "work_order_updated",
        source_type="human", actor=user.name,
        summary=f"{wo.number} closed" if closing else (
            f"{wo.number} started" if wo.status == "in_progress" else f"{wo.number} updated — {wo.status.replace('_', ' ')}"
        ),
        detail=f"Assignee: {patch.assignee}" if patch.assignee else None, status=wo.status,
        correlation_id=wo.correlation_id, ref=("work_order", wo.work_order_id),
    )
    audit(db, user, "update", "work_order", wo.work_order_id, status=wo.status, assignee=wo.assignee)
    return wo


def complete_work_order(db: Session, user: m.User, wo_id: str, data: s.CompletionIn) -> m.WorkOrder:
    require(user, "execute_work")
    wo = db.get(m.WorkOrder, wo_id, with_for_update=True)
    if wo is None:
        raise HTTPException(404, "Work order not found")
    require_own_work(user, wo)
    if wo.status != "in_progress":
        raise HTTPException(409, "Only in-progress work orders can be completed")
    wo.status = "completed"
    wo.completion = {**data.model_dump(), "completed_by": user.name, "completed_at": now().isoformat()}
    photos = f" · {len(data.attachments)} photo(s)" if data.attachments else ""
    add_event(
        db, asset_id=wo.asset_id, event_type="work_order_completed", source_type="human", actor=user.name,
        summary=f"{wo.number} completed — {data.action_taken[:80]}",
        detail=f"Result: {data.result.replace('_', ' ')} · {data.labour_hours:g} h labour{photos}",
        status="completed", correlation_id=wo.correlation_id, ref=("work_order", wo.work_order_id),
    )
    if data.result == "resolved":
        # Linked records close out; the original report and alert remain in history.
        for r in db.scalars(select(m.Report).where(
            (m.Report.report_id == wo.source_report_id)
            | ((m.Report.correlation_id == wo.correlation_id) & (m.Report.status == "action_required"))
        )):
            r.status = "resolved"
        for a in db.scalars(select(m.Alert).where(m.Alert.asset_id == wo.asset_id, m.Alert.status != "resolved")):
            resolve_alert(db, user.name, a, f"Resolved by {wo.number}")
        if wo.asset_id == "SOL-INV-001":
            sim = get_sim(db)
            if sim.overheat:
                set_sim(db, s.SimPatch(overheat=False))
    return wo


# ---------------------------------------------------------------- simulator settings


def get_sim(db: Session) -> s.SimState:
    row = db.get(m.Setting, "sim")
    return s.SimState(**(row.value if row else {}))


def set_sim(db: Session, patch: s.SimPatch) -> s.SimState:
    cur = get_sim(db)
    new = cur.model_copy(update={k: v for k, v in patch.model_dump().items() if v is not None})
    row = db.get(m.Setting, "sim")
    if row is None:
        db.add(m.Setting(key="sim", value=new.model_dump()))
    else:
        row.value = new.model_dump()
    return new


def notify(*keys: str) -> None:
    hub.invalidate(*keys)
