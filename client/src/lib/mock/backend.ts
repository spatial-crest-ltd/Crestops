// In-browser stand-in for the FastAPI backend. Same method shapes as lib/api.ts expects.
// Records persist in localStorage so refresh keeps state; readings are regenerated.

import type { Backend, SimState, StreamStatus } from "@/lib/backend";
import { levelOf } from "@/lib/freshness";
import { uid } from "@/lib/utils";
import type {
  Alert,
  AssetState,
  Attachment,
  Channel,
  Condition,
  LiveMessage,
  ModelRevision,
  NewReport,
  NewWorkOrder,
  QueryKeyRoot,
  Reading,
  Report,
  ReviewDecision,
  TimelineEvent,
  User,
  WorkOrder,
  WorkOrderCompletion,
  WorkOrderStatus,
} from "@/types/api";
import { ASSETS, CHANNELS, ELEMENTS, FACILITY, MOCK_PASSWORDS, USERS, seedModel, seedRecords } from "./seed";

const STORAGE_KEY = "crestops.mock.v2";
const SESSION_KEY = "crestops.mock.session";
const TICK_MS = 2000;
const HISTORY_LEN = 150;

interface Persisted {
  reports: Report[];
  workOrders: WorkOrder[];
  alerts: Alert[];
  events: TimelineEvent[];
  models: ModelRevision[];
  nextNumbers: { report: number; workOrder: number; alert: number };
  sim: SimState;
}


type Listener = (msg: LiveMessage) => void;

function latency<T>(value: T, ms = 120): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(structuredClone(value)), ms));
}

