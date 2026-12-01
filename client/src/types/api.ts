// DTOs shared with the backend. Keep in sync with server schemas (docs/BACKEND.md).

export type ISODate = string;

export type Role = "proprietor" | "supervisor" | "operator" | "technician";

export interface User {
  user_id: string;
  name: string;
  role: Role;
  organisation: string;
  /** Present on /auth/me and the team list only. */
  email?: string | null;
  active?: boolean;
  must_change_password?: boolean;
  last_login_at?: ISODate | null;
}

export interface NewTeamMember {
  name: string;
  email: string;
  role: Role;
}

export interface TempPassword {
  user: User;
  temporary_password: string;
}

export interface Facility {
  facility_id: string;
  name: string;
  kind: string;
  location: string;
  capacity: string;
  synthetic: boolean;
  zones: Zone[];
}

export interface Zone {
  zone_id: string;
  name: string;
}

export interface ModelRevision {
  model_id: string;
  revision_id: string;
  revision: string;
  name: string;
  schema: "IFC4" | "IFC4X3";
  source: string;
  file_hash: string;
  uploaded_at: ISODate;
  uploaded_by: string;
  status: "processing" | "ready" | "failed";
  element_count: number;
  issues: string[];
  published?: boolean;
  has_geometry?: boolean;
}

/** One IFC element as delivered by the ingestion pipeline. */
export interface IfcElement {
  global_id: string;
  ifc_class: string;
  predefined_type?: string;
  name: string;
  /** physical asset, spatial container, system, component, or representational only */
  category: "asset" | "spatial" | "system" | "component" | "representation";
  zone_id?: string;
  asset_id: string | null;
  properties: Record<string, Record<string, string | number>>;
}

export type Criticality = "high" | "medium" | "low";

export interface Asset {
  asset_id: string;
  tag: string;
  name: string;
  asset_type: string;
  zone_id: string;
  criticality: Criticality;
  global_id: string;
  model_id: string;
  revision_id: string;
  external_id?: string;
  manufacturer?: string;
  model_number?: string;
  commissioned_at?: ISODate;
}

export interface Channel {
  channel_id: string;
  asset_id: string;
  key: string;
  label: string;
  unit: string;
  /** expected reporting interval in seconds — drives freshness */
  expected_interval_s: number;
  decimals: number;
  warn_high?: number;
  alarm_high?: number;
  warn_low?: number;
  range: [number, number];
  source_id: string;
}

export type ReadingQuality = "good" | "suspect" | "bad";

export interface Reading {
  channel_id: string;
  asset_id: string;
  value: number;
  unit: string;
  event_time: ISODate;
  received_at: ISODate;
  quality: ReadingQuality;
  source_id: string;
}

export type Condition = "normal" | "warning" | "alarm" | "maintenance";

export interface AssetState {
  asset_id: string;
  condition: Condition;
  open_alerts: number;
  open_reports: number;
  open_work_orders: number;
  updated_at: ISODate;
}

export type AlertSeverity = "warning" | "critical";
export type AlertStatus = "open" | "acknowledged" | "resolved";

export interface Alert {
  alert_id: string;
  asset_id: string;
  channel_id: string;
  severity: AlertSeverity;
  rule: string;
  message: string;
  trigger_value: number;
  threshold: number;
  unit: string;
  event_time: ISODate;
  status: AlertStatus;
  acknowledged_by?: string;
  acknowledged_at?: ISODate;
  ack_comment?: string;
  resolved_by?: string;
  resolved_at?: ISODate;
  correlation_id: string;
}

export type ReportType =
  | "observation"
  | "fault"
  | "inspection"
  | "incident"
  | "maintenance"
  | "handover";

export type ReportSeverity = "low" | "medium" | "high" | "critical";

export type ReportStatus =
  | "submitted"
  | "under_review"
  | "verified"
  | "rejected"
  | "action_required"
  | "resolved";

export interface Attachment {
  attachment_id: string;
  file_name: string;
  content_type: string;
  size: number;
  /** object URL or server URL */
  url: string;
}

export type ReviewDecision = "verified" | "rejected" | "under_review" | "action_required";

export interface Review {
  review_id: string;
  reviewer: string;
  reviewer_role: Role;
  decision: ReviewDecision;
  comment: string;
  decided_at: ISODate;
}

export interface Report {
  report_id: string;
  client_report_id: string;
  asset_id: string | null;
  zone_id?: string;
  type: ReportType;
  severity: ReportSeverity;
  title: string;
  description: string;
  observed_at: ISODate;
  received_at: ISODate;
  reporter: string;
  reporter_role: Role;
  status: ReportStatus;
  attachments: Attachment[];
  reviews: Review[];
  correlation_id: string;
}

export type WorkOrderStatus = "open" | "assigned" | "in_progress" | "completed" | "closed";
export type Priority = "low" | "medium" | "high" | "urgent";

export interface WorkOrderCompletion {
  action_taken: string;
  parts_used: string;
  labour_hours: number;
  result: "resolved" | "partially_resolved" | "not_resolved";
  completed_by: string;
  completed_at: ISODate;
  attachments: Attachment[];
}

export interface WorkOrder {
  work_order_id: string;
  number: string;
  asset_id: string;
  title: string;
  scope: string;
  priority: Priority;
  assignee: string | null;
  due_date: ISODate;
  status: WorkOrderStatus;
  created_at: ISODate;
  created_by: string;
  source_report_id?: string;
  source_alert_id?: string;
  completion?: WorkOrderCompletion;
  correlation_id: string;
}

export type SourceType = "sensor" | "human" | "system";

export type EventType =
  | "threshold_crossed"
  | "alert_raised"
  | "alert_acknowledged"
  | "alert_resolved"
  | "report_submitted"
  | "report_reviewed"
  | "inspection_recorded"
  | "work_order_created"
  | "work_order_updated"
  | "work_order_completed"
  | "work_order_closed"
  | "asset_registered"
  | "model_published";

export interface TimelineEvent {
  event_id: string;
  asset_id: string | null;
  event_type: EventType;
  source_type: SourceType;
  actor: string;
  event_time: ISODate;
  received_at: ISODate;
  summary: string;
  detail?: string;
  status?: string;
  correlation_id?: string;
  ref?: { kind: "alert" | "report" | "work_order"; id: string };
}

// ---- Live stream messages (WebSocket) ----

export type LiveMessage =
  | { type: "reading"; reading: Reading }
  | { type: "invalidate"; keys: QueryKeyRoot[] };

export type QueryKeyRoot =
  | "assets"
  | "asset-state"
  | "alerts"
  | "reports"
  | "work-orders"
  | "events"
  | "models"
  | "elements";

// ---- Request payloads ----

export interface NewReport {
  client_report_id: string;
  asset_id: string | null;
  zone_id?: string;
  type: ReportType;
  severity: ReportSeverity;
  title: string;
  description: string;
  observed_at: ISODate;
  attachments: Attachment[];
}

export interface NewWorkOrder {
  asset_id: string;
  title: string;
  scope: string;
  priority: Priority;
  assignee: string | null;
  due_date: ISODate;
  source_report_id?: string;
  source_alert_id?: string;
}
