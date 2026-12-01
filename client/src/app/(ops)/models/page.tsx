"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Box, CheckCircle2, FileStack, Loader2, Rocket, UploadCloud } from "lucide-react";
import { PageContainer } from "@/components/shell/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Segmented } from "@/components/ui/form";
import { PageHeader, Skeleton } from "@/components/ui/misc";
import { useAssetMap, useElements, useModels, usePublishedModel, usePublishModel, useUploadModel } from "@/lib/queries";
import { cn, fmt, titleCase } from "@/lib/utils";
import { can, useUser } from "@/stores/session";
import type { IfcElement } from "@/types/api";

export default function ModelsPage() {
  const { data: models, isLoading } = useModels();
  const { data: elements = [] } = useElements();
  const assets = useAssetMap();
  const upload = useUploadModel();
  const publish = usePublishModel();
  const { rev: published } = usePublishedModel();
  const user = useUser();
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [filter, setFilter] = useState<"all" | IfcElement["category"]>("all");

  const onFiles = (files: FileList | null) => {
    const f = files?.[0];
    if (f) upload.mutate(f);
  };

  const shown = filter === "all" ? elements : elements.filter((e) => e.category === filter);
  const categories = [...new Set(elements.map((e) => e.category))];

  return (
    <PageContainer>
      <PageHeader
        title="IFC models"
        subtitle="Source IFC files are retained and processed server-side into web geometry, keeping every GlobalId."
      />

      <div className="grid gap-4 sm:gap-6 xl:grid-cols-3">
        <Card
          className={cn(
            "flex flex-col items-center justify-center border-2 border-dashed p-8 text-center transition-colors",
            drag ? "border-brand bg-brand-soft/40" : "border-line-strong",
          )}
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            onFiles(e.dataTransfer.files);
          }}
        >
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-soft text-brand">
            {upload.isPending ? <Loader2 className="h-6 w-6 animate-spin" /> : <UploadCloud className="h-6 w-6" />}
          </span>
          <p className="mt-4 text-sm font-semibold text-ink">Upload IFC model</p>
          <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted">
            Drop an .ifc file (IFC4 / IFC4.3). A new revision is created with file hash, uploader and time.
          </p>
          <button
            onClick={() => input.current?.click()}
            className="mt-4 rounded-xl bg-brand px-4 py-2 text-sm font-medium text-brand-ink hover:bg-brand-strong"
          >
            Choose file
          </button>
          <input ref={input} type="file" accept=".ifc,.ifczip" hidden onChange={(e) => onFiles(e.target.files)} />
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader title="Revisions" subtitle="Crestfield Solar Park — site model" icon={<FileStack className="h-4 w-4" />} />
          <div className="px-5 pb-4">
            {isLoading ? (
              <Skeleton className="h-28 w-full" />
            ) : (
              <ul className="divide-y divide-line">
                {models?.map((m) => (
                  <li key={m.revision_id} className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
                        {m.revision}
                        {m.revision_id === published?.revision_id && <Badge tone="brand">Published</Badge>}
                        {m.has_geometry && (
                          <Badge tone="info" icon={<Box className="h-3.5 w-3.5" />}>
                            3D geometry
                          </Badge>
                        )}
                      </p>
                      <p className="mt-0.5 text-xs text-muted">{m.source}</p>
                      <p className="mt-1 text-[11px] text-subtle">
                        {m.schema} · {m.element_count} elements · <span className="font-mono">{m.file_hash}</span> · {m.uploaded_by} ·{" "}
                        {fmt.dateTime(m.uploaded_at)}
                      </p>
                      {m.issues.map((iss) => (
                        <p key={iss} className="mt-1.5 flex items-start gap-1.5 text-[11.5px] text-warn">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          {iss}
                        </p>
                      ))}
                    </div>
                    {m.status === "processing" ? (
                      <Badge tone="info" icon={<Loader2 className="h-3.5 w-3.5 animate-spin" />}>
                        Processing
                      </Badge>
                    ) : m.status === "ready" ? (
                      <div className="flex shrink-0 items-center gap-2">
                        <Badge tone="ok" icon={<CheckCircle2 className="h-3.5 w-3.5" />}>
                          Ready
                        </Badge>
                        {m.revision_id !== published?.revision_id && (
                          <Button
                            size="sm"
                            variant="primary"
                            disabled={!can.manageModels(user)}
                            title={can.manageModels(user) ? "Make this the revision the twin and registry use" : "Requires the Supervisor or Proprietor role"}
                            loading={publish.isPending && publish.variables === m.revision_id}
                            onClick={() => publish.mutate(m.revision_id)}
                          >
                            <Rocket className="h-3.5 w-3.5" />
                            Publish
                          </Button>
                        )}
                      </div>
                    ) : (
                      <Badge tone="alarm">Failed</Badge>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>

      <Card className="mt-4 sm:mt-6">
        <CardHeader
          title="Elements & asset mapping"
          subtitle="Not every IFC element is an operational asset — spatial and representational elements stay unmapped."
          icon={<FileStack className="h-4 w-4" />}
        />
        <div className="px-5 pb-5">
          <Segmented
            className="mb-4"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: "All", count: elements.length },
              ...categories.map((c) => ({ value: c, label: titleCase(c), count: elements.filter((e) => e.category === c).length })),
            ]}
          />
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-surface-2 text-[11px] font-semibold tracking-[0.06em] text-subtle uppercase">
                <tr>
                  <th className="px-4 py-2.5">Element</th>
                  <th className="px-4 py-2.5">IFC class</th>
                  <th className="px-4 py-2.5">GlobalId</th>
                  <th className="px-4 py-2.5">Category</th>
                  <th className="px-4 py-2.5">Mapped asset</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {shown.map((e) => (
                  <tr key={e.global_id} className="hover:bg-surface-2">
                    <td className="px-4 py-3 font-medium text-ink">{e.name}</td>
                    <td className="px-4 py-3 font-mono text-xs text-muted">
                      {e.ifc_class}
                      {e.predefined_type ? `.${e.predefined_type}` : ""}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-muted">{e.global_id}</td>
                    <td className="px-4 py-3">
                      <Badge tone={e.category === "asset" ? "brand" : "neutral"}>{titleCase(e.category)}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      {e.asset_id ? (
                        <Link href={`/assets/${e.asset_id}`} className="text-xs font-semibold text-brand hover:underline">
                          {assets.get(e.asset_id)?.tag ?? e.asset_id}
                        </Link>
                      ) : (
                        <span className="text-xs text-subtle">Not managed</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Card>
    </PageContainer>
  );
}
