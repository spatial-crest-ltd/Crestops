"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Box, Home, Plus, Wrench } from "lucide-react";
import { cn } from "@/lib/utils";
import { useNavCounts } from "./use-nav-counts";

/** Field-friendly bottom bar on phones, with a central "report" action. */
export function MobileNav() {
  const pathname = usePathname();
  const counts = useNavCounts();
  const items = [
    { href: "/home", label: "Home", icon: Home },
    { href: "/twin", label: "Twin", icon: Box },
    { href: "/reports/new", label: "Report", icon: Plus, primary: true },
    { href: "/alerts", label: "Alerts", icon: Bell, count: counts.alerts.count },
    { href: "/maintenance", label: "Work", icon: Wrench, count: counts.workOrders.count },
  ];
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden">
      <ul className="grid h-16 grid-cols-5">
        {items.map((it) => {
          const active = pathname === it.href || (it.href !== "/reports/new" && pathname.startsWith(`${it.href}/`));
          const Icon = it.icon;
          if (it.primary) {
            return (
              <li key={it.href} className="grid place-items-center">
                <Link
                  href={it.href}
                  className="-mt-6 grid h-14 w-14 place-items-center rounded-2xl bg-brand text-brand-ink shadow-lg shadow-brand/30"
                  aria-label="New report"
                >
                  <Icon className="h-6 w-6" />
                </Link>
              </li>
            );
          }
          return (
            <li key={it.href}>
              <Link
                href={it.href}
                className={cn(
                  "relative flex h-full flex-col items-center justify-center gap-1 text-[10.5px] font-medium",
                  active ? "text-brand" : "text-muted",
                )}
              >
                <Icon className="h-5 w-5" />
                {it.label}
                {!!it.count && (
                  <span className="absolute top-2 left-1/2 ml-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-alarm px-1 text-[9px] font-bold text-white">
                    {it.count}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
