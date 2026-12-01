"use client";

import { useEffect, useMemo } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Box, Home, Layers, MousePointerClick, PauseCircle, Tag } from "lucide-react";
import { AssetPanel } from "@/components/asset/asset-panel";
import { SectionLabel } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/misc";
import { ConditionBadge, conditionMeta } from "@/components/ui/status";
import { dotTone } from "@/components/ui/badge";
import { useAssets, useAssetStates, useElements, useFacility, usePublishedModel, useSim } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { loadFacilityCanvas } from "@/components/viewer/load-canvas";
import { registry } from "@/components/viewer/registry";
import { useViewer, type VisualState } from "@/stores/viewer";

// Start fetching the 3D chunk as soon as this route's code evaluates — before hydration.
if (typeof window !== "undefined") void loadFacilityCanvas();

const FacilityCanvas = dynamic(loadFacilityCanvas, {
  ssr: false,
  loading: () => (
    <div className="grid h-full place-items-center">
      <div className="flex flex-col items-center gap-3 text-xs text-muted">
        <Box className="h-6 w-6 animate-pulse text-brand" />
        Loading facility model…
      </div>
    </div>
  ),
});

export function TwinView() {
  const selected = useViewer((s) => s.selected);
  const select = useViewer((s) => s.select);
  const focusOn = useViewer((s) => s.focusOn);
  const params = useSearchParams();
  const focusParam = params.get("focus");

  useEffect(() => {
    if (!focusParam) return;
    select(focusParam);
    // Fly the camera once the scene has registered the element (the 3D chunk may still be loading).
    const started = Date.now();
    const t = setInterval(() => {
      if (registry.has(focusParam) || Date.now() - started > 10_000) {
        clearInterval(t);
        focusOn(focusParam);
      }
    }, 150);
    return () => clearInterval(t);
  }, [focusParam, select, focusOn]);

  return (
    <div className="relative flex h-full min-h-[480px]">
      <div className="relative min-w-0 flex-1 overflow-hidden bg-[linear-gradient(180deg,var(--scene-top),var(--scene-bottom))]">
        <FacilityCanvas />
        <ModelChip />
        <Toolbar />
        <Legend />
        <FeedBanner />
        {!selected && (
          <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center lg:hidden">
            <span className="flex items-center gap-2 rounded-full border border-line bg-surface/90 px-3.5 py-2 text-xs font-medium text-muted shadow-md backdrop-blur">
              <MousePointerClick className="h-3.5 w-3.5 text-brand" />
              Tap an element to inspect it
            </span>
          </div>
        )}
      </div>

      {/* desktop side panel */}
      <aside className="hidden w-[400px] shrink-0 border-l border-line bg-surface lg:block xl:w-[420px]">
        {selected ? (
          <AssetPanel key={selected} gid={selected} onClose={() => select(null)} />
        ) : (
          <FacilitySummary />
        )}
      </aside>

      {/* mobile / tablet bottom sheet */}
      {selected && (
        <div className="animate-slide-up absolute inset-x-0 bottom-0 z-20 h-[68%] overflow-hidden rounded-t-3xl border-t border-line bg-surface shadow-lg lg:hidden">
          <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-line-strong" />
          <div className="h-[calc(100%-12px)]">
            <AssetPanel key={selected} gid={selected} onClose={() => select(null)} />
          </div>
        </div>
      )}
    </div>
  );
}

function ModelChip() {
  const { data: facility } = useFacility();
  const { rev: model, geometryUrl } = usePublishedModel();
  const { data: elements = [] } = useElements();
  const managed = elements.filter((e) => e.asset_id).length;
  return (
    <div className="absolute top-4 left-4 max-w-[calc(100%-120px)] rounded-2xl border border-line bg-surface/90 px-4 py-3 shadow-md backdrop-blur-md">
      {facility ? (
        <>
          <p className="truncate text-sm font-semibold text-ink">{facility.name}</p>
          <p className="mt-0.5 truncate text-[11px] text-muted">
            {model ? `${model.revision} · ${model.schema}` : "No model"} · {elements.length} elements · {managed} managed
          </p>
          <p className="mt-1 text-[10.5px] font-medium text-subtle">
            {geometryUrl ? "IFC geometry (IfcOpenShell → GLB)" : "Placeholder geometry"}
          </p>
        </>
      ) : (
        <Skeleton className="h-9 w-48" />
      )}
    </div>
  );
}

function Toolbar() {
  const focusOn = useViewer((s) => s.focusOn);
  const showLabels = useViewer((s) => s.showLabels);
  const toggleLabels = useViewer((s) => s.toggleLabels);
  const btn = "grid h-10 w-10 place-items-center rounded-xl text-muted transition-colors hover:bg-surface-3 hover:text-ink";
  return (
    <div className="absolute top-4 right-4 flex flex-col gap-1 rounded-2xl border border-line bg-surface/90 p-1 shadow-md backdrop-blur-md">
      <button className={btn} onClick={() => focusOn(null)} title="Reset view" aria-label="Reset view">
        <Home className="h-[18px] w-[18px]" />
      </button>
      <button
        className={cn(btn, showLabels && "bg-brand-soft text-brand hover:bg-brand-soft hover:text-brand")}
        onClick={toggleLabels}
        title="Toggle labels"
        aria-label="Toggle labels"
        aria-pressed={showLabels}
      >
        <Tag className="h-[18px] w-[18px]" />
      </button>
    </div>
  );
}

