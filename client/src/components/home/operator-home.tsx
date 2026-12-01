"use client";

import { useState } from "react";
import { Bell, Box, CheckCircle2, ClipboardList, ClipboardPlus, Gauge, Inbox, UserPlus, Zap } from "lucide-react";
import { AlertActionDialog } from "@/components/alerts/alert-actions";
import { Timeline } from "@/components/asset/timeline";
import { PageContainer } from "@/components/shell/app-shell";
import { Button, ButtonLink } from "@/components/ui/button";
import { StatTile } from "@/components/ui/stat";
import { PriorityBadge, ReportStatusBadge, SeverityBadge } from "@/components/ui/status";
import { useNow } from "@/lib/hooks";
import { useAlerts, useAssetMap, useEvents, useReports, useWorkOrders } from "@/lib/queries";
import { ago, fmt } from "@/lib/utils";
import { useLive } from "@/stores/live";
import { useUser } from "@/stores/session";
import type { Alert } from "@/types/api";
import { EmptyRow, HomeHeader, ListCard, RowLink } from "./home-kit";

/** Shift view: acknowledge what's raised, dispatch what's unassigned, report what you see. */
export function OperatorHome() {
  const user = useUser();
  const now = useNow();
  const assets = useAssetMap();
  const { data: alerts = [] } = useAlerts();
  const { data: wos = [] } = useWorkOrders();
  const { data: reports = [] } = useReports();
  const { data: events = [] } = useEvents();
  const inv1 = useLive((s) => s.latest["SOL-INV-001.ac_power"]);
  const inv2 = useLive((s) => s.latest["SOL-INV-002.ac_power"]);
  const [ack, setAck] = useState<Alert | null>(null);

  const unacked = alerts.filter((a) => a.status === "open");
  const unassigned = wos.filter((w) => w.status === "open");
  const mine = reports.filter((r) => r.reporter === user.name);
  const myPending = mine.filter((r) => r.status === "submitted" || r.status === "under_review");

  return (
    <PageContainer>
      <HomeHeader
        subtitle="Your shift: acknowledge alerts, dispatch work and log what you observe in the field."
        actions={
          <>
            <ButtonLink href="/twin">
              <Box className="h-4 w-4" /> Digital twin
            </ButtonLink>
            <ButtonLink href="/reports/new" variant="primary">
              <ClipboardPlus className="h-4 w-4" /> Submit report
            </ButtonLink>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatTile label="Plant output" value={inv1 ? fmt.number((inv1?.value ?? 0) + (inv2?.value ?? 0)) : "—"} unit="kW" icon={<Zap className="h-4 w-4" />} foot="Live · inverter AC" />
        <StatTile label="Unacknowledged alerts" value={unacked.length} icon={<Bell className="h-4 w-4" />} tone={unacked.length ? "alarm" : "ok"} foot={unacked.length ? "Acknowledge below" : "All caught up"} />
        <StatTile label="Work to dispatch" value={unassigned.length} icon={<Inbox className="h-4 w-4" />} tone={unassigned.length ? "warn" : "ok"} foot="Open, unassigned" />
        <StatTile label="My reports in review" value={myPending.length} icon={<ClipboardList className="h-4 w-4" />} tone="info" foot={`${mine.length} submitted in total`} />
      </div>

      <div className="mt-4 grid gap-4 sm:mt-6 sm:gap-6 xl:grid-cols-2">
        <ListCard title="Needs acknowledgement" subtitle="Raised by rules against live telemetry" icon={<Bell className="h-4 w-4" />} href="/alerts" count={unacked.length}>
          {unacked.length === 0 ? (
            <EmptyRow icon={<CheckCircle2 className="h-4 w-4" />} text="No unacknowledged alerts." />
          ) : (
            <ul className="divide-y divide-line">
              {unacked.map((a) => (
                <li key={a.alert_id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                      <span className="text-brand">{assets.get(a.asset_id)?.tag ?? a.asset_id}</span>
                      <span className="truncate">{a.rule}</span>
                    </p>
                    <p className="text-[11px] text-muted">
                      {a.trigger_value} {a.unit} · {ago(a.event_time, now)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <SeverityBadge severity={a.severity} />
                    <Button size="sm" variant="primary" onClick={() => setAck(a)}>
                      Acknowledge
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </ListCard>

        <ListCard title="Work to dispatch" subtitle="Assign a technician or supervisor" icon={<UserPlus className="h-4 w-4" />} href="/maintenance" count={unassigned.length}>
          {unassigned.length === 0 ? (
            <EmptyRow icon={<CheckCircle2 className="h-4 w-4" />} text="Every work order has an owner." />
          ) : (
            <ul className="divide-y divide-line">
              {unassigned.map((w) => (
                <li key={w.work_order_id}>
                  <RowLink href={`/maintenance?open=${w.work_order_id}`}>
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-semibold text-ink">{w.title}</span>
                      <span className="block text-[11px] text-muted">
                        {w.number} · {assets.get(w.asset_id)?.tag} · due {fmt.date(w.due_date)}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <PriorityBadge priority={w.priority} />
                      <span className="text-xs font-medium text-brand">Assign</span>
                    </span>
                  </RowLink>
                </li>
              ))}
            </ul>
          )}
        </ListCard>

        <ListCard title="My reports" subtitle="Status of what you've logged" icon={<ClipboardList className="h-4 w-4" />} href="/reports?tab=all">
          {mine.length === 0 ? (
            <EmptyRow icon={<ClipboardPlus className="h-4 w-4" />} text="You haven't submitted any reports yet." />
          ) : (
            <ul className="divide-y divide-line">
              {mine.slice(0, 5).map((r) => (
                <li key={r.report_id}>
                  <RowLink href={`/reports?open=${r.report_id}`}>
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-semibold text-ink">{r.title}</span>
                      <span className="block text-[11px] text-muted">
                        {r.report_id} · {ago(r.observed_at, now)}
                      </span>
                    </span>
                    <ReportStatusBadge status={r.status} />
                  </RowLink>
                </li>
              ))}
            </ul>
          )}
        </ListCard>

        <ListCard title="Shift activity" subtitle="Latest machine and human events" icon={<Gauge className="h-4 w-4" />}>
          <Timeline events={events} limit={5} showAsset />
        </ListCard>
      </div>

      <AlertActionDialog key={ack?.alert_id} alert={ack} mode="ack" onClose={() => setAck(null)} />
    </PageContainer>
  );
}
