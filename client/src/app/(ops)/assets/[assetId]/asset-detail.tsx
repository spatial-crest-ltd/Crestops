"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Box, ClipboardPlus, Database, History, Info, Wrench } from "lucide-react";
import { LiveValue } from "@/components/asset/live-value";
import { Timeline } from "@/components/asset/timeline";
import { NewWorkOrderDialog } from "@/components/maintenance/new-work-order-dialog";
import { PageContainer } from "@/components/shell/app-shell";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Segmented } from "@/components/ui/form";
import { CopyText, DefList, EmptyState, Skeleton } from "@/components/ui/misc";
import { ConditionBadge } from "@/components/ui/status";
import { useVisualStates } from "@/lib/hooks";
import { useAlerts, useAssets, useChannelsByAsset, useElements, useEvents, useModels, useZoneName } from "@/lib/queries";
import { fmt, titleCase } from "@/lib/utils";
import type { SourceType } from "@/types/api";

export function AssetDetail() {
  const { assetId } = useParams<{ assetId: string }>();
  const { data: assets, isLoading } = useAssets();
  const { data: elements = [] } = useElements();
  const { data: models = [] } = useModels();
  const { data: alerts = [] } = useAlerts();
  const { data: events = [] } = useEvents(assetId);
  const channels = useChannelsByAsset().get(assetId) ?? [];
  const visual = useVisualStates();
  const zone = useZoneName();
  const [source, setSource] = useState<"all" | SourceType>("all");
  const [woOpen, setWoOpen] = useState(false);

  const asset = assets?.find((a) => a.asset_id === assetId);
  if (isLoading) {
    return (
      <PageContainer>
        <Skeleton className="h-10 w-64" />
        <Skeleton className="mt-6 h-72 w-full" />
      </PageContainer>
    );
  }
  if (!asset) {
    return (
      <PageContainer>
        <EmptyState icon={<Box className="h-5 w-5" />} title="Asset not found" body={`No asset with ID ${assetId}.`} action={<ButtonLink href="/assets">Back to registry</ButtonLink>} />
      </PageContainer>
    );
  }

  const element = elements.find((e) => e.global_id === asset.global_id);
  const model = models.find((m) => m.revision_id === asset.revision_id);
  const activeAlert = alerts.find((a) => a.asset_id === asset.asset_id && a.status !== "resolved");
  const filtered = source === "all" ? events : events.filter((e) => e.source_type === source);

  return (
    <PageContainer>
      <Link href="/assets" className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-ink">
        <ArrowLeft className="h-3.5 w-3.5" /> Asset registry
      </Link>

      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight text-ink">{asset.tag}</h1>
            <ConditionBadge condition={visual[asset.global_id] ?? "normal"} />
          </div>
          <p className="mt-1 text-sm text-muted">
            {asset.name} · {asset.asset_type} · {zone(asset.zone_id)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ButtonLink href={`/twin?focus=${asset.global_id}`}>
            <Box className="h-4 w-4" /> View in twin
          </ButtonLink>
          <Button onClick={() => setWoOpen(true)}>
            <Wrench className="h-4 w-4" /> Work order
          </Button>
          <ButtonLink href={`/reports/new?asset=${asset.asset_id}`} variant="primary">
            <ClipboardPlus className="h-4 w-4" /> Submit report
          </ButtonLink>
        </div>
      </div>

      <div className="grid gap-4 sm:gap-6 xl:grid-cols-3">
        <div className="space-y-4 sm:space-y-6 xl:col-span-2">
          <Card>
            <CardHeader title="Live operational data" subtitle="Latest validated readings with freshness" icon={<Database className="h-4 w-4" />} />
            <div className="px-5 pb-5">
              {channels.length ? (
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {channels.map((c) => (
                    <LiveValue key={c.channel_id} channel={c} />
                  ))}
                </div>
              ) : (
                <p className="rounded-xl border border-dashed border-line-strong p-4 text-sm text-muted">
                  No telemetry configured — condition is tracked through inspections and reports.
                </p>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Asset timeline"
              subtitle="Sensor events, reports, reviews, alerts and maintenance — in order"
              icon={<History className="h-4 w-4" />}
            />
            <div className="px-5 pb-5">
              <Segmented
                className="mb-5"
                value={source}
                onChange={setSource}
                options={[
                  { value: "all", label: "All", count: events.length },
                  { value: "sensor", label: "Sensor", count: events.filter((e) => e.source_type === "sensor").length },
                  { value: "human", label: "People", count: events.filter((e) => e.source_type === "human").length },
                  { value: "system", label: "System", count: events.filter((e) => e.source_type === "system").length },
                ]}
              />
              {filtered.length ? (
                <Timeline events={filtered} />
              ) : (
                <p className="py-6 text-center text-sm text-muted">No events for this filter.</p>
              )}
            </div>
          </Card>
        </div>

        <div className="space-y-4 sm:space-y-6">
          <Card>
            <CardHeader title="Identity & source model" icon={<Info className="h-4 w-4" />} />
            <div className="px-5 pb-3">
              <DefList
                items={[
                  ["CrestOps asset ID", <CopyText key="a" value={asset.asset_id} className="justify-end" />],
                  ["IFC GlobalId", <CopyText key="g" value={asset.global_id} className="justify-end" />],
                  ["IFC class", element ? `${element.ifc_class}${element.predefined_type ? ` · ${element.predefined_type}` : ""}` : "—"],
                  ["Model", model?.name ?? asset.model_id],
                  ["Revision", model ? `${model.revision} · ${model.schema}` : asset.revision_id],
                  ["External ID", asset.external_id ?? "—"],
                  ["Criticality", titleCase(asset.criticality)],
                  ["Manufacturer", asset.manufacturer ?? "—"],
                  ["Model number", asset.model_number ?? "—"],
                  ["Commissioned", asset.commissioned_at ? fmt.date(asset.commissioned_at) : "—"],
                ]}
              />
            </div>
          </Card>

          {element && Object.keys(element.properties).length > 0 && (
            <Card>
              <CardHeader title="Engineering properties" subtitle="From IFC property sets" icon={<Box className="h-4 w-4" />} />
              <div className="space-y-4 px-5 pb-5">
                {Object.entries(element.properties).map(([name, props]) => (
                  <div key={name}>
                    <p className="font-mono text-[11.5px] font-medium text-ink">{name}</p>
                    <DefList items={Object.entries(props).map(([k, v]) => [k, String(v)])} />
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>

      <NewWorkOrderDialog
        open={woOpen}
        prefill={{ asset_id: asset.asset_id, source_alert_id: activeAlert?.alert_id }}
        onClose={() => setWoOpen(false)}
      />
    </PageContainer>
  );
}
