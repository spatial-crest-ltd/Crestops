// Demo analytics derived from stored records + a synthetic clear-sky profile.
// All figures are labelled synthetic in the UI.

import type { Alert, WorkOrder } from "@/types/api";

export interface PowerPoint {
  t: number;
  actual: number;
  expected: number;
}

export interface Incident {
  alert: Alert;
  start: number;
  end: number;
  ongoing: boolean;
  lostKwh: number;
}

const PLANT_AC_KW = 1000;
const STEP_MIN = 10;
const INVERTER_SHARE = 0.5;

function dayWindow(now: number) {
  const d = new Date(now);
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 6, 0, 0).getTime();
  const end = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 19, 0, 0).getTime();
  return { start, end };
}

function expectedAt(t: number, start: number) {
  const h = (t - start) / 3600_000; // hours since 06:00
  if (h <= 0 || h >= 13) return 0;
  return PLANT_AC_KW * Math.pow(Math.sin((Math.PI * h) / 13), 1.25);
}

export function powerProfile(now: number, alerts: Alert[]) {
  const { start, end } = dayWindow(now);
  const incidents: Incident[] = alerts
    .filter((a) => a.asset_id === "SOL-INV-001" && a.severity === "critical")
    .map((a) => {
      const s = new Date(a.event_time).getTime();
      const e = a.resolved_at ? new Date(a.resolved_at).getTime() : now;
      return { alert: a, start: s, end: e, ongoing: !a.resolved_at, lostKwh: 0 };
    })
    .filter((i) => i.end > start);

  const sample = (t: number, stepMin: number): PowerPoint => {
    const exp = expectedAt(t, start);
    const wobble = 1 + 0.025 * Math.sin(t / 1_700_000) + 0.015 * Math.sin(t / 410_000);
    let act = exp * 0.965 * wobble;
    for (const inc of incidents) {
      if (t >= inc.start && t <= inc.end) {
        const lost = exp * INVERTER_SHARE * 0.38;
        act -= lost;
        inc.lostKwh += (lost * stepMin) / 60;
      }
    }
    return { t, actual: Math.max(0, act), expected: exp };
  };

  const points: PowerPoint[] = [];
  const last = Math.min(now, end);
  for (let t = start; t <= last; t += STEP_MIN * 60_000) points.push(sample(t, STEP_MIN));
  // close the curve at the present moment
  const tail = points[points.length - 1];
  if (now > start && now < end && tail && tail.t < now) points.push(sample(now, (now - tail.t) / 60_000));

  const energyKwh = points.reduce((s, p) => s + (p.actual * STEP_MIN) / 60, 0);
  const expectedKwh = points.reduce((s, p) => s + (p.expected * STEP_MIN) / 60, 0);
  const elapsedMin = Math.max(1, (Math.min(now, end) - start) / 60_000);
  const downMin = incidents.reduce(
    (s, i) => s + Math.max(0, Math.min(i.end, Math.min(now, end)) - Math.max(i.start, start)) / 60_000,
    0,
  );
  const availability = Math.max(0, 1 - (downMin * INVERTER_SHARE * 0.38) / elapsedMin);

  return { points, incidents, energyKwh, expectedKwh, availability, window: { start, end } };
}

export function mttrHours(wos: WorkOrder[]) {
  const done = wos.filter((w) => w.completion);
  if (!done.length) return null;
  const total = done.reduce(
    (s, w) => s + (new Date(w.completion!.completed_at).getTime() - new Date(w.created_at).getTime()),
    0,
  );
  return total / done.length / 3600_000;
}
