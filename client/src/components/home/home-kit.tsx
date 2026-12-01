"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/card";
import { useNow } from "@/lib/hooks";
import { useFacility } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { ROLE_LABEL, useUser } from "@/stores/session";

export function HomeHeader({ subtitle, actions }: { subtitle: string; actions?: ReactNode }) {
  const user = useUser();
  const now = useNow();
  const { data: facility } = useFacility();
  const hour = now ? new Date(now).getHours() : 12;
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const first = user.name.split(" ")[0];
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-xs font-medium text-muted">
          <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[10.5px] font-semibold text-brand">{ROLE_LABEL[user.role]}</span>
          {facility?.name}
        </p>
        <h1 className="mt-2 text-xl font-semibold tracking-tight text-ink sm:text-2xl">
          {greeting}, {first}
        </h1>
        <p className="mt-1 text-sm text-muted">{subtitle}</p>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/** Card with a title, an optional "see all" link and a list body. */
export function ListCard({
  title,
  subtitle,
  icon,
  href,
  hrefLabel = "View all",
  count,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  icon: ReactNode;
  href?: string;
  hrefLabel?: string;
  count?: number;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn("flex flex-col", className)}>
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            {title}
            {count !== undefined && (
              <span className="rounded-full bg-surface-3 px-2 text-[11px] font-semibold text-muted tabular">{count}</span>
            )}
          </span>
        }
        subtitle={subtitle}
        icon={icon}
        action={
          href && (
            <Link href={href} className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline">
              {hrefLabel}
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          )
        }
      />
      <div className="flex-1 px-5 pb-4">{children}</div>
    </Card>
  );
}

export function EmptyRow({ icon, text }: { icon: ReactNode; text: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-dashed border-line-strong px-4 py-5 text-sm text-muted">
      <span className="text-ok">{icon}</span>
      {text}
    </div>
  );
}

export function RowLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <Link href={href} className={cn("flex items-center justify-between gap-3 rounded-xl px-2 py-3 hover:bg-surface-2", className)}>
      {children}
    </Link>
  );
}
