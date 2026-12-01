"use client";

import { Sparkline } from "@/components/charts/sparkline";
import { FreshnessBadge } from "@/components/ui/status";
import { useChannelLive, useNow } from "@/lib/hooks";
import { ago, cn, fmt } from "@/lib/utils";
import { useLive } from "@/stores/live";
import type { Channel } from "@/types/api";

const EMPTY: never[] = [];

/** One telemetry channel: value, unit, freshness, source and time — never a bare number. */
export function LiveValue({ channel, dense }: { channel: Channel; dense?: boolean }) {
  const { reading, freshness, level } = useChannelLive(channel);
  const history = useLive((s) => s.history[channel.channel_id] ?? EMPTY);
  const now = useNow();
  const isCurrent = freshness === "live";
  const values = history.slice(-60).map((r) => r.value);

  const valueColor = !isCurrent
    ? "text-stale"
    : level === "alarm"
      ? "text-alarm"
      : level === "warning"
        ? "text-warn"
        : "text-ink";

  return (
    <div
      className={cn(
        "rounded-2xl border bg-surface p-3.5 transition-colors",
        isCurrent && level === "alarm" ? "border-alarm/40 bg-alarm-soft/40" : "border-line",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="truncate text-xs font-medium text-muted">{channel.label}</p>
        <FreshnessBadge freshness={freshness} compact />
      </div>
      <div className="mt-1.5 flex items-baseline gap-1.5">
        <span className={cn("tabular text-2xl font-semibold tracking-tight", dense && "text-xl", valueColor)}>
          {reading ? fmt.number(reading.value, channel.decimals) : "—"}
        </span>
        <span className="text-xs font-medium text-muted">{channel.unit}</span>
        {!isCurrent && reading && <span className="ml-auto text-[10.5px] text-stale">last known</span>}
      </div>
      {!dense && (
        <Sparkline
          values={values}
          threshold={channel.alarm_high}
          range={channel.range}
          className="mt-2 w-full"
          color={level === "alarm" && isCurrent ? "var(--alarm)" : "var(--chart-1)"}
        />
      )}
      <p className="mt-1.5 flex items-center justify-between gap-2 text-[10.5px] text-subtle">
        <span className="truncate font-mono">{channel.source_id}</span>
        <span className="shrink-0 tabular" title={reading ? `Event ${reading.event_time} · received ${reading.received_at}` : undefined}>
          {reading ? `${fmt.time(reading.received_at)} · ${ago(reading.received_at, now)}` : "no reading"}
        </span>
      </p>
    </div>
  );
}
