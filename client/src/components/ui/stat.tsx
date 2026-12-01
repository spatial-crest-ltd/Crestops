import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function StatTile({
  label,
  value,
  unit,
  icon,
  foot,
  tone = "brand",
  className,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  icon: ReactNode;
  foot?: ReactNode;
  tone?: "brand" | "ok" | "warn" | "alarm" | "info";
  className?: string;
}) {
  const toneCls = {
    brand: "bg-brand-soft text-brand",
    ok: "bg-ok-soft text-ok",
    warn: "bg-warn-soft text-warn",
    alarm: "bg-alarm-soft text-alarm",
    info: "bg-info-soft text-info",
  }[tone];
  return (
    <div className={cn("rounded-2xl border border-line bg-surface p-4 shadow-sm sm:p-5", className)}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-medium text-muted">{label}</p>
        <span className={cn("grid h-8 w-8 place-items-center rounded-xl", toneCls)}>{icon}</span>
      </div>
      <p className="mt-3 flex items-baseline gap-1.5">
        <span className="text-[26px] leading-none font-semibold tracking-tight text-ink tabular">{value}</span>
        {unit && <span className="text-sm font-medium text-muted">{unit}</span>}
      </p>
      {foot && <div className="mt-2 text-[11.5px] text-muted">{foot}</div>}
    </div>
  );
}
