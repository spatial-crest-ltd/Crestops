"use client";

import { useMemo } from "react";
import { Activity, Bell, FileStack, Gauge, KeyRound, LayoutDashboard, ShieldCheck, UserPlus, Users, Wrench, Zap } from "lucide-react";
import { Timeline } from "@/components/asset/timeline";
import { PageContainer } from "@/components/shell/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { Avatar } from "@/components/ui/misc";
import { StatTile } from "@/components/ui/stat";
import { powerProfile } from "@/lib/analytics";
import { useNow } from "@/lib/hooks";
import { useAlerts, useEvents, useReports, useTeam, useWorkOrders } from "@/lib/queries";
import { ago, fmt } from "@/lib/utils";
import { useLive } from "@/stores/live";
import { ROLE_LABEL } from "@/stores/session";
import type { Role } from "@/types/api";
import { HomeHeader, ListCard, RowLink } from "./home-kit";

const ROLE_ORDER: Role[] = ["proprietor", "supervisor", "operator", "technician"];

/** Owner's view: business-level performance plus who has access and what is waiting. */
export function ProprietorHome() {
  const now = useNow();
  const minute = Math.floor(now / 60_000);
  const { data: alerts = [] } = useAlerts();
  const { data: wos = [] } = useWorkOrders();
  const { data: reports = [] } = useReports();
  const { data: events = [] } = useEvents();
  const { data: team = [] } = useTeam();
  const inv1 = useLive((s) => s.latest["SOL-INV-001.ac_power"]);
  const inv2 = useLive((s) => s.latest["SOL-INV-002.ac_power"]);

  const profile = useMemo(() => (minute ? powerProfile(minute * 60_000, alerts) : null), [minute, alerts]);
  const activeAlerts = alerts.filter((a) => a.status !== "resolved");
  const pendingReviews = reports.filter((r) => r.status === "submitted" || r.status === "under_review").length;
  const awaitingClose = wos.filter((w) => w.status === "completed").length;
  const openWos = wos.filter((w) => !["completed", "closed"].includes(w.status)).length;

  const active = team.filter((u) => u.active !== false);
  const byRole = ROLE_ORDER.map((role) => ({ role, count: active.filter((u) => u.role === role).length }));
  const pendingSetup = active.filter((u) => u.must_change_password);
  const recentLogins = [...active].filter((u) => u.last_login_at).sort((a, b) => (b.last_login_at ?? "").localeCompare(a.last_login_at ?? "")).slice(0, 4);

  return (
    <PageContainer>
      <HomeHeader
        subtitle="Facility performance, operational risk and who has access — at a glance."
        actions={
          <>
            <ButtonLink href="/team">
              <UserPlus className="h-4 w-4" /> Add team member
            </ButtonLink>
            <ButtonLink href="/overview" variant="primary">
              <LayoutDashboard className="h-4 w-4" /> Executive overview
            </ButtonLink>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatTile label="Plant output" value={inv1 ? fmt.number((inv1?.value ?? 0) + (inv2?.value ?? 0)) : "—"} unit="kW" icon={<Zap className="h-4 w-4" />} foot="Live · inverter AC" />
        <StatTile label="Energy today" value={profile ? fmt.number(profile.energyKwh / 1000, 2) : "—"} unit="MWh" icon={<Activity className="h-4 w-4" />} tone="info" foot={profile ? `${fmt.number((profile.energyKwh / Math.max(1, profile.expectedKwh)) * 100, 1)}% of expected · synthetic` : " "} />
        <StatTile label="Availability" value={profile ? fmt.number(profile.availability * 100, 1) : "—"} unit="%" icon={<Gauge className="h-4 w-4" />} tone="ok" foot="Today · synthetic" />
        <StatTile label="Active alerts" value={activeAlerts.length} icon={<Bell className="h-4 w-4" />} tone={activeAlerts.some((a) => a.severity === "critical") ? "alarm" : activeAlerts.length ? "warn" : "ok"} foot={`${activeAlerts.filter((a) => a.status === "open").length} unacknowledged`} />
      </div>

      <div className="mt-4 grid gap-4 sm:mt-6 sm:gap-6 xl:grid-cols-3">
        <ListCard title="Team & access" subtitle={`${active.length} active accounts`} icon={<Users className="h-4 w-4" />} href="/team" hrefLabel="Manage">
          <div className="grid grid-cols-2 gap-2">
            {byRole.map(({ role, count }) => (
              <div key={role} className="rounded-xl border border-line bg-surface-2 px-3 py-2.5">
                <p className="text-xl font-semibold text-ink tabular">{count}</p>
                <p className="text-[11px] text-muted">{ROLE_LABEL[role]}{count === 1 ? "" : "s"}</p>
              </div>
            ))}
          </div>
          {pendingSetup.length > 0 && (
            <p className="mt-3 flex items-start gap-2 rounded-xl bg-warn-soft px-3 py-2.5 text-[12px] text-warn">
              <KeyRound className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {pendingSetup.length} account{pendingSetup.length > 1 ? "s" : ""} still on a temporary password: {pendingSetup.map((u) => u.name).join(", ")}
            </p>
          )}
          <p className="mt-4 mb-2 text-[11px] font-semibold tracking-[0.08em] text-subtle uppercase">Recent sign-ins</p>
          <ul className="space-y-2">
            {recentLogins.map((u) => (
              <li key={u.user_id} className="flex items-center gap-2.5">
                <Avatar name={u.name} className="h-7 w-7 text-[10px]" />
                <span className="min-w-0 flex-1 truncate text-[13px] text-ink">{u.name}</span>
                <span className="text-[11px] text-muted">{u.last_login_at ? ago(u.last_login_at, now) : "—"}</span>
              </li>
            ))}
          </ul>
        </ListCard>

        <ListCard title="Waiting on decisions" subtitle="Across the team" icon={<ShieldCheck className="h-4 w-4" />}>
          <ul className="divide-y divide-line">
            {[
              { href: "/reports", label: "Field reports to review", value: pendingReviews, icon: <ShieldCheck className="h-4 w-4" /> },
              { href: "/maintenance", label: "Completed work to approve", value: awaitingClose, icon: <Wrench className="h-4 w-4" /> },
              { href: "/maintenance", label: "Open work orders", value: openWos, icon: <Wrench className="h-4 w-4" /> },
              { href: "/alerts", label: "Unacknowledged alerts", value: activeAlerts.filter((a) => a.status === "open").length, icon: <Bell className="h-4 w-4" /> },
              { href: "/models", label: "IFC model revisions", value: undefined, icon: <FileStack className="h-4 w-4" /> },
            ].map((row) => (
              <li key={row.label}>
                <RowLink href={row.href}>
                  <span className="flex items-center gap-3 text-[13px] text-ink">
                    <span className="text-subtle">{row.icon}</span>
                    {row.label}
                  </span>
                  {row.value !== undefined && <span className="text-lg font-semibold text-ink tabular">{row.value}</span>}
                </RowLink>
              </li>
            ))}
          </ul>
        </ListCard>

        <ListCard title="Recent activity" subtitle="Machine and human events" icon={<Activity className="h-4 w-4" />}>
          <Timeline events={events} limit={5} showAsset />
        </ListCard>
      </div>
    </PageContainer>
  );
}