function gauss() {
  return (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
}

export class MockBackend implements Backend {
  private db: Persisted;
  private actor: User = USERS[0];
  private listeners = new Set<Listener>();
  private latest = new Map<string, Reading>();
  private history = new Map<string, Reading[]>();
  private values = new Map<string, number>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private tick = 0;

  constructor() {
    this.db = this.load();
    this.backfill();
  }

  // ---------- persistence ----------

  private load(): Persisted {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw) as Persisted;
    } catch {
      /* storage unavailable — fall through to a fresh seed */
    }
    // Persist the seed straight away so its relative timestamps stay fixed across reloads.
    const seeded = this.fresh();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
    } catch {
      /* ignore */
    }
    return seeded;
  }

  private fresh(): Persisted {
    const now = Date.now();
    const seed = seedRecords(now);
    return {
      reports: seed.reports,
      workOrders: seed.workOrders,
      alerts: seed.alerts,
      events: seed.events,
      models: [seedModel(now)],
      nextNumbers: seed.nextNumbers,
      sim: { paused: false, overheat: false },
    };
  }

  private save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.db));
    } catch {
      /* quota or private mode — state stays in memory */
    }
  }

  private changed(...keys: QueryKeyRoot[]) {
    this.save();
    this.emit({ type: "invalidate", keys: [...new Set<QueryKeyRoot>([...keys, "asset-state", "events"])] });
  }

  private emit(msg: LiveMessage) {
    this.listeners.forEach((l) => l(msg));
  }

  // ---------- live stream ----------

  subscribe(listener: Listener, onStatus?: (s: StreamStatus) => void) {
    this.listeners.add(listener);
    onStatus?.("live");
    this.start();
    return () => {
      this.listeners.delete(listener);
    };
  }

  // ---------- authentication (mock: demo accounts only, session in localStorage) ----------

  private restoreActor(): User | null {
    try {
      const id = localStorage.getItem(SESSION_KEY);
      const u = USERS.find((x) => x.user_id === id) ?? null;
      if (u) this.actor = u;
      return u;
    } catch {
      return null;
    }
  }

  async login(email: string, password: string) {
    const u = USERS.find((x) => x.email?.toLowerCase() === email.trim().toLowerCase());
    if (!u || password !== MOCK_PASSWORDS[u.user_id]) throw Object.assign(new Error("Incorrect email or password"), { status: 401 });
    this.actor = u;
    try {
      localStorage.setItem(SESSION_KEY, u.user_id);
    } catch {
      /* ignore */
    }
    return latency(u, 250);
  }

  async logout() {
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      /* ignore */
    }
    return latency(true, 50);
  }

  async me() {
    const u = this.restoreActor();
    if (!u) throw Object.assign(new Error("Not signed in"), { status: 401 });
    return latency(u, 30);
  }

  async changePassword(): Promise<User> {
    throw new Error("Password changes need the backend (NEXT_PUBLIC_API_MODE=http).");
  }

  getTeam() {
    return latency(USERS, 60);
  }

  async addTeamMember(): Promise<never> {
    throw new Error("Team management needs the backend (NEXT_PUBLIC_API_MODE=http).");
  }

  async updateTeamMember(): Promise<never> {
    throw new Error("Team management needs the backend (NEXT_PUBLIC_API_MODE=http).");
  }

  async resetTeamMemberPassword(): Promise<never> {
    throw new Error("Team management needs the backend (NEXT_PUBLIC_API_MODE=http).");
  }

  private start() {
    if (this.timer) return;
    this.timer = setInterval(() => this.step(), TICK_MS);
  }

  private backfill() {
    const now = Date.now();
    const steps = 60;
    for (let i = steps; i >= 1; i--) {
      const t = now - i * TICK_MS;
      for (const c of CHANNELS) {
        if (c.expected_interval_s > 2 && i % Math.round(c.expected_interval_s / 2) !== 0) continue;
        this.record(c, this.next(c, false), t);
      }
    }
  }

  private step() {
    this.tick++;
    if (this.db.sim.paused) return;
    const now = Date.now();
    for (const c of CHANNELS) {
      if (c.expected_interval_s > 2 && this.tick % Math.round(c.expected_interval_s / 2) !== 0) continue;
      const reading = this.record(c, this.next(c, this.db.sim.overheat), now);
      this.emit({ type: "reading", reading });
      this.evaluate(c, reading);
    }
  }

  private record(c: Channel, value: number, t: number): Reading {
    const reading: Reading = {
      channel_id: c.channel_id,
      asset_id: c.asset_id,
      value: Number(value.toFixed(c.decimals)),
      unit: c.unit,
      event_time: new Date(t - 150).toISOString(),
      received_at: new Date(t).toISOString(),
      quality: "good",
      source_id: c.source_id,
    };
    this.latest.set(c.channel_id, reading);
    const h = this.history.get(c.channel_id) ?? [];
    h.push(reading);
    if (h.length > HISTORY_LEN) h.shift();
    this.history.set(c.channel_id, h);
    return reading;
  }

  /** Smoothed random walk toward a target per channel, with the inverter fault scenario. */
  private next(c: Channel, overheat: boolean): number {
    const prev = this.values.get(c.channel_id);
    const irr = this.values.get("WS-001.irradiance") ?? 840;
    const f = irr / 1000;
    const invTemp = this.values.get("SOL-INV-001.temperature") ?? 52;
    const derate = Math.max(0.55, 1 - Math.max(0, invTemp - 64) * 0.06);
    const isFaulty = c.asset_id === "SOL-INV-001";

    let target: number;
    let noise: number;
    let rate = 0.3;
    switch (`${c.asset_id.startsWith("PV-BLK") ? "PV" : c.asset_id}.${c.key}`) {
      case "WS-001.irradiance": target = 840 + Math.sin(Date.now() / 90_000) * 40; noise = 12; break;
      case "WS-001.ambient_temp": target = 31.5; noise = 0.15; break;
      case "WS-001.wind_speed": target = 3.4; noise = 0.5; break;
      case "SOL-INV-001.ac_power":
      case "SOL-INV-002.ac_power": target = 500 * f * (isFaulty ? derate : 1); noise = 5; break;
      case "SOL-INV-001.temperature":
        target = overheat ? 79 : 52; noise = 0.25; rate = overheat ? 0.06 : 0.12; break;
      case "SOL-INV-002.temperature": target = 51; noise = 0.25; break;
      case "SOL-INV-001.efficiency":
      case "SOL-INV-002.efficiency": target = isFaulty && invTemp > 64 ? 95.4 : 97.6; noise = 0.08; break;
      case "PV.dc_power": target = 262 * f * (c.asset_id === "PV-BLK-C" ? 0.99 : 1); noise = 3; break;
      case "PV.module_temp": target = 47; noise = 0.3; break;
      case "BESS-001.soc": target = Math.min(96, (prev ?? 62) + 0.05); noise = 0; rate = 1; break;
      case "BESS-001.power": target = 180; noise = 6; break;
      case "BESS-001.temperature": target = 28.5; noise = 0.15; break;
      case "TX-001.load": target = 72 * f; noise = 0.8; break;
      case "TX-001.oil_temp": target = 61; noise = 0.2; break;
      default: target = (c.range[0] + c.range[1]) / 2; noise = 1;
    }
    const v = prev === undefined ? target : prev + (target - prev) * rate + gauss() * noise;
    const clamped = Math.min(c.range[1], Math.max(c.range[0], v));
    this.values.set(c.channel_id, clamped);
    return clamped;
  }

  // ---------- rule engine ----------

  private evaluate(c: Channel, r: Reading) {
    const level = levelOf(r.value, c);
    const highSide = c.warn_high !== undefined && r.value >= c.warn_high;
    // Low-side warnings (e.g. reduced output) show on the value but do not raise alerts in the demo.
    if (level === "normal" || !highSide) return;
    const active = this.db.alerts.find((a) => a.channel_id === c.channel_id && a.status !== "resolved");
    const severity = level === "alarm" ? "critical" : "warning";
    const threshold = (level === "alarm" ? c.alarm_high : c.warn_high) ?? 0;

    if (active) {
      if (active.severity === "warning" && severity === "critical") {
        active.severity = "critical";
        active.threshold = threshold;
        active.trigger_value = r.value;
        active.rule = `${c.label} ≥ ${threshold} ${c.unit}`;
        active.message = `${c.label} critical`;
        this.addEvent({
          asset_id: c.asset_id, event_type: "alert_raised", source_type: "system", actor: "Rule engine",
          summary: `Escalated to critical: ${c.label.toLowerCase()} ${r.value} ${c.unit} ≥ ${threshold} ${c.unit}`,
          detail: `Source: ${c.source_id} · reading at ${new Date(r.event_time).toLocaleTimeString("en-GB")}`,
          status: "critical", correlation_id: active.correlation_id, ref: { kind: "alert", id: active.alert_id },
        });
        this.changed("alerts");
      }
      return;
    }

    const correlation_id = `COR-${this.db.nextNumbers.alert}`;
    const alert: Alert = {
      alert_id: `ALT-${this.db.nextNumbers.alert++}`,
      asset_id: c.asset_id,
      channel_id: c.channel_id,
      severity,
      rule: `${c.label} ≥ ${threshold} ${c.unit}`,
      message: `${c.label} ${severity === "critical" ? "critical" : "high"}`,
      trigger_value: r.value,
      threshold,
      unit: c.unit,
      event_time: r.event_time,
      status: "open",
      correlation_id,
    };
    this.db.alerts.unshift(alert);
    this.addEvent({
      asset_id: c.asset_id, event_type: "threshold_crossed", source_type: "sensor", actor: c.source_id,
      summary: `${c.label} reading ${r.value} ${c.unit} crossed ${threshold} ${c.unit}`,
      detail: `Channel ${c.channel_id} · quality ${r.quality}`, status: "recorded", correlation_id,
      event_time: r.event_time,
    });
    this.addEvent({
      asset_id: c.asset_id, event_type: "alert_raised", source_type: "system", actor: "Rule engine",
      summary: `${severity === "critical" ? "Critical" : "Warning"}: ${alert.rule}`,
      detail: `Triggered by ${r.value} ${c.unit} from ${c.source_id}`, status: "open", correlation_id,
      ref: { kind: "alert", id: alert.alert_id },
    });
    this.changed("alerts");
  }

  private addEvent(e: Omit<TimelineEvent, "event_id" | "event_time" | "received_at"> & { event_time?: string }) {
    const now = new Date().toISOString();
    this.db.events.unshift({ event_id: uid("evt"), event_time: e.event_time ?? now, received_at: now, ...e });
  }

  private activeCorrelation(assetId: string | null) {
    if (!assetId) return undefined;
    return this.db.alerts.find((a) => a.asset_id === assetId && a.status !== "resolved")?.correlation_id;
  }

  // ---------- queries ----------

  getUsers() { return latency(USERS, 40); }
  getFacility() { return latency(FACILITY, 60); }
  getModels() { return latency(this.db.models, 80); }
  getElements() { return latency(ELEMENTS, 90); }
  getAssets() { return latency(ASSETS, 80); }
  getChannels() { return latency(CHANNELS, 60); }

  getAssetStates(): Promise<AssetState[]> {
    const now = new Date().toISOString();
    const states = ASSETS.map((a): AssetState => {
      const alerts = this.db.alerts.filter((x) => x.asset_id === a.asset_id && x.status !== "resolved");
      const reports = this.db.reports.filter((x) => x.asset_id === a.asset_id && !["resolved", "rejected"].includes(x.status));
      const wos = this.db.workOrders.filter((x) => x.asset_id === a.asset_id && !["completed", "closed"].includes(x.status));
      let condition: Condition = "normal";
      if (alerts.some((x) => x.severity === "critical")) condition = "alarm";
      else if (alerts.length) condition = "warning";
      else if (wos.some((x) => x.status === "in_progress")) condition = "maintenance";
      return { asset_id: a.asset_id, condition, open_alerts: alerts.length, open_reports: reports.length, open_work_orders: wos.length, updated_at: now };
    });
    return latency(states, 70);
  }

  getLatest() { return latency([...this.latest.values()], 50); }
  getHistory() { return latency(Object.fromEntries(this.history), 60); }

  getEvents(assetId?: string) {
    const list = assetId ? this.db.events.filter((e) => e.asset_id === assetId) : this.db.events;
    return latency([...list].sort((a, b) => b.event_time.localeCompare(a.event_time)), 90);
  }

  getAlerts() { return latency(this.db.alerts, 80); }
  getReports() { return latency(this.db.reports, 80); }
  getWorkOrders() { return latency(this.db.workOrders, 80); }
  getSim() { return latency(this.db.sim, 20); }

  // ---------- commands ----------

  async acknowledgeAlert(alertId: string, comment: string) {
    const a = this.db.alerts.find((x) => x.alert_id === alertId);
    if (!a || a.status !== "open") throw new Error("Alert is not open");
    a.status = "acknowledged";
    a.acknowledged_by = this.actor.name;
    a.acknowledged_at = new Date().toISOString();
    a.ack_comment = comment;
    this.addEvent({
      asset_id: a.asset_id, event_type: "alert_acknowledged", source_type: "human", actor: this.actor.name,
      summary: `Alert ${a.alert_id} acknowledged`, detail: comment || undefined, status: "acknowledged",
      correlation_id: a.correlation_id, ref: { kind: "alert", id: a.alert_id },
    });
    this.changed("alerts");
    return latency(a);
  }

  async resolveAlert(alertId: string, comment: string) {
    const a = this.db.alerts.find((x) => x.alert_id === alertId);
    if (!a || a.status === "resolved") throw new Error("Alert already resolved");
    this.resolve(a, this.actor.name, comment);
    this.changed("alerts");
    return latency(a);
  }

  private resolve(a: Alert, by: string, note?: string) {
    a.status = "resolved";
    a.resolved_by = by;
    a.resolved_at = new Date().toISOString();
    this.addEvent({
      asset_id: a.asset_id, event_type: "alert_resolved", source_type: by === "Rule engine" ? "system" : "human", actor: by,
      summary: `Alert ${a.alert_id} resolved`, detail: note || undefined, status: "resolved",
      correlation_id: a.correlation_id, ref: { kind: "alert", id: a.alert_id },
    });
  }

  async createReport(input: NewReport) {
    const dup = this.db.reports.find((r) => r.client_report_id === input.client_report_id);
    if (dup) return latency(dup); // idempotent re-submit
    const report: Report = {
      ...input,
      report_id: `RPT-${this.db.nextNumbers.report++}`,
      received_at: new Date().toISOString(),
      reporter: this.actor.name,
      reporter_role: this.actor.role,
      status: "submitted",
      reviews: [],
      correlation_id: this.activeCorrelation(input.asset_id) ?? `COR-R${this.db.nextNumbers.report}`,
    };
    this.db.reports.unshift(report);
    this.addEvent({
      asset_id: input.asset_id, event_type: input.type === "inspection" ? "inspection_recorded" : "report_submitted",
      source_type: "human", actor: this.actor.name, event_time: input.observed_at,
      summary: `${input.type === "inspection" ? "Inspection" : "Report"}: ${input.title}`,
      detail: `${report.report_id} · severity ${input.severity}${input.attachments.length ? ` · ${input.attachments.length} attachment(s)` : ""}`,
      status: "submitted", correlation_id: report.correlation_id, ref: { kind: "report", id: report.report_id },
    });
    this.changed("reports");
    return latency(report, 300);
  }

  async reviewReport(reportId: string, decision: ReviewDecision, comment: string) {
    const r = this.db.reports.find((x) => x.report_id === reportId);
    if (!r) throw new Error("Report not found");
    r.reviews.push({ review_id: uid("rv"), reviewer: this.actor.name, reviewer_role: this.actor.role, decision, comment, decided_at: new Date().toISOString() });
    r.status = decision;
    const label = { verified: "verified", rejected: "rejected", under_review: "set to under review — inspection requested", action_required: "marked action required" }[decision];
    this.addEvent({
      asset_id: r.asset_id, event_type: "report_reviewed", source_type: "human", actor: this.actor.name,
      summary: `${r.report_id} ${label}`, detail: comment, status: decision, correlation_id: r.correlation_id,
      ref: { kind: "report", id: r.report_id },
    });
    this.changed("reports");
    return latency(r);
  }

  async createWorkOrder(input: NewWorkOrder) {
    const correlation_id =
      (input.source_report_id && this.db.reports.find((r) => r.report_id === input.source_report_id)?.correlation_id) ||
      (input.source_alert_id && this.db.alerts.find((a) => a.alert_id === input.source_alert_id)?.correlation_id) ||
      this.activeCorrelation(input.asset_id) ||
      `COR-W${this.db.nextNumbers.workOrder}`;
    const n = this.db.nextNumbers.workOrder++;
    const wo: WorkOrder = {
      ...input,
      work_order_id: `wo-${n}`,
      number: `WO-${n}`,
      status: input.assignee ? "assigned" : "open",
      created_at: new Date().toISOString(),
      created_by: this.actor.name,
      correlation_id,
    };
    this.db.workOrders.unshift(wo);
    if (input.source_report_id) {
      const r = this.db.reports.find((x) => x.report_id === input.source_report_id);
      if (r && r.status !== "resolved") r.status = "action_required";
    }
    this.addEvent({
      asset_id: wo.asset_id, event_type: "work_order_created", source_type: "human", actor: this.actor.name,
      summary: `${wo.number} created — ${wo.title}`, detail: `Priority ${wo.priority}${wo.assignee ? ` · assigned to ${wo.assignee}` : ""}`,
      status: wo.status, correlation_id, ref: { kind: "work_order", id: wo.work_order_id },
    });
    this.changed("work-orders", "reports");
    return latency(wo, 250);
  }

  async updateWorkOrder(id: string, patch: { status?: WorkOrderStatus; assignee?: string | null }) {
    const wo = this.db.workOrders.find((x) => x.work_order_id === id);
    if (!wo) throw new Error("Work order not found");
    if (patch.assignee !== undefined) wo.assignee = patch.assignee;
    if (patch.status) wo.status = patch.status;
    else if (patch.assignee && wo.status === "open") wo.status = "assigned";
    const closing = wo.status === "closed";
    this.addEvent({
      asset_id: wo.asset_id, event_type: closing ? "work_order_closed" : "work_order_updated", source_type: "human", actor: this.actor.name,
      summary: closing ? `${wo.number} closed` : `${wo.number} ${wo.status === "in_progress" ? "started" : `updated — ${wo.status.replace("_", " ")}`}`,
      detail: patch.assignee ? `Assignee: ${patch.assignee}` : undefined, status: wo.status,
      correlation_id: wo.correlation_id, ref: { kind: "work_order", id: wo.work_order_id },
    });
    this.changed("work-orders");
    return latency(wo);
  }

  async completeWorkOrder(id: string, completion: Omit<WorkOrderCompletion, "completed_by" | "completed_at">) {
    const wo = this.db.workOrders.find((x) => x.work_order_id === id);
    if (!wo) throw new Error("Work order not found");
    wo.status = "completed";
    wo.completion = { ...completion, completed_by: this.actor.name, completed_at: new Date().toISOString() };
    this.addEvent({
      asset_id: wo.asset_id, event_type: "work_order_completed", source_type: "human", actor: this.actor.name,
      summary: `${wo.number} completed — ${completion.action_taken.slice(0, 80)}`,
      detail: `Result: ${completion.result.replace("_", " ")} · ${completion.labour_hours} h labour${completion.attachments.length ? ` · ${completion.attachments.length} photo(s)` : ""}`,
      status: "completed", correlation_id: wo.correlation_id, ref: { kind: "work_order", id: wo.work_order_id },
    });
    if (completion.result === "resolved") {
      // Linked records close out; the original report and alert stay in history.
      for (const r of this.db.reports) {
        if (r.report_id === wo.source_report_id || (r.correlation_id === wo.correlation_id && r.status === "action_required")) r.status = "resolved";
      }
      for (const a of this.db.alerts) {
        if (a.asset_id === wo.asset_id && a.status !== "resolved") this.resolve(a, this.actor.name, `Resolved by ${wo.number}`);
      }
      if (wo.asset_id === "SOL-INV-001" && this.db.sim.overheat) this.db.sim.overheat = false;
    }
    this.changed("work-orders", "reports", "alerts");
    return latency(wo, 250);
  }

  async uploadAttachment(file: File): Promise<Attachment> {
    const url = file.type.startsWith("image/") ? await downscale(file) : URL.createObjectURL(file);
    return { attachment_id: uid("att"), file_name: file.name, content_type: file.type || "application/octet-stream", size: file.size, url };
  }

  async uploadModel(file: File) {
    const n = this.db.models.length;
    const rev: ModelRevision = {
      ...this.db.models[0],
      revision_id: uid("rev"),
      revision: `R${n} · ${file.name}`,
      source: `${file.name} (${(file.size / 1024 / 1024).toFixed(1)} MB) — mock mode, geometry not processed`,
      file_hash: "sha256:pending",
      uploaded_at: new Date().toISOString(),
      uploaded_by: this.actor.name,
      status: "processing",
      issues: [],
      published: false,
      has_geometry: false,
    };
    this.db.models.unshift(rev);
    this.changed("models");
    setTimeout(() => {
      rev.status = "ready";
      rev.issues = ["Mock mode: IFC was not parsed. Connect the backend to run IfcOpenShell processing."];
      this.changed("models");
    }, 3500);
    return latency(rev, 400);
  }

  async publishModel(revisionId: string) {
    const rev = this.db.models.find((r) => r.revision_id === revisionId);
    if (!rev || rev.status !== "ready") throw new Error("Only processed revisions can be published");
    this.db.models.forEach((r) => (r.published = r.revision_id === revisionId));
    this.changed("models", "elements");
    return latency(rev);
  }

  /** The mock never processes IFC geometry, so the viewer always keeps the placeholder scene. */
  modelGeometryUrl() {
    return null;
  }

  // ---------- simulator controls ----------

  async setSim(patch: Partial<SimState>) {
    this.db.sim = { ...this.db.sim, ...patch };
    this.save();
    return latency(this.db.sim, 20);
  }

  async reset() {
    this.db = this.fresh();
    this.values.clear();
    this.latest.clear();
    this.history.clear();
    this.backfill();
    this.save();
    this.emit({ type: "invalidate", keys: ["assets", "asset-state", "alerts", "reports", "work-orders", "events", "models"] });
    return latency(true, 50);
  }
}

async function downscale(file: File, max = 1280): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.78);
}
