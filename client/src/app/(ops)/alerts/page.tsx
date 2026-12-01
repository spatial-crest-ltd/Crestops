"use client";

import { useState } from "react";
import Link from "next/link";
import { BellRing, Crosshair, Wrench } from "lucide-react";
import { AlertActionDialog } from "@/components/alerts/alert-actions";
import { NewWorkOrderDialog } from "@/components/maintenance/new-work-order-dialog";
import { PageContainer } from "@/components/shell/app-shell";
import { Button, ButtonLink } from "@/components/ui/button";
import { Segmented } from "@/components/ui/form";
import { EmptyState, PageHeader, Skeleton } from "@/components/ui/misc";
import { AlertStatusBadge, SeverityBadge } from "@/components/ui/status";
import { useNow } from "@/lib/hooks";
import { useAlerts, useAssetMap } from "@/lib/queries";
import { ago, cn, fmt } from "@/lib/utils";
import type { Alert, AlertStatus } from "@/types/api";

type Filter = "active" | AlertStatus | "all";

export default function AlertsPage() {
  const { data: alerts, isLoading } = useAlerts();
  const assets = useAssetMap();
  const now = useNow();
  const [filter, setFilter] = useState<Filter>("active");
  const [action, setAction] = useState<{ alert: Alert; mode: "ack" | "resolve" } | null>(null);
  const [woFor, setWoFor] = useState<Alert | null>(null);

  const list = (alerts ?? []).filter((a) =>
    filter === "all" ? true : filter === "active" ? a.status !== "resolved" : a.status === filter,
  );
  const count = (f: Filter) =>
    (alerts ?? []).filter((a) => (f === "all" ? true : f === "active" ? a.status !== "resolved" : a.status === f)).length;

  return (
    <PageContainer>
      <PageHeader
        title="Alerts"
        subtitle="Raised by configured rules against live telemetry. Every alert links back to the reading that triggered it."
      />
      <Segmented
        className="mb-5"
        value={filter}
        onChange={setFilter}
        options={[
          { value: "active", label: "Active", count: count("active") },
          { value: "open", label: "Unacknowledged", count: count("open") },
          { value: "acknowledged", label: "Acknowledged", count: count("acknowledged") },
          { value: "resolved", label: "Resolved", count: count("resolved") },
          { value: "all", label: "All", count: count("all") },
        ]}
      />

      {isLoading ? (
        <Skeleton className="h-48 w-full" />
      ) : list.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface">
          <EmptyState
            icon={<BellRing className="h-5 w-5" />}
            title="Nothing here"
            body="No alerts match this filter. Use the demo simulator in the top bar to inject an inverter fault."
          />
        </div>
      ) : (
        <ul className="space-y-3">
          {list.map((a) => {
            const asset = assets.get(a.asset_id);
            return (
              <li
                key={a.alert_id}
                className={cn(
                  "relative overflow-hidden rounded-2xl border bg-surface p-4 shadow-sm sm:p-5",
                  a.status === "open" && a.severity === "critical" ? "border-alarm/40" : "border-line",
                )}
              >
                <span
                  className={cn(
                    "absolute inset-y-0 left-0 w-1",
                    a.status === "resolved" ? "bg-ok" : a.severity === "critical" ? "bg-alarm" : "bg-warn",
                  )}
                />
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <SeverityBadge severity={a.severity} />
                      <AlertStatusBadge status={a.status} />
                      <span className="font-mono text-[11px] text-subtle">{a.alert_id}</span>
                    </div>
                    <p className="mt-2 text-[15px] font-semibold text-ink">
                      <Link href={`/assets/${a.asset_id}`} className="text-brand hover:underline">
                        {asset?.tag ?? a.asset_id}
                      </Link>{" "}
                      · {a.rule}
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      Triggered by <span className="font-medium text-ink tabular">{a.trigger_value} {a.unit}</span> on{" "}
                      <span className="font-mono">{a.channel_id}</span> · {fmt.dateTime(a.event_time)} ({ago(a.event_time, now)})
                    </p>
                    {a.acknowledged_by && (
                      <p className="mt-1.5 text-xs text-muted">
                        Acknowledged by <span className="font-medium text-ink">{a.acknowledged_by}</span> at{" "}
                        {fmt.time(a.acknowledged_at!)}
                        {a.ack_comment && <> — “{a.ack_comment}”</>}
                      </p>
                    )}
                    {a.resolved_by && (
                      <p className="mt-1 text-xs text-muted">
                        Resolved by <span className="font-medium text-ink">{a.resolved_by}</span> at {fmt.dateTime(a.resolved_at!)}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {asset && (
                      <ButtonLink href={`/twin?focus=${asset.global_id}`} size="sm" variant="ghost">
                        <Crosshair className="h-3.5 w-3.5" />
                        View in twin
                      </ButtonLink>
                    )}
                    {a.status !== "resolved" && (
                      <Button size="sm" onClick={() => setWoFor(a)}>
                        <Wrench className="h-3.5 w-3.5" />
                        Work order
                      </Button>
                    )}
                    {a.status === "open" && (
                      <Button size="sm" variant="primary" onClick={() => setAction({ alert: a, mode: "ack" })}>
                        Acknowledge
                      </Button>
                    )}
                    {a.status === "acknowledged" && (
                      <Button size="sm" variant="secondary" onClick={() => setAction({ alert: a, mode: "resolve" })}>
                        Resolve
                      </Button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <AlertActionDialog key={action?.alert.alert_id} alert={action?.alert ?? null} mode={action?.mode ?? "ack"} onClose={() => setAction(null)} />
      <NewWorkOrderDialog
        open={!!woFor}
        prefill={{ asset_id: woFor?.asset_id, source_alert_id: woFor?.alert_id }}
        onClose={() => setWoFor(null)}
      />
    </PageContainer>
  );
}
