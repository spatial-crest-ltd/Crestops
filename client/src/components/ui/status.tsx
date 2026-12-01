import {
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
  CircleSlash,
  Clock,
  Eye,
  OctagonAlert,
  Radio,
  ShieldCheck,
  Wrench,
  XCircle,
} from "lucide-react";
import type { Freshness } from "@/lib/freshness";
import type {
  AlertSeverity,
  AlertStatus,
  Condition,
  Priority,
  ReportSeverity,
  ReportStatus,
  WorkOrderStatus,
} from "@/types/api";
import type { VisualState } from "@/stores/viewer";
import { Badge, type Tone } from "./badge";

const I = "h-3.5 w-3.5";

export const conditionMeta: Record<Condition | VisualState, { label: string; tone: Tone; icon: React.ReactNode }> = {
  normal: { label: "Normal", tone: "ok", icon: <CheckCircle2 className={I} /> },
  warning: { label: "Warning", tone: "warn", icon: <AlertTriangle className={I} /> },
  alarm: { label: "Alarm", tone: "alarm", icon: <OctagonAlert className={I} /> },
  maintenance: { label: "Maintenance", tone: "info", icon: <Wrench className={I} /> },
  stale: { label: "Stale data", tone: "stale", icon: <Clock className={I} /> },
  offline: { label: "Offline", tone: "stale", icon: <CircleSlash className={I} /> },
  unmanaged: { label: "Not managed", tone: "neutral", icon: <CircleDashed className={I} /> },
};

export function ConditionBadge({ condition }: { condition: Condition | VisualState }) {
  const m = conditionMeta[condition];
  return (
    <Badge tone={m.tone} icon={m.icon}>
      {m.label}
    </Badge>
  );
}

const freshMeta: Record<Freshness, { label: string; tone: Tone }> = {
  live: { label: "Live", tone: "ok" },
  stale: { label: "Stale", tone: "warn" },
  offline: { label: "Offline", tone: "stale" },
  no_data: { label: "No data", tone: "stale" },
};

export function FreshnessBadge({ freshness, compact }: { freshness: Freshness; compact?: boolean }) {
  const m = freshMeta[freshness];
  return (
    <Badge tone={m.tone} dot pulse={freshness === "live"} className={compact ? "h-5 px-2 text-[10px]" : undefined}>
      {m.label.toUpperCase()}
    </Badge>
  );
}

const reportMeta: Record<ReportStatus, { label: string; tone: Tone; icon: React.ReactNode }> = {
  submitted: { label: "Submitted · unverified", tone: "info", icon: <Radio className={I} /> },
  under_review: { label: "Under review", tone: "warn", icon: <Eye className={I} /> },
  verified: { label: "Verified", tone: "ok", icon: <ShieldCheck className={I} /> },
  rejected: { label: "Rejected", tone: "stale", icon: <XCircle className={I} /> },
  action_required: { label: "Action required", tone: "alarm", icon: <Wrench className={I} /> },
  resolved: { label: "Resolved", tone: "brand", icon: <CheckCircle2 className={I} /> },
};

export function ReportStatusBadge({ status }: { status: ReportStatus }) {
  const m = reportMeta[status];
  return (
    <Badge tone={m.tone} icon={m.icon}>
      {m.label}
    </Badge>
  );
}

const woMeta: Record<WorkOrderStatus, { label: string; tone: Tone }> = {
  open: { label: "Open", tone: "neutral" },
  assigned: { label: "Assigned", tone: "info" },
  in_progress: { label: "In progress", tone: "warn" },
  completed: { label: "Completed", tone: "ok" },
  closed: { label: "Closed", tone: "brand" },
};

export function WorkOrderStatusBadge({ status }: { status: WorkOrderStatus }) {
  const m = woMeta[status];
  return (
    <Badge tone={m.tone} dot>
      {m.label}
    </Badge>
  );
}

export function AlertStatusBadge({ status }: { status: AlertStatus }) {
  const m = {
    open: { label: "Open", tone: "alarm" as Tone },
    acknowledged: { label: "Acknowledged", tone: "warn" as Tone },
    resolved: { label: "Resolved", tone: "ok" as Tone },
  }[status];
  return (
    <Badge tone={m.tone} dot pulse={status === "open"}>
      {m.label}
    </Badge>
  );
}

export function SeverityBadge({ severity }: { severity: AlertSeverity | ReportSeverity }) {
  const m: Record<AlertSeverity | ReportSeverity, { tone: Tone; icon: React.ReactNode }> = {
    critical: { tone: "alarm", icon: <OctagonAlert className={I} /> },
    warning: { tone: "warn", icon: <AlertTriangle className={I} /> },
    high: { tone: "alarm", icon: <AlertTriangle className={I} /> },
    medium: { tone: "warn", icon: <AlertTriangle className={I} /> },
    low: { tone: "neutral", icon: <AlertTriangle className={I} /> },
  };
  return (
    <Badge tone={m[severity].tone} icon={m[severity].icon}>
      {severity[0].toUpperCase() + severity.slice(1)}
    </Badge>
  );
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  const tone: Record<Priority, Tone> = { urgent: "alarm", high: "warn", medium: "info", low: "neutral" };
  return <Badge tone={tone[priority]}>{priority[0].toUpperCase() + priority.slice(1)}</Badge>;
}
