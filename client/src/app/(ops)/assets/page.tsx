"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, Search } from "lucide-react";
import { PageContainer } from "@/components/shell/app-shell";
import { Input, Select } from "@/components/ui/form";
import { PageHeader, Skeleton } from "@/components/ui/misc";
import { ConditionBadge } from "@/components/ui/status";
import { useVisualStates } from "@/lib/hooks";
import { useAssets, useAssetStates, useElements, useFacility, useZoneName } from "@/lib/queries";
import { cn } from "@/lib/utils";

export default function AssetsPage() {
  const { data: assets, isLoading } = useAssets();
  const { data: elements = [] } = useElements();
  const { data: states = [] } = useAssetStates();
  const { data: facility } = useFacility();
  const visual = useVisualStates();
  const zone = useZoneName();
  const [q, setQ] = useState("");
  const [zoneId, setZoneId] = useState("");

  const elementOf = useMemo(() => new Map(elements.map((e) => [e.global_id, e])), [elements]);
  const stateOf = useMemo(() => new Map(states.map((s) => [s.asset_id, s])), [states]);

  const list = (assets ?? []).filter((a) => {
    const text = `${a.tag} ${a.name} ${a.asset_type} ${a.global_id} ${a.external_id ?? ""}`.toLowerCase();
    return (!q || text.includes(q.toLowerCase())) && (!zoneId || a.zone_id === zoneId);
  });

  return (
    <PageContainer>
      <PageHeader
        title="Asset registry"
        subtitle="Persistent CrestOps assets, each mapped to an IFC GlobalId in the source model."
      />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-subtle" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search tag, name, type, GlobalId…" className="pl-10" />
        </div>
        <div className="sm:w-64">
          <Select value={zoneId} onChange={(e) => setZoneId(e.target.value)} aria-label="Filter by zone">
            <option value="">All zones</option>
            {facility?.zones.map((z) => (
              <option key={z.zone_id} value={z.zone_id}>
                {z.name}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {isLoading ? (
        <Skeleton className="h-96 w-full" />
      ) : (
        <>
          {/* desktop table */}
          <div className="hidden overflow-hidden rounded-2xl border border-line bg-surface shadow-sm md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-surface-2 text-[11px] font-semibold tracking-[0.06em] text-subtle uppercase">
                <tr>
                  <th className="px-5 py-3">Asset</th>
                  <th className="px-4 py-3">Type · IFC class</th>
                  <th className="hidden px-4 py-3 lg:table-cell">Zone</th>
                  <th className="hidden px-4 py-3 xl:table-cell">GlobalId</th>
                  <th className="px-4 py-3">Open items</th>
                  <th className="px-4 py-3">Condition</th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {list.map((a) => {
                  const el = elementOf.get(a.global_id);
                  const st = stateOf.get(a.asset_id);
                  const items = (st?.open_alerts ?? 0) + (st?.open_reports ?? 0) + (st?.open_work_orders ?? 0);
                  return (
                    <tr key={a.asset_id} className="group relative transition-colors hover:bg-surface-2">
                      <td className="px-5 py-3.5">
                        <Link href={`/assets/${a.asset_id}`} className="after:absolute after:inset-0">
                          <span className="block font-semibold text-ink">{a.tag}</span>
                          <span className="block text-xs text-muted">{a.name}</span>
                        </Link>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="block text-ink">{a.asset_type}</span>
                        <span className="block font-mono text-[11px] text-muted">{el?.ifc_class}</span>
                      </td>
                      <td className="hidden px-4 py-3.5 text-muted lg:table-cell">{zone(a.zone_id)}</td>
                      <td className="hidden px-4 py-3.5 font-mono text-xs text-muted xl:table-cell">{a.global_id}</td>
                      <td className="px-4 py-3.5">
                        <span className={cn("text-xs tabular", items ? "font-semibold text-ink" : "text-subtle")}>
                          {items ? `${st?.open_alerts} alert · ${st?.open_reports} report · ${st?.open_work_orders} WO` : "—"}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <ConditionBadge condition={visual[a.global_id] ?? "normal"} />
                      </td>
                      <td className="pr-4">
                        <ChevronRight className="h-4 w-4 text-subtle transition-transform group-hover:translate-x-0.5" />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* mobile cards */}
          <ul className="space-y-2.5 md:hidden">
            {list.map((a) => (
              <li key={a.asset_id}>
                <Link href={`/assets/${a.asset_id}`} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-4 shadow-sm">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink">{a.tag}</p>
                    <p className="truncate text-xs text-muted">
                      {a.name} · {zone(a.zone_id)}
                    </p>
                  </div>
                  <ConditionBadge condition={visual[a.global_id] ?? "normal"} />
                </Link>
              </li>
            ))}
          </ul>
          {list.length === 0 && <p className="py-10 text-center text-sm text-muted">No assets match your search.</p>}
        </>
      )}
    </PageContainer>
  );
}
