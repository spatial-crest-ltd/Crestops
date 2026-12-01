"use client";

import { useMemo } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  BatteryCharging,
  Bell,
  Gauge,
  Sun,
  Timer,
  TrendingDown,
  Wrench,
  Zap,
} from "lucide-react";
import { Timeline } from "@/components/asset/timeline";
import { PowerChart } from "@/components/charts/power-chart";
import { PageContainer } from "@/components/shell/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, PageHeader, Skeleton } from "@/components/ui/misc";
import { StatTile } from "@/components/ui/stat";
import { ConditionBadge } from "@/components/ui/status";
import { mttrHours, powerProfile } from "@/lib/analytics";
import { useNow, useVisualStates } from "@/lib/hooks";
import { useAlerts, useAssets, useEvents, useFacility, useWorkOrders } from "@/lib/queries";
import { durationLabel, fmt } from "@/lib/utils";
import { useLive } from "@/stores/live";

export function OverviewView() {
  const now = useNow();
  // Re-derive the profile once a minute, not every clock tick.
  const minute = Math.floor(now / 60_000);
  const { data: facility } = useFacility();
  const { data: alerts = [] } = useAlerts();
  const { data: wos = [] } = useWorkOrders();
  const { data: events = [] } = useEvents();
  const { data: assets = [] } = useAssets();
  const visual = useVisualStates();

  const inv1 = useLive((s) => s.latest["SOL-INV-001.ac_power"]);
  const inv2 = useLive((s) => s.latest["SOL-INV-002.ac_power"]);
  const irr = useLive((s) => s.latest["WS-001.irradiance"]);
  const soc = useLive((s) => s.latest["BESS-001.soc"]);

  const profile = useMemo(
    () => (minute ? powerProfile(minute * 60_000, alerts) : null),
    [minute, alerts],
  );
  const mttr = mttrHours(wos);
  const activeAlerts = alerts.filter((a) => a.status !== "resolved");
  const openWos = wos.filter((w) => !["completed", "closed"].includes(w.status));
  const output = (inv1?.value ?? 0) + (inv2?.value ?? 0);
  const lostToday = profile?.incidents.reduce((s, i) => s + i.lostKwh, 0) ?? 0;

  const health = useMemo(() => {
    const rank = { alarm: 0, warning: 1, maintenance: 2, offline: 3, stale: 4, normal: 5, unmanaged: 6 } as const;
    return assets
      .map((a) => ({ a, s: visual[a.global_id] ?? "normal" }))
      .sort((x, y) => rank[x.s] - rank[y.s])
      .slice(0, 6);
  }, [assets, visual]);

  return (
    <PageContainer>
      <PageHeader
        title="Operations overview"
        subtitle={
          facility ? (
            <>
              {facility.name} · {facility.capacity} ·{" "}
              <span className="font-medium text-warn">synthetic demonstration data</span>
            </>
          ) : (
            "Loading facility…"
          )
        }
        actions={
          <ButtonLink href="/twin" variant="primary">
            Open digital twin
            <ArrowUpRight className="h-4 w-4" />
          </ButtonLink>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-6">
        <StatTile
          label="Plant output"
          value={inv1 ? fmt.number(output) : "—"}
          unit="kW"
          icon={<Zap className="h-4 w-4" />}
          foot="Live · sum of inverter AC"
        />
        <StatTile
          label="Energy today"
          value={profile ? fmt.number(profile.energyKwh / 1000, 2) : "—"}
          unit="MWh"
          icon={<Activity className="h-4 w-4" />}
          tone="info"
          foot={profile ? `${fmt.number((profile.energyKwh / Math.max(1, profile.expectedKwh)) * 100, 1)}% of expected` : " "}
        />
        <StatTile
          label="Availability"
          value={profile ? fmt.number(profile.availability * 100, 1) : "—"}
          unit="%"
          icon={<Gauge className="h-4 w-4" />}
          tone="ok"
          foot="Today, energy-weighted"
        />
        <StatTile
          label="Active alerts"
          value={activeAlerts.length}
          icon={<Bell className="h-4 w-4" />}
          tone={activeAlerts.some((a) => a.severity === "critical") ? "alarm" : activeAlerts.length ? "warn" : "ok"}
          foot={
            <Link href="/alerts" className="font-medium text-brand hover:underline">
              {activeAlerts.filter((a) => a.status === "open").length} unacknowledged
            </Link>
          }
        />
        <StatTile
          label="Open work orders"
          value={openWos.length}
          icon={<Wrench className="h-4 w-4" />}
          tone="info"
          foot={mttr !== null ? `MTTR ${fmt.number(mttr, 1)} h` : "No completed work yet"}
        />
        <StatTile
          label="Irradiance"
          value={irr ? fmt.number(irr.value) : "—"}
          unit="W/m²"
          icon={<Sun className="h-4 w-4" />}
          tone="warn"
          foot={soc ? `BESS at ${fmt.number(soc.value, 1)}% SoC` : " "}
        />
      </div>

      <div className="mt-4 grid gap-4 sm:mt-6 sm:gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            title="Plant output today"
            subtitle="AC power, 10-minute resolution · synthetic"
            icon={<Activity className="h-4 w-4" />}
            action={
              <div className="hidden items-center gap-4 text-[11.5px] text-muted sm:flex">
                <span className="flex items-center gap-1.5">
                  <span className="h-0.5 w-4 rounded bg-[var(--chart-1)]" /> Actual
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-4 border-t-2 border-dashed border-[var(--chart-2)]" /> Expected (clear-sky)
                </span>
              </div>
            }
          />
          <div className="px-3 pb-4 sm:px-5">
            {profile ? (
              <PowerChart points={profile.points} incidents={profile.incidents} window={profile.window} />
            ) : (
              <Skeleton className="h-[280px] w-full" />
            )}
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Asset health"
            subtitle="Worst condition first"
            icon={<BatteryCharging className="h-4 w-4" />}
            action={
              <Link href="/assets" className="text-xs font-medium text-brand hover:underline">
                All assets
              </Link>
            }
          />
          <ul className="divide-y divide-line px-5 pb-2">
            {health.map(({ a, s }) => (
              <li key={a.asset_id}>
                <Link href={`/assets/${a.asset_id}`} className="flex items-center justify-between gap-3 py-3 hover:opacity-80">
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-semibold text-ink">{a.tag}</span>
                    <span className="block truncate text-[11px] text-muted">{a.name}</span>
                  </span>
                  <ConditionBadge condition={s} />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 sm:mt-6 sm:gap-6 xl:grid-cols-3">
        <Card>
          <CardHeader title="Incident impact" subtitle="Inverter events today · synthetic" icon={<TrendingDown className="h-4 w-4" />} />
          <div className="px-5 pb-5">
            {profile && profile.incidents.length ? (
              <div className="space-y-3">
                {profile.incidents.map((i) => (
                  <div key={i.alert.alert_id} className="rounded-xl border border-line bg-surface-2 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-ink">{i.alert.asset_id}</p>
                      <span className={i.ongoing ? "text-xs font-medium text-alarm" : "text-xs font-medium text-ok"}>
                        {i.ongoing ? "Ongoing" : "Resolved"}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted">{i.alert.rule}</p>
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <div>
                        <p className="text-[11px] text-subtle">Derated for</p>
                        <p className="flex items-center gap-1 text-sm font-semibold text-ink">
                          <Timer className="h-3.5 w-3.5 text-subtle" />
                          {durationLabel(i.end - i.start)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-subtle">Energy lost</p>
                        <p className="text-sm font-semibold text-alarm tabular">{fmt.number(i.lostKwh, 1)} kWh</p>
                      </div>
                    </div>
                  </div>
                ))}
                <p className="text-[11px] text-subtle">Total today: {fmt.number(lostToday, 1)} kWh below expected.</p>
              </div>
            ) : (
              <EmptyState
                className="py-8"
                icon={<TrendingDown className="h-5 w-5" />}
                title="No incidents today"
                body="Critical inverter events and their downtime and energy impact appear here."
              />
            )}
          </div>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader
            title="Recent activity"
            subtitle="Machine and human events across the facility"
            icon={<Activity className="h-4 w-4" />}
          />
          <div className="px-5 pb-5">
            {events.length ? <Timeline events={events} limit={7} showAsset /> : <Skeleton className="h-48 w-full" />}
          </div>
        </Card>
      </div>
    </PageContainer>
  );
}
