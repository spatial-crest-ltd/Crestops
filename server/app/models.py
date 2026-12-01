"""Relational schema. Records are append-only or correction-controlled; current state is derived."""

from datetime import datetime
from typing import Any

from geoalchemy2 import Geometry
from sqlalchemy import (
    BigInteger,
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base

TS = DateTime(timezone=True)


class Organisation(Base):
    __tablename__ = "organisations"
    organisation_id: Mapped[str] = mapped_column(String, primary_key=True)
    name: Mapped[str]


class Facility(Base):
    __tablename__ = "facilities"
    facility_id: Mapped[str] = mapped_column(String, primary_key=True)
    organisation_id: Mapped[str] = mapped_column(ForeignKey("organisations.organisation_id"))
    name: Mapped[str]
    kind: Mapped[str]
    location_label: Mapped[str]
    capacity: Mapped[str]
    synthetic: Mapped[bool] = mapped_column(Boolean, default=True)
    location: Mapped[Any] = mapped_column(Geometry("POINT", srid=4326), nullable=True)
    zones: Mapped[list["Zone"]] = relationship(order_by="Zone.sort")


class Zone(Base):
    __tablename__ = "zones"
    zone_id: Mapped[str] = mapped_column(String, primary_key=True)
    facility_id: Mapped[str] = mapped_column(ForeignKey("facilities.facility_id"))
    name: Mapped[str]
    sort: Mapped[int] = mapped_column(Integer, default=0)


class User(Base):
    __tablename__ = "users"
    user_id: Mapped[str] = mapped_column(String, primary_key=True)
    organisation_id: Mapped[str] = mapped_column(ForeignKey("organisations.organisation_id"))
    name: Mapped[str]
    role: Mapped[str]  # proprietor | supervisor | operator | technician
    email: Mapped[str | None] = mapped_column(String, unique=True)
    password_hash: Mapped[str | None]
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    must_change_password: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime | None] = mapped_column(TS)
    last_login_at: Mapped[datetime | None] = mapped_column(TS)


