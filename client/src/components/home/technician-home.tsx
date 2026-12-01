"use client";

import { AlertTriangle, CalendarClock, CheckCircle2, ClipboardPlus, Hammer, PlayCircle, Wrench } from "lucide-react";
import { PageContainer } from "@/components/shell/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { StatTile } from "@/components/ui/stat";
import { ConditionBadge, PriorityBadge, WorkOrderStatusBadge } from "@/components/ui/status";
import { useNow, useVisualStates } from "@/lib/hooks";
import { useAssetMap, useAssets, useWorkOrders } from "@/lib/queries";
import { cn, fmt } from "@/lib/utils";
import { useUser } from "@/stores/session";
import type { Priority, WorkOrder } from "@/types/api";
import { EmptyRow, HomeHeader, ListCard, RowLink } from "./home-kit";

const PRIORITY_RANK: Record<Priority, number> = { urgent: 0, high: 1, medium: 2, low: 3 };

/** "What do I work on next?" — the technician's own queue, most urgent first. */
export function TechnicianHome() {
  const user = useUser();
  const now = useNow();
  const assets = useAssetMap();
  const { data: allAssets = [] } = useAssets();
  const { data: wos = [] } = useWorkOrders();
  const visual = useVisualStates();

  const mine = wos.filter((w) => w.assignee === user.name);
  const active = mine
    .filter((w) => w.status === "assigned" || w.status === "in_progress")
    .sort(
      (a, b) =>
        Number(b.status === "in_progress") - Number(a.status === "in_progress") ||
        PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
        a.due_date.localeCompare(b.due_date),
    );
  const overdue = active.filter((w) => now && new Date(w.due_date).getTime() < now);
  const weekAgo = now - 7 * 86400_000;
  const doneThisWeek = mine.filter((w) => w.completion && new Date(w.completion.completed_at).getTime() > weekAgo);
  const attention = allAssets.filter((a) => ["alarm", "warning"].includes(visual[a.global_id] ?? ""));

  return (
    <PageContainer>
      <HomeHeader
        subtitle="Your assigned work, most urgent first. Start a job, record what you did and attach evidence."
        actions={
          <ButtonLink href="/reports/new" variant="primary">
            <ClipboardPlus className="h-4 w-4" /> Log inspection
          </ButtonLink>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatTile label="Assigned to me" value={active.length} icon={<Wrench className="h-4 w-4" />} tone="info" foot="Open jobs" />
        <StatTile label="In progress" value={active.filter((w) => w.status === "in_progress").length} icon={<PlayCircle className="h-4 w-4" />} tone="warn" foot="Started, not completed" />
        <StatTile label="Overdue" value={overdue.length} icon={<CalendarClock className="h-4 w-4" />} tone={overdue.length ? "alarm" : "ok"} foot={overdue.length ? "Past due date" : "Nothing overdue"} />
        <StatTile label="Completed this week" value={doneThisWeek.length} icon={<CheckCircle2 className="h-4 w-4" />} tone="ok" foot="Last 7 days" />
      </div>

      <div className="mt-4 grid gap-4 sm:mt-6 sm:gap-6 xl:grid-cols-3">
        <ListCard title="My work orders" subtitle="Tap a job to start or complete it" icon={<Hammer className="h-4 w-4" />} href="/maintenance" count={active.length} className="xl:col-span-2">
          {active.length === 0 ? (
            <EmptyRow icon={<CheckCircle2 className="h-4 w-4" />} text="No open jobs assigned to you." />
          ) : (
            <ul className="divide-y divide-line">
              {active.map((w) => (
                <JobRow key={w.work_order_id} wo={w} tag={assets.get(w.asset_id)?.tag} overdue={!!now && new Date(w.due_date).getTime() < now} />
              ))}
            </ul>
          )}
        </ListCard>

        <ListCard title="Assets needing attention" subtitle="Active alarms and warnings" icon={<AlertTriangle className="h-4 w-4" />} href="/alerts">
          {attention.length === 0 ? (
            <EmptyRow icon={<CheckCircle2 className="h-4 w-4" />} text="All assets normal." />
          ) : (
            <ul className="divide-y divide-line">
              {attention.map((a) => (
                <li key={a.asset_id}>
                  <RowLink href={`/assets/${a.asset_id}`}>
                    <span className="min-w-0">
                      <span className="block text-[13px] font-semibold text-ink">{a.tag}</span>
                      <span className="block truncate text-[11px] text-muted">{a.name}</span>
                    </span>
                    <ConditionBadge condition={visual[a.global_id] ?? "normal"} />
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

function JobRow({ wo, tag, overdue }: { wo: WorkOrder; tag?: string; overdue: boolean }) {
  return (
    <li>
      <RowLink href={`/maintenance?open=${wo.work_order_id}`} className="py-3.5">
        <span className="min-w-0">
          <span className="flex items-center gap-2">
            <span className="font-mono text-[11px] text-subtle">{wo.number}</span>
            <span className="text-[11.5px] font-semibold text-brand">{tag ?? wo.asset_id}</span>
          </span>
          <span className="mt-0.5 block truncate text-[14px] font-semibold text-ink">{wo.title}</span>
          <span className={cn("mt-0.5 flex items-center gap-1 text-[11.5px]", overdue ? "font-medium text-alarm" : "text-muted")}>
            <CalendarClock className="h-3 w-3" />
            {overdue ? "Overdue · " : "Due "}
            {fmt.dateTime(wo.due_date)}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1.5">
          <WorkOrderStatusBadge status={wo.status} />
          <PriorityBadge priority={wo.priority} />
        </span>
      </RowLink>
    </li>
  );
}
