"use client";

import { useId, useMemo } from "react";

/** Single-series trend; the card's title names the series, so no legend. */
export function Sparkline({
  values,
  className,
  color = "var(--chart-1)",
  threshold,
  range,
  height = 36,
}: {
  values: number[];
  className?: string;
  color?: string;
  threshold?: number;
  range?: [number, number];
  height?: number;
}) {
  const id = useId();
  const W = 120;
  const H = height;
  const { line, area, ty } = useMemo(() => {
    if (values.length < 2) return { line: "", area: "", ty: null as number | null };
    let min = Math.min(...values);
    let max = Math.max(...values);
    if (threshold !== undefined) {
      min = Math.min(min, threshold);
      max = Math.max(max, threshold);
    }
    if (range) {
      min = Math.max(range[0], min);
      max = Math.min(range[1], max);
    }
    const pad = (max - min || 1) * 0.15;
    min -= pad;
    max += pad;
    const x = (i: number) => (i / (values.length - 1)) * W;
    const y = (v: number) => H - 2 - ((v - min) / (max - min)) * (H - 4);
    const pts = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`);
    return {
      line: `M${pts.join("L")}`,
      area: `M0,${H}L${pts.join("L")}L${W},${H}Z`,
      ty: threshold !== undefined ? y(threshold) : null,
    };
  }, [values, threshold, range, H]);

  if (!line) return <div className={className} style={{ height: H }} />;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className={className} style={{ height: H }} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.22" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${id})`} />
      {ty !== null && (
        <line x1="0" x2={W} y1={ty} y2={ty} stroke="var(--alarm)" strokeWidth="1" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" opacity="0.7" />
      )}
      <path d={line} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
