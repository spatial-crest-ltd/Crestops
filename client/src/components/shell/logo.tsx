import { useId } from "react";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  // Unique per instance: a shared id breaks when the other copy sits in a display:none subtree.
  const gid = useId();
  return (
    <svg viewBox="0 0 36 36" className={cn("h-9 w-9", className)} aria-hidden>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2dd4bf" />
          <stop offset="1" stopColor="#0a7f7b" />
        </linearGradient>
      </defs>
      <rect width="36" height="36" rx="10" fill={`url(#${gid})`} />
      <path d="M7 24.5 14 14l4.5 6.5L22 16l7 8.5" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="22" cy="10.5" r="2.2" fill="#fff" fillOpacity=".9" />
    </svg>
  );
}

export function Logo({ subtitle = true }: { subtitle?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <LogoMark />
      <div className="leading-tight">
        <p className="text-[15px] font-semibold tracking-[0.14em] text-nav-ink-strong">CRESTOPS</p>
        {subtitle && <p className="text-[10.5px] text-nav-ink">Digital Twin · Asset Intelligence</p>}
      </div>
    </div>
  );
}
