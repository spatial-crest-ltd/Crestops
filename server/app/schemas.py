"""API DTOs. Field names match client/src/types/api.ts exactly."""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

Role = Literal["operator", "supervisor", "technician"]


class Out(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class UserOut(Out):
    user_id: str
    name: str
    role: Role
    organisation: str


class ZoneOut(Out):
    zone_id: str
    name: str


class FacilityOut(Out):
    facility_id: str
    name: str
    kind: str
    location: str
    capacity: str
    synthetic: bool
    zones: list[ZoneOut]


class ModelRevisionOut(Out):
    model_id: str
    revision_id: str
    revision: str
    name: str
    schema_: str = Field(serialization_alias="schema", validation_alias="schema")
    source: str
    file_hash: str
    uploaded_at: datetime
    uploaded_by: str
    status: str
    element_count: int
    issues: list[str]
    published: bool
    has_geometry: bool = False


class IfcElementOut(Out):
    global_id: str
    ifc_class: str
    predefined_type: str | None = None
    name: str
    category: str
    zone_id: str | None = None
    asset_id: str | None = None
    properties: dict[str, dict[str, Any]]


class AssetOut(Out):
    asset_id: str
    tag: str
    name: str
    asset_type: str
    zone_id: str
    criticality: str
    global_id: str
    model_id: str
    revision_id: str
    external_id: str | None = None
    manufacturer: str | None = None
    model_number: str | None = None
    commissioned_at: datetime | None = None


class ChannelOut(Out):
    channel_id: str
    asset_id: str
    key: str
    label: str
    unit: str
    expected_interval_s: float
    decimals: int
    warn_high: float | None = None
    alarm_high: float | None = None
    warn_low: float | None = None
    range: tuple[float, float]
    source_id: str


class ReadingOut(Out):
    channel_id: str
    asset_id: str
    value: float
    unit: str
    event_time: datetime
    received_at: datetime
    quality: str
    source_id: str


class ReadingIn(BaseModel):
    channel_id: str
    value: float
    unit: str | None = None
    event_time: datetime | None = None
    source_id: str | None = None


class AssetStateOut(BaseModel):
    asset_id: str
    condition: Literal["normal", "warning", "alarm", "maintenance"]
    open_alerts: int
    open_reports: int
    open_work_orders: int
    updated_at: datetime


class AlertOut(Out):
    alert_id: str
    asset_id: str
    channel_id: str
    severity: str
    rule: str
    message: str
    trigger_value: float
    threshold: float
    unit: str
    event_time: datetime
    status: str
    acknowledged_by: str | None = None
    acknowledged_at: datetime | None = None
    ack_comment: str | None = None
    resolved_by: str | None = None
    resolved_at: datetime | None = None
    correlation_id: str


class CommentIn(BaseModel):
    comment: str = ""


class AttachmentOut(BaseModel):
    attachment_id: str
    file_name: str
    content_type: str
    size: int
    url: str


class ReviewOut(Out):
    review_id: str
    reviewer: str
    reviewer_role: str
    decision: str
    comment: str
    decided_at: datetime


class ReportOut(Out):
    report_id: str
    client_report_id: str
    asset_id: str | None
    zone_id: str | None = None
    type: str
    severity: str
    title: str
    description: str
    observed_at: datetime
    received_at: datetime
    reporter: str
    reporter_role: str
    status: str
    attachments: list[AttachmentOut]
    reviews: list[ReviewOut]
    correlation_id: str


ReportType = Literal["observation", "fault", "inspection", "incident", "maintenance", "handover"]
Severity = Literal["low", "medium", "high", "critical"]


class ReportIn(BaseModel):
    client_report_id: str = Field(min_length=4, max_length=80)
    asset_id: str | None = None
    zone_id: str | None = None
    type: ReportType
    severity: Severity
    title: str = Field(min_length=3, max_length=200)
    description: str = ""
    observed_at: datetime
    attachments: list[AttachmentOut] = []


class ReviewIn(BaseModel):
    decision: Literal["verified", "rejected", "under_review", "action_required"]
    comment: str = Field(min_length=1)


class CompletionOut(BaseModel):
    action_taken: str
    parts_used: str
    labour_hours: float
    result: Literal["resolved", "partially_resolved", "not_resolved"]
    completed_by: str
    completed_at: datetime
    attachments: list[AttachmentOut]


class WorkOrderOut(Out):
    work_order_id: str
    number: str
    asset_id: str
    title: str
    scope: str
    priority: str
    assignee: str | None = None
    due_date: datetime
    status: str
    created_at: datetime
    created_by: str
    source_report_id: str | None = None
    source_alert_id: str | None = None
    completion: CompletionOut | None = None
    correlation_id: str


class WorkOrderIn(BaseModel):
    asset_id: str
    title: str = Field(min_length=3)
    scope: str = Field(min_length=3)
    priority: Literal["low", "medium", "high", "urgent"]
    assignee: str | None = None
    due_date: datetime
    source_report_id: str | None = None
    source_alert_id: str | None = None


class WorkOrderPatch(BaseModel):
    status: Literal["open", "assigned", "in_progress", "completed", "closed"] | None = None
    assignee: str | None = None


class CompletionIn(BaseModel):
    action_taken: str = Field(min_length=3)
    parts_used: str = ""
    labour_hours: float = Field(ge=0, le=500)
    result: Literal["resolved", "partially_resolved", "not_resolved"]
    attachments: list[AttachmentOut] = []


class RefOut(BaseModel):
    kind: Literal["alert", "report", "work_order"]
    id: str


class TimelineEventOut(BaseModel):
    event_id: str
    asset_id: str | None
    event_type: str
    source_type: str
    actor: str
    event_time: datetime
    received_at: datetime
    summary: str
    detail: str | None = None
    status: str | None = None
    correlation_id: str | None = None
    ref: RefOut | None = None


class SimState(BaseModel):
    paused: bool = False
    overheat: bool = False


class SimPatch(BaseModel):
    paused: bool | None = None
    overheat: bool | None = None
