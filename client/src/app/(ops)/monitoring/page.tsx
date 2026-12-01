"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { LiveValue } from "@/components/asset/live-value";
import { PageContainer } from "@/components/shell/app-shell";
import { Segmented } from "@/components/ui/form";
import { PageHeader, Skeleton } from "@/components/ui/misc";
import { ConditionBadge } from "@/components/ui/status";
import { useVisualStates } from "@/lib/hooks";
import { useAssets, useChannelsByAsset, useZoneName } from "@/lib/queries";

export default function MonitoringPage() {
  const { data: assets, isLoading } = useAssets();
  const byAsset = useChannelsByAsset();
  const visual = useVisualStates();
  const zone = useZoneName();
  const [type, setType] = useState("all");

  const instrumented = (assets ?? []).filter((a) => byAsset.get(a.asset_id)?.length);
  const types = [...new Set(instrumented.map((a) => a.asset_type))];
  const shown = type === "all" ? instrumented : instrumented.filter((a) => a.asset_type === type);

  return (
    <PageContainer>
      <PageHeader
        title="Live monitoring"
        subtitle="Every value shows its source, timestamp and freshness. Stale or missing data is never presented as live."
      />
      <Segmented
        className="mb-5"
        value={type}
        onChange={setType}
        options={[
          { value: "all", label: "All", count: instrumented.length },
          ...types.map((t) => ({ value: t, label: t, count: instrumented.filter((a) => a.asset_type === t).length })),
        ]}
      />
      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-64" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {shown.map((a) => (
            <section key={a.asset_id} className="rounded-2xl border border-line bg-surface p-4 shadow-sm">
              <div className="mb-3 flex items-start justify-between gap-3 px-1">
                <div className="min-w-0">
                  <Link href={`/assets/${a.asset_id}`} className="group flex items-center gap-1 text-[15px] font-semibold text-ink hover:text-brand">
                    {a.tag}
                    <ArrowUpRight className="h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
                  </Link>
                  <p className="truncate text-xs text-muted">
                    {a.name} · {zone(a.zone_id)}
                  </p>
                </div>
                <ConditionBadge condition={visual[a.global_id] ?? "normal"} />
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {(byAsset.get(a.asset_id) ?? []).map((c) => (
                  <LiveValue key={c.channel_id} channel={c} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </PageContainer>
  );
}
