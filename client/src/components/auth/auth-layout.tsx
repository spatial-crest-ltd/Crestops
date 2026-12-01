import type { ReactNode } from "react";
import { Activity, Boxes, ShieldCheck, Users } from "lucide-react";
import { LogoMark } from "@/components/shell/logo";

const POINTS = [
  { icon: Boxes, title: "IFC-native identity", body: "Every element resolves to a persistent asset record — never a mesh name." },
  { icon: Activity, title: "Live, honest telemetry", body: "Source, timestamp and freshness on every value. Stale data never looks live." },
  { icon: Users, title: "People are a data source", body: "Field reports, reviews and work orders on the same asset timeline." },
];

/** Split layout for sign-in screens: brand story on large screens, compact header on phones. */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh bg-canvas lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <aside className="relative hidden overflow-hidden bg-nav text-nav-ink lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
        <PanelArt />
        <div className="relative flex items-center gap-3">
          <LogoMark className="h-11 w-11" />
          <div className="leading-tight">
            <p className="text-lg font-semibold tracking-[0.16em] text-nav-ink-strong">CRESTOPS</p>
            <p className="text-xs">by Spatial Crest</p>
          </div>
        </div>

        <div className="relative max-w-lg">
          <h1 className="text-[34px] leading-[1.15] font-semibold tracking-tight text-nav-ink-strong xl:text-[40px]">
            The living digital twin for critical infrastructure.
          </h1>
          <p className="mt-4 text-[15px] leading-relaxed text-nav-ink">
            Engineering models, live operational data and people-generated knowledge — connected on one asset record.
          </p>
          <ul className="mt-10 space-y-5">
            {POINTS.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex gap-4">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-nav-2 text-brand ring-1 ring-nav-line">
                  <Icon className="h-5 w-5" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-nav-ink-strong">{title}</span>
                  <span className="block text-[13px] leading-relaxed">{body}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative flex items-center gap-2 text-xs text-nav-ink/70">
          <ShieldCheck className="h-4 w-4" />
          Decision support only — not a safety system or SCADA replacement. Demo data is synthetic.
        </p>
      </aside>

      <main className="flex flex-col px-5 py-8 sm:px-10">
        <div className="flex items-center gap-3 lg:hidden">
          <LogoMark className="h-9 w-9" />
          <p className="text-[15px] font-semibold tracking-[0.14em] text-ink">CRESTOPS</p>
        </div>
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-[400px]">{children}</div>
        </div>
        <p className="text-center text-[11px] text-subtle">© Spatial Crest Limited · CrestOps</p>
      </main>
    </div>
  );
}

/** Quiet isometric PV-array motif for the brand panel. */
function PanelArt() {
  const rows = Array.from({ length: 7 }, (_, r) => r);
  const cols = Array.from({ length: 6 }, (_, c) => c);
  return (
    <svg className="pointer-events-none absolute -right-24 -bottom-16 w-[680px] opacity-[0.22]" viewBox="0 0 680 460" aria-hidden>
      <defs>
        <linearGradient id="pv" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2dd4bf" />
          <stop offset="1" stopColor="#1e3a8a" />
        </linearGradient>
      </defs>
      {rows.map((r) =>
        cols.map((c) => {
          const x = 60 + c * 92 - r * 34;
          const y = 60 + r * 52 + c * 10;
          return <path key={`${r}-${c}`} d={`M${x} ${y} l70 -8 l-26 30 l-70 8 Z`} fill="url(#pv)" stroke="#5eead4" strokeOpacity=".5" strokeWidth=".8" />;
        }),
      )}
    </svg>
  );
}
