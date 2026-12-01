"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalendarClock, Plus, User } from "lucide-react";
import { NewWorkOrderDialog } from "@/components/maintenance/new-work-order-dialog";
import { WorkOrderDrawer } from "@/components/maintenance/work-order-drawer";
import { PageContainer } from "@/components/shell/app-shell";
import { Button } from "@/components/ui/button";
import { PageHeader, Skeleton } from "@/components/ui/misc";
import { PriorityBadge, WorkOrderStatusBadge } from "@/components/ui/status";
import { useNow } from "@/lib/hooks";
import { useAssetMap, useWorkOrders } from "@/lib/queries";
import { cn, fmt } from "@/lib/utils";
import type { WorkOrder, WorkOrderStatus } from "@/types/api";

const COLUMNS: Array<{ status: WorkOrderStatus; label: string }> = [
  { status: "open", label: "Open" },
  { status: "assigned", label: "Assigned" },
  { status: "in_progress", label: "In progress" },
  { status: "completed", label: "Completed" },
  { status: "closed", label: "Closed" },
];

export function MaintenanceView() {
  const { data: wos, isLoading } = useWorkOrders();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [creating, setCreating] = useState(false);
  const [mobileCol, setMobileCol] = useState<WorkOrderStatus>("assigned");

  const openId = params.get("open");
  const open = wos?.find((w) => w.work_order_id === openId) ?? null;
  const setOpen = (id: string | null) => router.replace(id ? `${pathname}?open=${id}` : pathname, { scroll: false });
  const byStatus = (s: WorkOrderStatus) => (wos ?? []).filter((w) => w.status === s);

  return (
    <PageContainer className="max-w-[1680px]">
      <PageHeader
        title="Maintenance & work orders"
        subtitle="Create, assign, execute and close maintenance — every step lands on the asset timeline."
        actions={
          <Button variant="primary" onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" /> New work order
          </Button>
        }
      />

      {isLoading ? (
        <Skeleton className="h-96 w-full" />
      ) : (
        <>
          {/* mobile: column picker */}
          <div className="-mx-1 mb-4 overflow-x-auto px-1 xl:hidden">
            <div className="inline-flex gap-1 rounded-xl border border-line bg-surface-2 p-1">
              {COLUMNS.map((c) => (
                <button
                  key={c.status}
                  onClick={() => setMobileCol(c.status)}
                  className={cn(
                    "h-8 rounded-lg px-3 text-xs font-medium whitespace-nowrap",
                    mobileCol === c.status ? "bg-surface text-ink shadow-sm ring-1 ring-line" : "text-muted",
                  )}
                >
                  {c.label} <span className="ml-1 text-subtle tabular">{byStatus(c.status).length}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 xl:grid-cols-5">
            {COLUMNS.map((c) => (
              <section key={c.status} className={cn("min-w-0", mobileCol !== c.status && "hidden xl:block")}>
                <div className="mb-3 hidden items-center justify-between px-1 xl:flex">
                  <p className="text-xs font-semibold tracking-wide text-muted uppercase">{c.label}</p>
                  <span className="rounded-full bg-surface-3 px-2 text-[11px] font-semibold text-muted tabular">
                    {byStatus(c.status).length}
                  </span>
                </div>
                <div className="space-y-2.5 rounded-2xl xl:min-h-[420px] xl:bg-surface-2/60 xl:p-2">
                  {byStatus(c.status).map((w) => (
                    <WoCard key={w.work_order_id} wo={w} onOpen={() => setOpen(w.work_order_id)} />
                  ))}
                  {byStatus(c.status).length === 0 && (
                    <p className="rounded-xl border border-dashed border-line-strong p-4 text-center text-xs text-subtle">Empty</p>
                  )}
                </div>
              </section>
            ))}
          </div>
        </>
      )}

      <WorkOrderDrawer key={open?.work_order_id} wo={open} onClose={() => setOpen(null)} />
      <NewWorkOrderDialog open={creating} onClose={() => setCreating(false)} onCreated={(w) => setOpen(w.work_order_id)} />
    </PageContainer>
  );
}

function WoCard({ wo, onOpen }: { wo: WorkOrder; onOpen: () => void }) {
  const asset = useAssetMap().get(wo.asset_id);
  const now = useNow();
  const overdue = !!now && !["completed", "closed"].includes(wo.status) && new Date(wo.due_date).getTime() < now;
  return (
    <button
      onClick={onOpen}
      className="w-full rounded-xl border border-line bg-surface p-3.5 text-left shadow-sm transition-colors hover:border-line-strong"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] text-subtle">{wo.number}</span>
        <PriorityBadge priority={wo.priority} />
      </div>
      <p className="mt-2 text-[13px] leading-snug font-semibold text-ink">{wo.title}</p>
      <p className="mt-0.5 text-[11.5px] font-medium text-brand">{asset?.tag ?? wo.asset_id}</p>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
        <span className="inline-flex items-center gap-1">
          <User className="h-3 w-3" /> {wo.assignee ?? "Unassigned"}
        </span>
        <span className={cn("inline-flex items-center gap-1", overdue && "font-medium text-alarm")}>
          <CalendarClock className="h-3 w-3" /> {fmt.date(wo.due_date)}
        </span>
      </div>
      <div className="mt-3 xl:hidden">
        <WorkOrderStatusBadge status={wo.status} />
      </div>
    </button>
  );
}
