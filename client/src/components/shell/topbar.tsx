"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  ChevronDown,
  FlaskConical,
  Flame,
  Home,
  KeyRound,
  LogOut,
  Menu,
  Monitor,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Sun,
  UsersRound,
} from "lucide-react";
import { Popover } from "@/components/ui/popover";
import { Avatar } from "@/components/ui/misc";
import { useLogout, useResetDemo, useSetSim, useSim } from "@/lib/queries";
import { getThemePref, setThemePref, subscribeTheme, type ThemePref } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { useLive } from "@/stores/live";
import { can, ROLE_LABEL, useSession, useUser } from "@/stores/session";
import { LogoMark } from "./logo";
import { TITLES } from "./nav";
import { useNavCounts } from "./use-nav-counts";

export function Topbar({ onMenu }: { onMenu: () => void }) {
  const pathname = usePathname();
  const root = "/" + (pathname.split("/")[1] ?? "");
  const title = pathname.startsWith("/reports/new") ? "New report" : TITLES[root] ?? "CrestOps";

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-3 border-b border-line bg-surface/85 px-4 backdrop-blur-md sm:px-6">
      <button
        onClick={onMenu}
        className="grid h-9 w-9 place-items-center rounded-xl text-muted hover:bg-surface-3 hover:text-ink lg:hidden"
        aria-label="Open menu"
      >
        <Menu className="h-5 w-5" />
      </button>
      <Link href="/twin" className="lg:hidden" aria-label="CrestOps home">
        <LogoMark className="h-8 w-8" />
      </Link>

      <div className="min-w-0 flex-1">
        <h1 className="truncate text-[15px] font-semibold text-ink sm:text-base">{title}</h1>
        <p className="hidden truncate text-[11px] text-muted sm:block">Crestfield Solar Park · Operations</p>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2">
        <span
          className="hidden h-8 items-center gap-1.5 rounded-full border border-warn/30 bg-warn-soft px-3 text-[10.5px] font-semibold tracking-wider text-warn md:inline-flex"
          title="All operational values are synthetic. The facility is fictional."
        >
          <FlaskConical className="h-3.5 w-3.5" />
          SYNTHETIC DEMO DATA
        </span>
        <ConnectionPill />
        <SimulatorMenu />
        <AlertBell />
        <UserMenu />
      </div>
    </header>
  );
}

function ConnectionPill() {
  const connection = useLive((s) => s.connection);
  const { data: sim } = useSim();
  const paused = sim?.paused;
  const state = connection !== "live" ? connection : paused ? "paused" : "live";
  const meta = {
    live: { label: "Live", cls: "text-ok", dot: "bg-ok" },
    paused: { label: "Feed paused", cls: "text-warn", dot: "bg-warn" },
    connecting: { label: "Connecting", cls: "text-muted", dot: "bg-stale" },
    offline: { label: "Offline", cls: "text-alarm", dot: "bg-alarm" },
  }[state];
  return (
    <span
      className={cn("hidden h-8 items-center gap-2 rounded-full border border-line px-3 text-xs font-medium sm:inline-flex", meta.cls)}
      title="Live data stream status"
    >
      <span className={cn("h-2 w-2 rounded-full", meta.dot, state === "live" && "pulse-dot text-ok")} />
      {meta.label}
    </span>
  );
}

