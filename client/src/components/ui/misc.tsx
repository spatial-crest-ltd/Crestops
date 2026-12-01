"use client";

import { useState, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";
import { cn, initials } from "@/lib/utils";

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-lg bg-surface-3", className)} />;
}

export function EmptyState({
  icon,
  title,
  body,
  action,
  className,
}: {
  icon: ReactNode;
  title: string;
  body?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center px-6 py-12 text-center", className)}>
      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-surface-3 text-subtle">{icon}</span>
      <p className="mt-4 text-sm font-semibold text-ink">{title}</p>
      {body && <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  const hue = [...name].reduce((h, c) => h + c.charCodeAt(0), 0) % 4;
  const palette = ["bg-brand-soft text-brand", "bg-info-soft text-info", "bg-warn-soft text-warn", "bg-ok-soft text-ok"];
  return (
    <span
      className={cn(
        "grid h-8 w-8 shrink-0 place-items-center rounded-full text-[11px] font-semibold",
        palette[hue],
        className,
      )}
      aria-hidden
    >
      {initials(name)}
    </span>
  );
}

export function CopyText({ value, className }: { value: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard?.writeText(value).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1200);
        });
      }}
      className={cn("group inline-flex min-w-0 items-center gap-1.5 font-mono text-xs text-ink", className)}
      title="Copy"
    >
      <span className="truncate">{value}</span>
      {done ? (
        <Check className="h-3.5 w-3.5 shrink-0 text-ok" />
      ) : (
        <Copy className="h-3.5 w-3.5 shrink-0 text-subtle opacity-0 transition-opacity group-hover:opacity-100" />
      )}
    </button>
  );
}

export function DefList({ items, className }: { items: Array<[string, ReactNode]>; className?: string }) {
  return (
    <dl className={cn("divide-y divide-line", className)}>
      {items.map(([k, v]) => (
        <div key={k} className="grid grid-cols-[minmax(110px,40%)_1fr] gap-3 py-2.5 text-sm">
          <dt className="text-xs text-muted">{k}</dt>
          <dd className="min-w-0 text-right text-xs font-medium break-words text-ink">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