const LEGEND: VisualState[] = ["normal", "warning", "alarm", "maintenance", "stale", "unmanaged"];

function Legend() {
  return (
    <div className="absolute bottom-4 left-4 hidden rounded-2xl border border-line bg-surface/90 px-4 py-3 shadow-md backdrop-blur-md md:block">
      <p className="mb-2 flex items-center gap-1.5 text-[10.5px] font-semibold tracking-[0.1em] text-subtle uppercase">
        <Layers className="h-3 w-3" /> Asset state
      </p>
      <ul className="grid grid-cols-2 gap-x-5 gap-y-1.5">
        {LEGEND.map((s) => (
          <li key={s} className="flex items-center gap-2 text-[11.5px] text-muted">
            <span className={cn("h-2.5 w-2.5 rounded-full", dotTone[conditionMeta[s].tone])} />
            {conditionMeta[s].label}
          </li>
        ))}
      </ul>
    </div>
  );
}

function FeedBanner() {
  const { data: sim } = useSim();
  if (!sim?.paused) return null;
  return (
    <div className="absolute top-20 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full border border-warn/30 bg-warn-soft px-4 py-2 text-xs font-medium text-warn shadow-md sm:top-4">
      <PauseCircle className="h-4 w-4" />
      Sensor feed paused — values are last known, not live
    </div>
  );
}

function FacilitySummary() {
  const { data: elements = [] } = useElements();
  const { data: assets = [] } = useAssets();
  const visual = useViewer((s) => s.visual);
  const select = useViewer((s) => s.select);
  const focusOn = useViewer((s) => s.focusOn);

  const { data: states = [] } = useAssetStates();

  // Assets keep their records even when the published revision doesn't contain their element.
  const rows = useMemo(() => {
    const rank: Record<VisualState, number> = { alarm: 0, warning: 1, maintenance: 2, offline: 3, stale: 4, normal: 5, unmanaged: 6 };
    const inModel = new Set(elements.map((e) => e.global_id));
    const condition = new Map(states.map((s) => [s.asset_id, s.condition]));
    return assets
      .map((a) => {
        const present = inModel.has(a.global_id);
        return { asset: a, present, state: (present ? visual[a.global_id] : condition.get(a.asset_id)) ?? "normal" };
      })
      .sort((x, y) => Number(y.present) - Number(x.present) || rank[x.state] - rank[y.state]);
  }, [assets, elements, states, visual]);
  const presentCount = rows.filter((r) => r.present).length;

  const counts = rows.reduce<Record<string, number>>((acc, r) => {
    acc[r.state] = (acc[r.state] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-line px-5 py-5">
        <SectionLabel>Facility status</SectionLabel>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {(
            [
              ["normal", "Normal"],
              ["warning", "Warning"],
              ["alarm", "Alarm"],
            ] as const
          ).map(([k, label]) => (
            <div key={k} className="rounded-xl border border-line bg-surface-2 px-3 py-2.5">
              <p className="tabular text-xl font-semibold text-ink">{counts[k] ?? 0}</p>
              <p className="flex items-center gap-1.5 text-[11px] text-muted">
                <span className={cn("h-1.5 w-1.5 rounded-full", dotTone[conditionMeta[k].tone])} />
                {label}
              </p>
            </div>
          ))}
        </div>
        <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-muted">
          <MousePointerClick className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />
          Select an IFC element in the model to inspect its identity, live data, reports and maintenance history.
        </p>
      </div>
      <div className="flex-1 overflow-y-auto px-3 py-3">
        <p className="px-2 pb-2 text-[11px] font-semibold tracking-[0.08em] text-subtle uppercase">
          Managed assets · {presentCount} in model
          {presentCount < assets.length && ` · ${assets.length - presentCount} not in this revision`}
        </p>
        <ul className="space-y-0.5">
          {rows.map(({ asset, state, present }) => (
            <li key={asset.asset_id}>
              {present ? (
                <button
                  onClick={() => {
                    select(asset.global_id);
                    focusOn(asset.global_id);
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2.5 text-left hover:bg-surface-2"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-semibold text-ink">{asset.tag}</span>
                    <span className="block truncate text-[11px] text-muted">{asset.name}</span>
                  </span>
                  <ConditionBadge condition={state} />
                </button>
              ) : (
                <Link
                  href={`/assets/${asset.asset_id}`}
                  className="flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2.5 text-left opacity-70 hover:bg-surface-2 hover:opacity-100"
                  title="This asset's element is not in the published model revision"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-semibold text-ink">{asset.tag}</span>
                    <span className="block truncate text-[11px] text-muted">Not in published model · open record</span>
                  </span>
                  <ConditionBadge condition={state} />
                </Link>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
