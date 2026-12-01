"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MapPin, X } from "lucide-react";
import { useFacility } from "@/lib/queries";
import { useUser } from "@/stores/session";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";
import { visibleNav } from "./nav";
import { useNavCounts } from "./use-nav-counts";

export function SidebarContent({ onNavigate, onClose }: { onNavigate?: () => void; onClose?: () => void }) {
  const pathname = usePathname();
  const counts = useNavCounts();
  const { data: facility } = useFacility();
  const user = useUser();

  return (
    <div className="flex h-full flex-col bg-nav text-nav-ink">
      <div className="flex h-16 items-center justify-between px-5">
        <Link href="/home" onClick={onNavigate}>
          <Logo />
        </Link>
        {onClose && (
          <button
            onClick={onClose}
            className="grid h-9 w-9 place-items-center rounded-xl text-nav-ink hover:bg-nav-2 hover:text-nav-ink-strong"
            aria-label="Close menu"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 pt-4 pb-6">
        {visibleNav(user.role).map((group) => (
          <div key={group.section} className="mb-6">
            <p className="mb-2 px-3 text-[10.5px] font-semibold tracking-[0.12em] text-nav-ink/60 uppercase">
              {group.section}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                const badge = item.badge ? counts[item.badge] : null;
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      className={cn(
                        "group relative flex h-10 items-center gap-3 rounded-xl px-3 text-[13.5px] font-medium transition-colors",
                        active ? "bg-nav-2 text-nav-ink-strong" : "hover:bg-nav-2/60 hover:text-nav-ink-strong",
                      )}
                    >
                      {active && <span className="absolute top-2.5 bottom-2.5 left-0 w-[3px] rounded-r-full bg-brand" />}
                      <Icon className={cn("h-[18px] w-[18px]", active ? "text-brand" : "text-nav-ink/80")} />
                      <span className="flex-1">{item.label}</span>
                      {badge && badge.count > 0 && (
                        <span
                          className={cn(
                            "min-w-5 rounded-full px-1.5 text-center text-[10.5px] leading-5 font-semibold tabular",
                            badge.urgent ? "bg-alarm text-white" : "bg-nav-line text-nav-ink-strong",
                          )}
                        >
                          {badge.count}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-nav-line p-4">
        <div className="rounded-2xl bg-nav-2 p-3.5">
          <p className="text-[10.5px] font-semibold tracking-[0.12em] text-nav-ink/60 uppercase">Facility</p>
          <p className="mt-1 text-sm font-semibold text-nav-ink-strong">{facility?.name ?? "—"}</p>
          <p className="mt-0.5 text-[11px]">{facility?.capacity}</p>
          <p className="mt-2 flex items-center gap-1.5 text-[11px] text-nav-ink/70">
            <MapPin className="h-3 w-3" />
            {facility?.location}
          </p>
        </div>
        <p className="mt-3 px-1 text-[10.5px] text-nav-ink/50">© Spatial Crest Limited</p>
      </div>
    </div>
  );
}
