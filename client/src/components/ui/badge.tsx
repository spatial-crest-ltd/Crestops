import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type Tone = "ok" | "warn" | "alarm" | "stale" | "info" | "brand" | "neutral";

const tones: Record<Tone, string> = {
  ok: "bg-ok-soft text-ok",
  warn: "bg-warn-soft text-warn",
  alarm: "bg-alarm-soft text-alarm",
  stale: "bg-stale-soft text-stale",
  info: "bg-info-soft text-info",
  brand: "bg-brand-soft text-brand",
  neutral: "bg-surface-3 text-muted",
};

export const dotTone: Record<Tone, string> = {
  ok: "bg-ok",
  warn: "bg-warn",
  alarm: "bg-alarm",
  stale: "bg-stale",
  info: "bg-info",
  brand: "bg-brand",
  neutral: "bg-subtle",
};

export function Badge({
  tone = "neutral",
  icon,
  dot,
  pulse,
  children,
  className,
}: {
  tone?: Tone;
  icon?: ReactNode;
  dot?: boolean;
  pulse?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-semibold tracking-wide whitespace-nowrap",
        tones[tone],
        className,
      )}
    >
      {dot && (
        <span className={cn("h-1.5 w-1.5 rounded-full", dotTone[tone], pulse && "pulse-dot", pulse && tones[tone].split(" ")[1])} />
      )}
      {icon}
      {children}
    </span>
  );
}