function SimulatorMenu() {
  const { data: sim } = useSim();
  const setSim = useSetSim();
  const reset = useResetDemo();
  const user = useUser();
  return (
    <Popover
      className="w-80"
      trigger={({ toggle, open }) => (
        <button
          onClick={toggle}
          className={cn(
            "grid h-9 w-9 place-items-center rounded-xl text-muted hover:bg-surface-3 hover:text-ink",
            open && "bg-surface-3 text-ink",
          )}
          aria-label="Demo simulator"
          title="Demo simulator"
        >
          <FlaskConical className="h-[18px] w-[18px]" />
        </button>
      )}
    >
      {(close) => (
        <div>
          <div className="px-3 pt-2 pb-3">
            <p className="text-sm font-semibold text-ink">Demo simulator</p>
            <p className="mt-0.5 text-xs leading-relaxed text-muted">
              Synthetic telemetry for the summit scenario. Not connected to a real plant.
            </p>
          </div>
          <SimAction
            icon={<Flame className="h-4 w-4" />}
            tone="alarm"
            title={sim?.overheat ? "Inverter fault active" : "Inject inverter overheating"}
            body="SOL-INV-001 temperature rises past 70 °C and output derates."
            active={sim?.overheat}
            onClick={() => setSim.mutate({ overheat: !sim?.overheat })}
          />
          <SimAction
            icon={sim?.paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            tone="warn"
            title={sim?.paused ? "Resume sensor feed" : "Pause sensor feed"}
            body="Shows freshness degrading from Live → Stale → Offline."
            active={sim?.paused}
            onClick={() => setSim.mutate({ paused: !sim?.paused })}
          />
          {can.resetDemo(user) && (
            <>
              <div className="my-1 h-px bg-line" />
              <SimAction
                icon={<RotateCcw className="h-4 w-4" />}
                tone="neutral"
                title="Reset demo data"
                body="Restore seeded records and clear the scenario. Accounts are kept."
                onClick={() => {
                  if (confirm("Reset all demo records to the seeded state?")) {
                    reset.mutate();
                    close();
                  }
                }}
              />
            </>
          )}
        </div>
      )}
    </Popover>
  );
}

function SimAction({
  icon,
  title,
  body,
  onClick,
  active,
  tone,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
  onClick: () => void;
  active?: boolean;
  tone: "alarm" | "warn" | "neutral";
}) {
  const toneCls = { alarm: "bg-alarm-soft text-alarm", warn: "bg-warn-soft text-warn", neutral: "bg-surface-3 text-muted" }[tone];
  return (
    <button onClick={onClick} className="flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-surface-2">
      <span className={cn("mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg", toneCls)}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-sm font-medium text-ink">
          {title}
          {active && <span className="rounded-full bg-ink px-1.5 text-[9.5px] font-semibold text-surface">ON</span>}
        </span>
        <span className="block text-xs leading-relaxed text-muted">{body}</span>
      </span>
    </button>
  );
}

function AlertBell() {
  const { alerts } = useNavCounts();
  return (
    <Link
      href="/alerts"
      className="relative grid h-9 w-9 place-items-center rounded-xl text-muted hover:bg-surface-3 hover:text-ink"
      aria-label={`Alerts (${alerts.count} active)`}
    >
      <Bell className="h-[18px] w-[18px]" />
      {alerts.count > 0 && (
        <span
          className={cn(
            "absolute top-1 right-1 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[9.5px] font-bold text-white ring-2 ring-surface",
            alerts.urgent ? "bg-alarm" : "bg-warn",
          )}
        >
          {alerts.count}
        </span>
      )}
    </Link>
  );
}

function UserMenu() {
  const user = useUser();
  const router = useRouter();
  const logout = useLogout();
  const theme = useSyncExternalStore<ThemePref>(subscribeTheme, getThemePref, () => "system");
  const item = "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-ink hover:bg-surface-2";

  return (
    <Popover
      trigger={({ toggle }) => (
        <button onClick={toggle} className="flex items-center gap-2 rounded-xl p-1 hover:bg-surface-3 sm:pr-2">
          <Avatar name={user.name} />
          <span className="hidden text-left leading-tight xl:block">
            <span className="block text-xs font-semibold text-ink">{user.name}</span>
            <span className="block text-[10.5px] text-muted">{ROLE_LABEL[user.role]}</span>
          </span>
          <ChevronDown className="hidden h-3.5 w-3.5 text-subtle sm:block" />
        </button>
      )}
    >
      {(close) => (
        <div>
          <div className="flex items-center gap-3 px-3 pt-2 pb-3">
            <Avatar name={user.name} className="h-10 w-10 text-xs" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
              <p className="truncate text-[11.5px] text-muted">{user.email}</p>
              <span className="mt-1 inline-block rounded-full bg-brand-soft px-2 py-0.5 text-[10.5px] font-semibold text-brand">
                {ROLE_LABEL[user.role]}
              </span>
            </div>
          </div>
          <div className="h-px bg-line" />
          <div className="py-1">
            <Link href="/home" onClick={close} className={item}>
              <Home className="h-4 w-4 text-subtle" /> My dashboard
            </Link>
            {can.manageTeam(user) && (
              <Link href="/team" onClick={close} className={item}>
                <UsersRound className="h-4 w-4 text-subtle" /> Team & access
              </Link>
            )}
            <Link href="/change-password?next=/home" onClick={close} className={item}>
              <KeyRound className="h-4 w-4 text-subtle" /> Change password
            </Link>
          </div>
          <div className="mb-2 h-px bg-line" />
          <p className="px-3 pb-1.5 text-[10.5px] font-semibold tracking-[0.1em] text-subtle uppercase">Theme</p>
          <div className="grid grid-cols-3 gap-1 px-1 pb-1">
            {(
              [
                ["light", Sun, "Light"],
                ["dark", Moon, "Dark"],
                ["system", Monitor, "Auto"],
              ] as const
            ).map(([value, Icon, label]) => (
              <button
                key={value}
                onClick={() => setThemePref(value)}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-xl py-2 text-[11px] font-medium",
                  theme === value ? "bg-brand-soft text-brand" : "text-muted hover:bg-surface-2",
                )}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            ))}
          </div>
          <div className="my-1 h-px bg-line" />
          <button
            className={cn(item, "text-alarm")}
            disabled={logout.isPending}
            onClick={() =>
              logout.mutate(undefined, {
                onSettled: () => {
                  close();
                  useSession.getState().setUser(null);
                  router.replace("/login");
                },
              })
            }
          >
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        </div>
      )}
    </Popover>
  );
}
