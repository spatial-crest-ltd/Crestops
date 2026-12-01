"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Incident, PowerPoint } from "@/lib/analytics";
import { fmt } from "@/lib/utils";

const H = 280;
const M = { top: 16, right: 16, bottom: 28, left: 48 };

/** Actual vs expected plant output (one kW axis) with incident bands and a hover crosshair. */
export function PowerChart({
  points,
  incidents,
  window,
}: {
  points: PowerPoint[];
  incidents: Incident[];
  window: { start: number; end: number };
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(280, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const iw = width - M.left - M.right;
  const ih = H - M.top - M.bottom;
  const yMax = 1100;

  const x = (t: number) => M.left + ((t - window.start) / (window.end - window.start)) * iw;
  const y = (v: number) => M.top + ih - (v / yMax) * ih;

  const paths = useMemo(() => {
    if (points.length < 2) return null;
    const line = (key: "actual" | "expected") =>
      points.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p[key]).toFixed(1)}`).join("");
    const actual = line("actual");
    const area = `${actual}L${x(points[points.length - 1].t).toFixed(1)},${y(0)}L${x(points[0].t).toFixed(1)},${y(0)}Z`;
    return { actual, expected: line("expected"), area };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, width]);

  const hours = [6, 8, 10, 12, 14, 16, 18];
  const ticks = [0, 250, 500, 750, 1000];
  const hp = hover !== null ? points[hover] : null;

  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const rect = (e.currentTarget as SVGRectElement).getBoundingClientRect();
    const px = e.clientX - rect.left;
    const t = window.start + (px / iw) * (window.end - window.start);
    let best = 0;
    for (let i = 1; i < points.length; i++) if (Math.abs(points[i].t - t) < Math.abs(points[best].t - t)) best = i;
    setHover(points.length ? best : null);
  };

  return (
    <div ref={wrap} className="relative w-full">
      <svg width={width} height={H} className="block" role="img" aria-label="Plant AC output today, actual versus expected">
        {/* grid + y axis */}
        {ticks.map((v) => (
          <g key={v}>
            <line x1={M.left} x2={width - M.right} y1={y(v)} y2={y(v)} stroke="var(--chart-grid)" strokeWidth={1} />
            <text x={M.left - 10} y={y(v)} textAnchor="end" dominantBaseline="middle" className="fill-subtle text-[10.5px] tabular">
              {v === 0 ? "0" : `${v}`}
            </text>
          </g>
        ))}
        <text x={M.left - 10} y={M.top - 6} textAnchor="end" className="fill-subtle text-[10px]">
          kW
        </text>
        {hours.map((h) => {
          const t = window.start + (h - 6) * 3600_000;
          return (
            <text key={h} x={x(t)} y={H - 8} textAnchor="middle" className="fill-subtle text-[10.5px] tabular">
              {String(h).padStart(2, "0")}:00
            </text>
          );
        })}

        {/* incident bands */}
        {incidents.map((inc) => {
          const x0 = x(Math.max(inc.start, window.start));
          const x1 = x(Math.min(inc.end, window.end));
          if (x1 <= x0) return null;
          return (
            <g key={inc.alert.alert_id}>
              <rect x={x0} y={M.top} width={Math.max(2, x1 - x0)} height={ih} fill="var(--alarm)" opacity={0.08} />
              <line x1={x0} x2={x0} y1={M.top} y2={M.top + ih} stroke="var(--alarm)" strokeWidth={1} strokeDasharray="3 3" opacity={0.6} />
              <text x={x0 + 6} y={M.top + 12} className="fill-alarm text-[10.5px] font-medium">
                {inc.alert.asset_id} incident
              </text>
            </g>
          );
        })}

        {paths && (
          <>
            <defs>
              <linearGradient id="pc-area" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--chart-1)" stopOpacity="0.22" />
                <stop offset="1" stopColor="var(--chart-1)" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <path d={paths.area} fill="url(#pc-area)" />
            <path d={paths.expected} fill="none" stroke="var(--chart-2)" strokeWidth={2} strokeDasharray="5 4" strokeLinecap="round" />
            <path d={paths.actual} fill="none" stroke="var(--chart-1)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          </>
        )}

        {/* crosshair */}
        {hp && (
          <g pointerEvents="none">
            <line x1={x(hp.t)} x2={x(hp.t)} y1={M.top} y2={M.top + ih} stroke="var(--line-strong)" strokeWidth={1} />
            <circle cx={x(hp.t)} cy={y(hp.expected)} r={4} fill="var(--chart-2)" stroke="var(--surface)" strokeWidth={2} />
            <circle cx={x(hp.t)} cy={y(hp.actual)} r={4.5} fill="var(--chart-1)" stroke="var(--surface)" strokeWidth={2} />
          </g>
        )}
        <rect
          x={M.left}
          y={M.top}
          width={iw}
          height={ih}
          fill="transparent"
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
        />
      </svg>

      {hp && (
        <div
          className="pointer-events-none absolute top-2 z-10 w-44 rounded-xl border border-line bg-surface px-3 py-2.5 text-xs shadow-lg"
          style={{ left: Math.min(Math.max(x(hp.t) + 12, 0), width - 184) }}
        >
          <p className="font-semibold text-ink tabular">{fmt.shortTime(new Date(hp.t).toISOString())}</p>
          <p className="mt-1.5 flex items-center justify-between gap-2 text-muted">
            <span className="flex items-center gap-1.5">
              <span className="h-0.5 w-3 rounded bg-[var(--chart-1)]" />
              Actual
            </span>
            <span className="font-medium text-ink tabular">{fmt.number(hp.actual)} kW</span>
          </p>
          <p className="mt-1 flex items-center justify-between gap-2 text-muted">
            <span className="flex items-center gap-1.5">
              <span className="h-0.5 w-3 rounded border-t-2 border-dashed border-[var(--chart-2)]" />
              Expected
            </span>
            <span className="font-medium text-ink tabular">{fmt.number(hp.expected)} kW</span>
          </p>
        </div>
      )}
    </div>
  );
}
