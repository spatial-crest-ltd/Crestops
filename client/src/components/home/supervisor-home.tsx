"use client";

import { Bell, CheckCircle2, ClipboardCheck, ShieldCheck, Users, Wrench } from "lucide-react";
import { PageContainer } from "@/components/shell/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { Avatar } from "@/components/ui/misc";
import { StatTile } from "@/components/ui/stat";
import { AlertStatusBadge, ReportStatusBadge, SeverityBadge, WorkOrderStatusBadge } from "@/components/ui/status";
import { useNow } from "@/lib/hooks";
import { useAlerts, useAssetMap, useReports, useUsers, useWorkOrders } from "@/lib/queries";
import { ago } from "@/lib/utils";
import { ASSIGNABLE_ROLES, ROLE_LABEL } from "@/stores/session";
import { EmptyRow, HomeHeader, ListCard, RowLink } from "./home-kit";

/** Decisions waiting on a supervisor: reviews, approvals, workload balance. */
export function SupervisorHome() {
  const now = useNow();
  const assets = useAssetMap();
  const { data: reports = [] } = useReports();
  const { data: wos = [] } = useWorkOrders();
  const { data: alerts = [] } = useAlerts();
  const { data: users = [] } = useUsers();

  const queue = reports.filter((r) => r.status === "submitted" || r.status === "under_review");
  const awaitingClose = wos.filter((w) => w.status === "completed");
  const activeAlerts = alerts.filter((a) => a.status !== "resolved");
  const openWos = wos.filter((w) => !["completed", "closed"].includes(w.status));
  const workload = users
    .filter((u) => ASSIGNABLE_ROLES.includes(u.role))
    .map((u) => ({
      user: u,
      assigned: openWos.filter((w) => w.assignee === u.name && w.status === "assigned").length,
      inProgress: openWos.filter((w) => w.assignee === u.name && w.status === "in_progress").length,
    }))
    .sort((a, b) => b.assigned + b.inProgress - (a.assigned + a.inProgress));
  const maxLoad = Math.max(1, ...workload.map((w) => w.assigned + w.inProgress));

  return (
    <PageContainer>
      <HomeHeader
        subtitle="Decisions waiting on you: verify field reports, approve completed work and balance the team's load."
        actions={
          <>
            <ButtonLink href="/overview" variant="primary">
              Executive overview
            </ButtonLink>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatTile label="Reports to review" value={queue.length} icon={<ClipboardCheck className="h-4 w-4" />} tone={queue.length ? "warn" : "ok"} foot="Submitted or under review" />
        <StatTile label="Work awaiting approval" value={awaitingClose.length} icon={<ShieldCheck className="h-4 w-4" />} tone={awaitingClose.length ? "info" : "ok"} foot="Completed, not closed" />
        <StatTile label="Active alerts" value={activeAlerts.length} icon={<Bell className="h-4 w-4" />} tone={activeAlerts.some((a) => a.severity === "critical") ? "alarm" : activeAlerts.length ? "warn" : "ok"} foot={`${activeAlerts.filter((a) => a.status === "open").length} unacknowledged`} />
        <StatTile label="Open work orders" value={openWos.length} icon={<Wrench className="h-4 w-4" />} tone="info" foot={`${openWos.filter((w) => w.status === "open").length} unassigned`} />
      </div>

      <div className="mt-4 grid gap-4 sm:mt-6 sm:gap-6 xl:grid-cols-2">
        <ListCard title="Review queue" subtitle="Unverified field reports — not confirmed faults" icon={<ClipboardCheck className="h-4 w-4" />} href="/reports" count={queue.length}>
          {queue.length === 0 ? (
            <EmptyRow icon={<CheckCircle2 className="h-4 w-4" />} text="Review queue is clear." />
          ) : (
            <ul className="divide-y divide-line">
              {queue.map((r) => (
                <li key={r.report_id}>
                  <RowLink href={`/reports?open=${r.report_id}`}>
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-semibold text-ink">{r.title}</span>
                      <span className="block text-[11px] text-muted">
                        {r.reporter} · {r.asset_id ? assets.get(r.asset_id)?.tag : "zone report"} · {ago(r.received_at, now)}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <SeverityBadge severity={r.severity} />
                      <ReportStatusBadge status={r.status} />
                    </span>
                  </RowLink>
                </li>
              ))}
            </ul>
          )}
        </ListCard>

        <ListCard title="Awaiting your approval" subtitle="Completed work to verify and close" icon={<ShieldCheck className="h-4 w-4" />} href="/maintenance" count={awaitingClose.length}>
          {awaitingClose.length === 0 ? (
            <EmptyRow icon={<CheckCircle2 className="h-4 w-4" />} text="Nothing waiting for approval." />
          ) : (
            <ul className="divide-y divide-line">
              {awaitingClose.map((w) => (
                <li key={w.work_order_id}>
                  <RowLink href={`/maintenance?open=${w.work_order_id}`}>
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-semibold text-ink">{w.title}</span>
                      <span className="block text-[11px] text-muted">
                        {w.number} · completed by {w.completion?.completed_by} · {w.completion ? ago(w.completion.completed_at, now) : ""}
                      </span>
                    </span>
                    <WorkOrderStatusBadge status={w.status} />
                  </RowLink>
                </li>
              ))}
            </ul>
          )}
        </ListCard>

        <ListCard title="Team workload" subtitle="Open jobs per technician and supervisor" icon={<Users className="h-4 w-4" />} href="/maintenance">
          <ul className="space-y-3">
            {workload.map(({ user, assigned, inProgress }) => (
              <li key={user.user_id} className="flex items-center gap-3">
                <Avatar name={user.name} className="h-8 w-8 text-[10px]" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="truncate text-[13px] font-medium text-ink">
                      {user.name} <span className="font-normal text-subtle">· {ROLE_LABEL[user.role]}</span>
                    </p>
                    <p className="shrink-0 text-[11.5px] text-muted tabular">
                      {inProgress} in progress · {assigned} assigned
                    </p>
                  </div>
                  <div className="mt-1.5 flex h-2 gap-[2px] overflow-hidden rounded-full bg-surface-3">
                    <span className="rounded-full bg-warn" style={{ width: `${(inProgress / maxLoad) * 100}%` }} />
                    <span className="rounded-full bg-info" style={{ width: `${(assigned / maxLoad) * 100}%` }} />
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-4 flex items-center gap-4 text-[11px] text-muted">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-warn" /> In progress
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-info" /> Assigned
            </span>
          </p>
        </ListCard>

        <ListCard title="Active alerts" subtitle="Across the facility" icon={<Bell className="h-4 w-4" />} href="/alerts" count={activeAlerts.length}>
          {activeAlerts.length === 0 ? (
            <EmptyRow icon={<CheckCircle2 className="h-4 w-4" />} text="No active alerts." />
          ) : (
            <ul className="divide-y divide-line">
              {activeAlerts.map((a) => (
                <li key={a.alert_id}>
                  <RowLink href="/alerts">
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-semibold text-ink">
                        <span className="text-brand">{assets.get(a.asset_id)?.tag}</span> · {a.rule}
                      </span>
                      <span className="block text-[11px] text-muted">
                        {a.acknowledged_by ? `Acknowledged by ${a.acknowledged_by}` : "Not acknowledged"} · {ago(a.event_time, now)}
                      </span>
                    </span>
                    <AlertStatusBadge status={a.status} />
                  </RowLink>
                </li>
              ))}
            </ul>
          )}
        </ListCard>
      </div>
    </PageContainer>
  );
}