class UserSession(Base):
    """Server-side session; the browser only holds an opaque token (hash stored here). Revocable."""

    __tablename__ = "sessions"
    token_hash: Mapped[str] = mapped_column(String, primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.user_id", ondelete="CASCADE"), index=True)
    created_at: Mapped[datetime] = mapped_column(TS)
    expires_at: Mapped[datetime] = mapped_column(TS)
    last_seen_at: Mapped[datetime] = mapped_column(TS)
    user_agent: Mapped[str | None]


class ModelRevision(Base):
    __tablename__ = "model_revisions"
    revision_id: Mapped[str] = mapped_column(String, primary_key=True)
    model_id: Mapped[str] = mapped_column(String, index=True)
    facility_id: Mapped[str] = mapped_column(ForeignKey("facilities.facility_id"))
    revision: Mapped[str]
    name: Mapped[str]
    schema: Mapped[str]
    source: Mapped[str]
    file_path: Mapped[str | None]
    geometry_path: Mapped[str | None]
    file_hash: Mapped[str]
    uploaded_at: Mapped[datetime] = mapped_column(TS)
    uploaded_by: Mapped[str]
    status: Mapped[str]  # processing | ready | failed
    element_count: Mapped[int] = mapped_column(Integer, default=0)
    issues: Mapped[list[str]] = mapped_column(JSONB, default=list)
    published: Mapped[bool] = mapped_column(Boolean, default=False)


class IfcElement(Base):
    __tablename__ = "ifc_elements"
    __table_args__ = (UniqueConstraint("revision_id", "global_id"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    revision_id: Mapped[str] = mapped_column(ForeignKey("model_revisions.revision_id", ondelete="CASCADE"), index=True)
    global_id: Mapped[str] = mapped_column(String(22), index=True)
    ifc_class: Mapped[str]
    predefined_type: Mapped[str | None]
    name: Mapped[str]
    category: Mapped[str]  # asset | spatial | system | component | representation
    zone_id: Mapped[str | None]
    properties: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)


class Asset(Base):
    """Persistent operational identity. Mapped to an IFC element by GlobalId (asset ↔ model mapping)."""

    __tablename__ = "assets"
    asset_id: Mapped[str] = mapped_column(String, primary_key=True)
    facility_id: Mapped[str] = mapped_column(ForeignKey("facilities.facility_id"))
    tag: Mapped[str]
    name: Mapped[str]
    asset_type: Mapped[str]
    zone_id: Mapped[str]
    criticality: Mapped[str]
    global_id: Mapped[str] = mapped_column(String(22), unique=True)
    model_id: Mapped[str]
    revision_id: Mapped[str]
    external_id: Mapped[str | None]
    manufacturer: Mapped[str | None]
    model_number: Mapped[str | None]
    commissioned_at: Mapped[datetime | None] = mapped_column(TS)
    mapped_by: Mapped[str | None]
    mapped_at: Mapped[datetime | None] = mapped_column(TS)


class Channel(Base):
    """Sensor/channel definition: unit-aware, with thresholds and expected reporting interval."""

    __tablename__ = "channels"
    channel_id: Mapped[str] = mapped_column(String, primary_key=True)
    asset_id: Mapped[str] = mapped_column(ForeignKey("assets.asset_id"), index=True)
    key: Mapped[str]
    label: Mapped[str]
    unit: Mapped[str]
    expected_interval_s: Mapped[float]
    decimals: Mapped[int]
    warn_high: Mapped[float | None]
    alarm_high: Mapped[float | None]
    warn_low: Mapped[float | None]
    range_min: Mapped[float]
    range_max: Mapped[float]
    source_id: Mapped[str]
    sort: Mapped[int] = mapped_column(Integer, default=0)


class Reading(Base):
    """Raw telemetry. Immutable; never overwritten."""

    __tablename__ = "readings"
    __table_args__ = (Index("ix_readings_channel_received", "channel_id", "received_at"),)
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    channel_id: Mapped[str] = mapped_column(ForeignKey("channels.channel_id"))
    asset_id: Mapped[str]
    value: Mapped[float] = mapped_column(Float)
    unit: Mapped[str]
    event_time: Mapped[datetime] = mapped_column(TS)
    received_at: Mapped[datetime] = mapped_column(TS)
    quality: Mapped[str]
    source_id: Mapped[str]


class Alert(Base):
    __tablename__ = "alerts"
    alert_id: Mapped[str] = mapped_column(String, primary_key=True)
    asset_id: Mapped[str] = mapped_column(ForeignKey("assets.asset_id"), index=True)
    channel_id: Mapped[str]
    severity: Mapped[str]
    rule: Mapped[str]
    message: Mapped[str]
    trigger_value: Mapped[float]
    threshold: Mapped[float]
    unit: Mapped[str]
    event_time: Mapped[datetime] = mapped_column(TS)
    status: Mapped[str]  # open | acknowledged | resolved
    acknowledged_by: Mapped[str | None]
    acknowledged_at: Mapped[datetime | None] = mapped_column(TS)
    ack_comment: Mapped[str | None]
    resolved_by: Mapped[str | None]
    resolved_at: Mapped[datetime | None] = mapped_column(TS)
    correlation_id: Mapped[str]


class Report(Base):
    """Human report. The original submission is never edited; reviews are separate records."""

    __tablename__ = "reports"
    report_id: Mapped[str] = mapped_column(String, primary_key=True)
    client_report_id: Mapped[str] = mapped_column(String, unique=True)  # idempotency key
    asset_id: Mapped[str | None] = mapped_column(ForeignKey("assets.asset_id"), index=True)
    zone_id: Mapped[str | None]
    type: Mapped[str]
    severity: Mapped[str]
    title: Mapped[str]
    description: Mapped[str] = mapped_column(Text)
    observed_at: Mapped[datetime] = mapped_column(TS)
    received_at: Mapped[datetime] = mapped_column(TS)
    reporter: Mapped[str]
    reporter_role: Mapped[str]
    status: Mapped[str]
    attachments: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, default=list)
    correlation_id: Mapped[str]
    reviews: Mapped[list["Review"]] = relationship(order_by="Review.decided_at", lazy="selectin")


class Review(Base):
    __tablename__ = "reviews"
    review_id: Mapped[str] = mapped_column(String, primary_key=True)
    report_id: Mapped[str] = mapped_column(ForeignKey("reports.report_id"), index=True)
    reviewer: Mapped[str]
    reviewer_role: Mapped[str]
    decision: Mapped[str]
    comment: Mapped[str] = mapped_column(Text)
    decided_at: Mapped[datetime] = mapped_column(TS)


class WorkOrder(Base):
    __tablename__ = "work_orders"
    work_order_id: Mapped[str] = mapped_column(String, primary_key=True)
    number: Mapped[str] = mapped_column(String, unique=True)
    asset_id: Mapped[str] = mapped_column(ForeignKey("assets.asset_id"), index=True)
    title: Mapped[str]
    scope: Mapped[str] = mapped_column(Text)
    priority: Mapped[str]
    assignee: Mapped[str | None]
    due_date: Mapped[datetime] = mapped_column(TS)
    status: Mapped[str]
    created_at: Mapped[datetime] = mapped_column(TS)
    created_by: Mapped[str]
    source_report_id: Mapped[str | None]
    source_alert_id: Mapped[str | None]
    completion: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    correlation_id: Mapped[str]


class Event(Base):
    """Durable event log — the envelope from the brief (§7.2). The timeline reads from here."""

    __tablename__ = "events"
    __table_args__ = (Index("ix_events_asset_time", "asset_id", "event_time"),)
    event_id: Mapped[str] = mapped_column(String, primary_key=True)
    organisation_id: Mapped[str]
    facility_id: Mapped[str]
    asset_id: Mapped[str | None]
    source_type: Mapped[str]  # sensor | human | system
    source_id: Mapped[str]
    event_type: Mapped[str]
    event_time: Mapped[datetime] = mapped_column(TS, index=True)
    received_at: Mapped[datetime] = mapped_column(TS)
    actor: Mapped[str]
    summary: Mapped[str]
    detail: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str | None]
    validation_status: Mapped[str] = mapped_column(String, default="valid")
    correlation_id: Mapped[str | None] = mapped_column(String, index=True)
    ref_kind: Mapped[str | None]
    ref_id: Mapped[str | None]
    payload: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)


class AuditLog(Base):
    __tablename__ = "audit_log"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    at: Mapped[datetime] = mapped_column(TS)
    actor: Mapped[str]
    role: Mapped[str]
    action: Mapped[str]
    entity: Mapped[str]
    entity_id: Mapped[str]
    detail: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)


class Setting(Base):
    __tablename__ = "settings"
    key: Mapped[str] = mapped_column(String, primary_key=True)
    value: Mapped[Any] = mapped_column(JSONB)


class Counter(Base):
    """Human-friendly sequential numbers (RPT-2048, WO-1043, ALT-3008)."""

    __tablename__ = "counters"
    name: Mapped[str] = mapped_column(String, primary_key=True)
    value: Mapped[int] = mapped_column(Integer)
