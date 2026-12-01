"use client";

import { useAlerts, useReports, useWorkOrders } from "@/lib/queries";
import type { BadgeKey } from "./nav";

export function useNavCounts(): Record<BadgeKey, { count: number; urgent: boolean }> {
  const { data: alerts = [] } = useAlerts();
  const { data: reports = [] } = useReports();
  const { data: wos = [] } = useWorkOrders();
  const openAlerts = alerts.filter((a) => a.status !== "resolved");
  return {
    alerts: {
      count: openAlerts.length,
      urgent: openAlerts.some((a) => a.status === "open" && a.severity === "critical"),
    },
    reviews: {
      count: reports.filter((r) => r.status === "submitted" || r.status === "under_review").length,
      urgent: false,
    },
    workOrders: {
      count: wos.filter((w) => !["completed", "closed"].includes(w.status)).length,
      urgent: wos.some((w) => w.priority === "urgent" && !["completed", "closed"].includes(w.status)),
    },
  };
}
