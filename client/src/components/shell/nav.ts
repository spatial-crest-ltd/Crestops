import {
  Bell,
  Box,
  ClipboardList,
  FileStack,
  Gauge,
  Home,
  LayoutDashboard,
  Layers3,
  UsersRound,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "@/types/api";

export type BadgeKey = "alerts" | "reviews" | "workOrders";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  badge?: BadgeKey;
  /** Visible only to these roles (all roles when omitted). */
  roles?: Role[];
}

export const NAV: Array<{ section: string; items: NavItem[] }> = [
  {
    section: "Operations",
    items: [
      { href: "/home", label: "My dashboard", icon: Home },
      { href: "/overview", label: "Executive overview", icon: LayoutDashboard, roles: ["proprietor", "supervisor"] },
      { href: "/twin", label: "Digital Twin", icon: Box },
      { href: "/monitoring", label: "Live Monitoring", icon: Gauge },
      { href: "/alerts", label: "Alerts", icon: Bell, badge: "alerts" },
    ],
  },
  {
    section: "Records",
    items: [
      { href: "/assets", label: "Assets", icon: Layers3 },
      { href: "/reports", label: "Reports", icon: ClipboardList, badge: "reviews" },
      { href: "/maintenance", label: "Maintenance", icon: Wrench, badge: "workOrders" },
    ],
  },
  {
    section: "Administration",
    items: [
      { href: "/models", label: "IFC Models", icon: FileStack },
      { href: "/team", label: "Team & access", icon: UsersRound, roles: ["proprietor"] },
    ],
  },
];

export function visibleNav(role: Role) {
  return NAV.map((s) => ({ ...s, items: s.items.filter((i) => !i.roles || i.roles.includes(role)) })).filter((s) => s.items.length);
}

export const TITLES: Record<string, string> = Object.fromEntries(
  NAV.flatMap((s) => s.items.map((i) => [i.href, i.label])),
);
