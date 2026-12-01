"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Bell,
  ChevronDown,
  CircleDashed,
  ClipboardPlus,
  Crosshair,
  Database,
  Wrench,
  X,
} from "lucide-react";
import { AlertActionDialog } from "@/components/alerts/alert-actions";
import { NewWorkOrderDialog } from "@/components/maintenance/new-work-order-dialog";
import { Button, ButtonLink } from "@/components/ui/button";
import { SectionLabel } from "@/components/ui/card";
import { CopyText, DefList, Skeleton } from "@/components/ui/misc";
import {
  ConditionBadge,
  ReportStatusBadge,
  SeverityBadge,
  WorkOrderStatusBadge,
} from "@/components/ui/status";
import {
  useAlerts,
  useAssetMap,
  useAssetStates,
  useChannelsByAsset,
  useElements,
  useEvents,
  useModels,
  useReports,
  useWorkOrders,
  useZoneName,
} from "@/lib/queries";
import { cn, fmt, titleCase } from "@/lib/utils";
import { useViewer } from "@/stores/viewer";
import type { Alert, IfcElement } from "@/types/api";
import { LiveValue } from "./live-value";
import { Timeline } from "./timeline";

export function AssetPanel({ gid, onClose }: { gid: string; onClose: () => void }) {
  const { data: elements, isLoading } = useElements();
  const element = elements?.find((e) => e.global_id === gid);

  if (isLoading) return <PanelSkeleton />;
  if (!element) {
    return (
      <div className="p-5 text-sm text-muted">
        Unknown GlobalId <span className="font-mono">{gid}</span> — not present in the current model revision.
      </div>
    );
  }
  if (!element.asset_id) return <ElementPanel element={element} onClose={onClose} />;
  return <AssetBody element={element} assetId={element.asset_id} onClose={onClose} />;
}

