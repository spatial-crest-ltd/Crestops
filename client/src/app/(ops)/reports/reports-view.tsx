"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ClipboardList, Image as ImageIcon, Plus } from "lucide-react";
import { ReportDrawer } from "@/components/reports/report-drawer";
import { PageContainer } from "@/components/shell/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { Segmented } from "@/components/ui/form";
import { Avatar, EmptyState, PageHeader, Skeleton } from "@/components/ui/misc";
import { ReportStatusBadge, SeverityBadge } from "@/components/ui/status";
import { useNow } from "@/lib/hooks";
import { useAssetMap, useReports } from "@/lib/queries";
import { ago, titleCase } from "@/lib/utils";

type Tab = "queue" | "open" | "all";

export function ReportsView() {
  const { data: reports, isLoading } = useReports();
  const assets = useAssetMap();
  const now = useNow();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [tab, setTab] = useState<Tab>("queue");

  const openId = params.get("open");
  const open = reports?.find((r) => r.report_id === openId) ?? null;
  const setOpen = (id: string | null) => router.replace(id ? `${pathname}?open=${id}` : pathname, { scroll: false });

  const inQueue = (s: string) => s === "submitted" || s === "under_review";
  const list = (reports ?? []).filter((r) =>
    tab === "all" ? true : tab === "queue" ? inQueue(r.status) : !["resolved", "rejected"].includes(r.status),
  );

  return (
    <PageContainer>
      <PageHeader
        title="Field reports"
        subtitle="Observations, faults, inspections and logs from people on site. Reports stay unverified until reviewed."
        actions={
          <ButtonLink href="/reports/new" variant="primary">
            <Plus className="h-4 w-4" /> New report
          </ButtonLink>
        }
      />
      <Segmented
        className="mb-5"
        value={tab}
        onChange={setTab}
        options={[
          { value: "queue", label: "Review queue", count: (reports ?? []).filter((r) => inQueue(r.status)).length },
          { value: "open", label: "Open", count: (reports ?? []).filter((r) => !["resolved", "rejected"].includes(r.status)).length },
          { value: "all", label: "All", count: reports?.length ?? 0 },
        ]}
      />

      {isLoading ? (
        <Skeleton className="h-48 w-full" />
      ) : list.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface">
          <EmptyState
            icon={<ClipboardList className="h-5 w-5" />}
            title={tab === "queue" ? "Review queue is clear" : "No reports"}
            body="New field reports land here for supervisor review."
          />
        </div>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {list.map((r) => {
            const asset = r.asset_id ? assets.get(r.asset_id) : undefined;
            return (
              <li key={r.report_id}>
                <button
                  onClick={() => setOpen(r.report_id)}
                  className="flex h-full w-full flex-col rounded-2xl border border-line bg-surface p-4 text-left shadow-sm transition-colors hover:border-line-strong sm:p-5"
                >
                  <div className="flex w-full flex-wrap items-center gap-2">
                    <ReportStatusBadge status={r.status} />
                    <SeverityBadge severity={r.severity} />
                    <span className="ml-auto font-mono text-[11px] text-subtle">{r.report_id}</span>
                  </div>
                  <p className="mt-3 text-[15px] font-semibold text-ink">{r.title}</p>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted">{r.description}</p>
                  <div className="mt-auto flex w-full items-center gap-3 pt-4">
                    <Avatar name={r.reporter} className="h-7 w-7 text-[10px]" />
                    <div className="min-w-0 flex-1 text-[11.5px]">
                      <p className="truncate font-medium text-ink">
                        {r.reporter} · <span className="font-normal text-muted">{titleCase(r.type)}</span>
                      </p>
                      <p className="text-subtle">
                        {asset?.tag ?? "Zone report"} · observed {ago(r.observed_at, now)}
                      </p>
                    </div>
                    {r.attachments.length > 0 && (
                      <span className="flex items-center gap-1 text-[11px] text-muted">
                        <ImageIcon className="h-3.5 w-3.5" /> {r.attachments.length}
                      </span>
                    )}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <ReportDrawer key={open?.report_id} report={open} onClose={() => setOpen(null)} />
    </PageContainer>
  );
}
