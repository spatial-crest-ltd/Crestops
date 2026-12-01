"use client";

import Link from "next/link";
import {
  Activity,
  Bell,
  BellOff,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Cpu,
  FileStack,
  ShieldCheck,
  User,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { useNow } from "@/lib/hooks";
import { useAssetMap } from "@/lib/queries";
import { ago, cn, fmt, titleCase } from "@/lib/utils";
import type { EventType, SourceType, TimelineEvent } from "@/types/api";

const typeMeta: Record<EventType, { icon: LucideIcon; tone: string }> = {
  threshold_crossed: { icon: Activity, tone: "bg-warn-soft text-warn" },
  alert_raised: { icon: Bell, tone: "bg-alarm-soft text-alarm" },
  alert_acknowledged: { icon: BellOff, tone: "bg-warn-soft text-warn" },
  alert_resolved: { icon: CheckCircle2, tone: "bg-ok-soft text-ok" },
  report_submitted: { icon: ClipboardList, tone: "bg-info-soft text-info" },
  report_reviewed: { icon: ShieldCheck, tone: "bg-brand-soft text-brand" },
  inspection_recorded: { icon: ClipboardCheck, tone: "bg-info-soft text-info" },
  work_order_created: { icon: Wrench, tone: "bg-surface-3 text-ink" },
  work_order_updated: { icon: Wrench, tone: "bg-surface-3 text-muted" },
  work_order_completed: { icon: CheckCircle2, tone: "bg-ok-soft text-ok" },
  work_order_closed: { icon: CheckCircle2, tone: "bg-brand-soft text-brand" },
  asset_registered: { icon: FileStack, tone: "bg-surface-3 text-muted" },
  model_published: { icon: FileStack, tone: "bg-surface-3 text-muted" },
};

const sourceMeta: Record<SourceType, { icon: LucideIcon; label: string }> = {
  sensor: { icon: Activity, label: "Sensor" },
  human: { icon: User, label: "Person" },
  system: { icon: Cpu, label: "System" },
};

function refHref(e: TimelineEvent) {
  if (!e.ref) return null;
  return { alert: "/alerts", report: `/reports?open=${e.ref.id}`, work_order: `/maintenance?open=${e.ref.id}` }[e.ref.kind];
}

export function Timeline({
  events,
  showAsset,
  limit,
  className,
}: {
  events: TimelineEvent[];
  showAsset?: boolean;
  limit?: number;
  className?: string;
}) {
  const now = useNow();
  const assets = useAssetMap();
  const list = limit ? events.slice(0, limit) : events;

  return (
    <ol className={cn("relative", className)}>
      {list.map((e, i) => {
        const meta = typeMeta[e.event_type];
        const src = sourceMeta[e.source_type];
        const Icon = meta.icon;
        const SrcIcon = src.icon;
        const delayed = Math.abs(new Date(e.received_at).getTime() - new Date(e.event_time).getTime()) > 60_000;
        const href = refHref(e);
        return (
          <li key={e.event_id} className="relative flex gap-3.5 pb-5 last:pb-0">
            {i < list.length - 1 && <span className="absolute top-9 bottom-0 left-[17px] w-px bg-line" aria-hidden />}
            <span className={cn("relative grid h-9 w-9 shrink-0 place-items-center rounded-xl", meta.tone)}>
              <Icon className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <p className="text-[13px] leading-snug font-medium text-ink">
                  {href ? (
                    <Link href={href} className="hover:text-brand hover:underline">
                      {e.summary}
                    </Link>
                  ) : (
                    e.summary
                  )}
                </p>
                <time className="shrink-0 text-[11px] text-subtle tabular" dateTime={e.event_time} title={e.event_time}>
                  {fmt.dateTime(e.event_time)}
                </time>
              </div>
              {e.detail && <p className="mt-0.5 text-xs leading-relaxed text-muted">{e.detail}</p>}
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-subtle">
                <span className="inline-flex items-center gap-1">
                  <SrcIcon className="h-3 w-3" />
                  {src.label} · <span className="text-muted">{e.actor}</span>
                </span>
                {showAsset && e.asset_id && (
                  <Link href={`/assets/${e.asset_id}`} className="font-medium text-brand hover:underline">
                    {assets.get(e.asset_id)?.tag ?? e.asset_id}
                  </Link>
                )}
                {e.status && <span>{titleCase(e.status)}</span>}
                {e.correlation_id && <span className="font-mono">{e.correlation_id}</span>}
                {delayed && <span className="text-warn">received {ago(e.received_at, now)} (delayed)</span>}
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