function AssetBody({ element, assetId, onClose }: { element: IfcElement; assetId: string; onClose: () => void }) {
  const asset = useAssetMap().get(assetId);
  const channels = useChannelsByAsset().get(assetId) ?? [];
  const { data: states = [] } = useAssetStates();
  const { data: alerts = [] } = useAlerts();
  const { data: reports = [] } = useReports();
  const { data: wos = [] } = useWorkOrders();
  const { data: events = [] } = useEvents(assetId);
  const { data: models = [] } = useModels();
  const zone = useZoneName();
  const focusOn = useViewer((s) => s.focusOn);
  const visual = useViewer((s) => s.visual[element.global_id]);
  const [ackTarget, setAckTarget] = useState<Alert | null>(null);
  const [woOpen, setWoOpen] = useState(false);

  if (!asset) return <PanelSkeleton />;

  const state = states.find((s) => s.asset_id === assetId);
  const openAlerts = alerts.filter((a) => a.asset_id === assetId && a.status !== "resolved");
  const openReports = reports.filter((r) => r.asset_id === assetId && !["resolved", "rejected"].includes(r.status));
  const openWos = wos.filter((w) => w.asset_id === assetId && !["closed"].includes(w.status));
  const model = models.find((m) => m.revision_id === asset.revision_id);
  const condition = state && state.condition !== "normal" ? state.condition : visual === "stale" || visual === "offline" ? visual : "normal";

  return (
    <div className="flex h-full flex-col">
      {/* header */}
      <div className="border-b border-line px-5 pt-4 pb-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <SectionLabel>Selected asset</SectionLabel>
            <h2 className="mt-1 truncate text-lg font-semibold tracking-tight text-brand">{asset.tag}</h2>
            <p className="truncate text-xs text-muted">
              {asset.name} · {zone(asset.zone_id)}
            </p>
          </div>
          <button
            onClick={onClose}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-3 hover:text-ink"
            aria-label="Clear selection"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <ConditionBadge condition={condition} />
          <span className="text-[11px] text-subtle">Criticality {asset.criticality}</span>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <ButtonLink href={`/reports/new?asset=${asset.asset_id}`} variant="primary" size="sm">
            <ClipboardPlus className="h-3.5 w-3.5" />
            Report
          </ButtonLink>
          <Button size="sm" onClick={() => setWoOpen(true)}>
            <Wrench className="h-3.5 w-3.5" />
            Work order
          </Button>
          <Button size="sm" variant="ghost" onClick={() => focusOn(element.global_id)}>
            <Crosshair className="h-3.5 w-3.5" />
            Focus
          </Button>
          <ButtonLink href={`/assets/${asset.asset_id}`} size="sm" variant="ghost">
            Full record
            <ArrowUpRight className="h-3.5 w-3.5" />
          </ButtonLink>
        </div>
      </div>

      <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
        {/* open items */}
        {(openAlerts.length > 0 || openReports.length > 0 || openWos.length > 0) && (
          <section>
            <SectionLabel className="mb-2.5">Needs attention</SectionLabel>
            <div className="space-y-2">
              {openAlerts.map((a) => (
                <div
                  key={a.alert_id}
                  className={cn(
                    "rounded-xl border p-3",
                    a.severity === "critical" ? "border-alarm/30 bg-alarm-soft/50" : "border-warn/30 bg-warn-soft/50",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 text-[13px] font-semibold text-ink">
                        <Bell className="h-3.5 w-3.5 shrink-0" />
                        {a.rule}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted">
                        {a.alert_id} · {a.trigger_value} {a.unit} at {fmt.time(a.event_time)}
                      </p>
                    </div>
                    <SeverityBadge severity={a.severity} />
                  </div>
                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    {a.status === "acknowledged" ? (
                      <p className="text-[11px] text-muted">
                        Acknowledged by <span className="font-medium text-ink">{a.acknowledged_by}</span> ·{" "}
                        {fmt.time(a.acknowledged_at!)}
                      </p>
                    ) : (
                      <Button size="sm" variant="secondary" onClick={() => setAckTarget(a)}>
                        Acknowledge
                      </Button>
                    )}
                  </div>
                </div>
              ))}
              {openReports.map((r) => (
                <Link
                  key={r.report_id}
                  href={`/reports?open=${r.report_id}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-line p-3 hover:bg-surface-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-ink">{r.title}</p>
                    <p className="text-[11px] text-muted">
                      {r.report_id} · {r.reporter}
                    </p>
                  </div>
                  <ReportStatusBadge status={r.status} />
                </Link>
              ))}
              {openWos.map((w) => (
                <Link
                  key={w.work_order_id}
                  href={`/maintenance?open=${w.work_order_id}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-line p-3 hover:bg-surface-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-ink">{w.title}</p>
                    <p className="text-[11px] text-muted">
                      {w.number} · {w.assignee ?? "Unassigned"}
                    </p>
                  </div>
                  <WorkOrderStatusBadge status={w.status} />
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* live */}
        <section>
          <SectionLabel className="mb-2.5">Live operational data</SectionLabel>
          {channels.length ? (
            <div className="grid gap-2.5">
              {channels.map((c) => (
                <LiveValue key={c.channel_id} channel={c} />
              ))}
            </div>
          ) : (
            <div className="flex items-start gap-3 rounded-xl border border-dashed border-line-strong p-3.5 text-xs leading-relaxed text-muted">
              <Database className="mt-0.5 h-4 w-4 shrink-0 text-subtle" />
              No telemetry configured. This asset&apos;s condition comes from inspections and field reports.
            </div>
          )}
        </section>

        {/* identity */}
        <section>
          <SectionLabel className="mb-1">Identity & source model</SectionLabel>
          <DefList
            items={[
              ["CrestOps asset ID", <CopyText key="a" value={asset.asset_id} className="justify-end" />],
              ["IFC GlobalId", <CopyText key="g" value={element.global_id} className="justify-end" />],
              ["IFC class", `${element.ifc_class}${element.predefined_type ? ` · ${element.predefined_type}` : ""}`],
              ["Model revision", model ? `${model.revision} (${model.schema})` : asset.revision_id],
              ["External ID", asset.external_id ?? "—"],
              ["Asset type", asset.asset_type],
            ]}
          />
        </section>

        <PropertySets element={element} />

        {/* recent history */}
        <section>
          <div className="mb-3 flex items-center justify-between">
            <SectionLabel>Recent history</SectionLabel>
            <Link href={`/assets/${asset.asset_id}`} className="text-[11px] font-medium text-brand hover:underline">
              Full timeline
            </Link>
          </div>
          {events.length ? (
            <Timeline events={events} limit={5} />
          ) : (
            <p className="text-xs text-muted">No recorded events yet.</p>
          )}
        </section>
      </div>

      <AlertActionDialog alert={ackTarget} mode="ack" onClose={() => setAckTarget(null)} />
      <NewWorkOrderDialog
        open={woOpen}
        prefill={{ asset_id: asset.asset_id, source_alert_id: openAlerts[0]?.alert_id }}
        onClose={() => setWoOpen(false)}
      />
    </div>
  );
}

function ElementPanel({ element, onClose }: { element: IfcElement; onClose: () => void }) {
  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-line px-5 pt-4 pb-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <SectionLabel>Selected IFC element</SectionLabel>
            <h2 className="mt-1 truncate text-lg font-semibold tracking-tight text-ink">{element.name}</h2>
            <p className="text-xs text-muted">{element.ifc_class}</p>
          </div>
          <button
            onClick={onClose}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-3 hover:text-ink"
            aria-label="Clear selection"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
      <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
        <div className="flex items-start gap-3 rounded-xl border border-dashed border-line-strong bg-surface-2 p-4">
          <CircleDashed className="mt-0.5 h-4 w-4 shrink-0 text-subtle" />
          <div className="text-xs leading-relaxed text-muted">
            <p className="font-semibold text-ink">Not a managed asset</p>
            This element is a {titleCase(element.category)} element in the model. It has no operational record.
            An authorised user can register it as an asset from the IFC Models page.
          </div>
        </div>
        <section>
          <SectionLabel className="mb-1">Identity</SectionLabel>
          <DefList
            items={[
              ["IFC GlobalId", <CopyText key="g" value={element.global_id} className="justify-end" />],
              ["IFC class", `${element.ifc_class}${element.predefined_type ? ` · ${element.predefined_type}` : ""}`],
              ["Category", titleCase(element.category)],
            ]}
          />
        </section>
        <PropertySets element={element} />
      </div>
    </div>
  );
}

function PropertySets({ element }: { element: IfcElement }) {
  const sets = Object.entries(element.properties);
  const [open, setOpen] = useState<string | null>(sets[0]?.[0] ?? null);
  if (!sets.length) return null;
  return (
    <section>
      <SectionLabel className="mb-2">Engineering properties</SectionLabel>
      <div className="divide-y divide-line overflow-hidden rounded-xl border border-line">
        {sets.map(([name, props]) => (
          <div key={name}>
            <button
              onClick={() => setOpen(open === name ? null : name)}
              className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-medium text-ink hover:bg-surface-2"
            >
              <span className="truncate font-mono text-[11.5px]">{name}</span>
              <ChevronDown className={cn("h-3.5 w-3.5 shrink-0 text-subtle transition-transform", open === name && "rotate-180")} />
            </button>
            {open === name && (
              <div className="bg-surface-2 px-3.5">
                <DefList items={Object.entries(props).map(([k, v]) => [k, String(v)])} />
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

function PanelSkeleton() {
  return (
    <div className="space-y-4 p-5">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-7 w-40" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-24 w-full" />
    </div>
  );
}
