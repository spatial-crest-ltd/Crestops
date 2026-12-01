// FastAPI implementation of the Backend contract (REST + WebSocket).

import type { Backend, SimState, StreamStatus } from "@/lib/backend";
import type {
  Alert,
  Asset,
  AssetState,
  Attachment,
  Channel,
  Facility,
  IfcElement,
  LiveMessage,
  ModelRevision,
  NewReport,
  NewTeamMember,
  NewWorkOrder,
  Reading,
  Report,
  ReviewDecision,
  Role,
  TempPassword,
  TimelineEvent,
  User,
  WorkOrder,
  WorkOrderCompletion,
  WorkOrderStatus,
} from "@/types/api";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Same host the page was opened on, so LAN devices reach the API too. */
function defaultBase() {
  return `${window.location.protocol}//${window.location.hostname}:8000`;
}

/** Called when the API says the session is gone, so the app can send the user to /login. */
let onSignedOut: (() => void) | null = null;
export function setSignedOutHandler(fn: (() => void) | null) {
  onSignedOut = fn;
}

export class HttpBackend implements Backend {
  private base: string;

  constructor(base?: string) {
    this.base = (base || defaultBase()).replace(/\/$/, "");
  }

  get apiBase() {
    return this.base;
  }

  private async req<T>(method: string, path: string, body?: unknown): Promise<T> {
    const isForm = body instanceof FormData;
    const res = await fetch(`${this.base}${path}`, {
      method,
      credentials: "include", // HttpOnly session cookie; the API is same-site (same host, port 8000)
      headers: body && !isForm ? { "Content-Type": "application/json" } : undefined,
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
    if (res.status === 401 && !path.startsWith("/auth/")) onSignedOut?.();
    if (!res.ok) {
      let message = `${res.status} ${res.statusText}`;
      try {
        const err = await res.json();
        if (typeof err.detail === "string") message = err.detail;
        else if (Array.isArray(err.detail)) message = err.detail.map((d: { msg: string }) => d.msg).join("; ");
      } catch {
        /* non-JSON error body */
      }
      throw new ApiError(res.status, message);
    }
    return res.json() as Promise<T>;
  }

  // ---------- live stream ----------

  subscribe(listener: (msg: LiveMessage) => void, onStatus?: (s: StreamStatus) => void) {
    let ws: WebSocket | null = null;
    let closed = false;
    let attempt = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let ping: ReturnType<typeof setInterval> | null = null;

    const connect = () => {
      onStatus?.("connecting");
      ws = new WebSocket(`${this.base.replace(/^http/, "ws")}/ws`);
      ws.onopen = () => {
        attempt = 0;
        onStatus?.("live");
        ping = setInterval(() => ws?.readyState === WebSocket.OPEN && ws.send("ping"), 25_000);
      };
      ws.onmessage = (ev) => {
        try {
          listener(JSON.parse(ev.data) as LiveMessage);
        } catch {
          /* ignore malformed frames */
        }
      };
      ws.onclose = (ev) => {
        if (ping) clearInterval(ping);
        if (closed) return;
        if (ev.code === 4401) {
          // Session expired or revoked: don't retry, go back to sign-in.
          onStatus?.("offline");
          onSignedOut?.();
          return;
        }
        onStatus?.("offline");
        const delay = Math.min(10_000, 500 * 2 ** attempt++);
        timer = setTimeout(connect, delay);
      };
    };
    connect();

    return () => {
      closed = true;
      if (timer) clearTimeout(timer);
      if (ping) clearInterval(ping);
      ws?.close();
    };
  }

  // ---------- authentication & team ----------

  login = (email: string, password: string) => this.req<User>("POST", "/auth/login", { email, password });
  logout = () => this.req<{ ok: boolean }>("POST", "/auth/logout");
  me = () => this.req<User>("GET", "/auth/me");
  changePassword = (current: string, next: string) =>
    this.req<User>("POST", "/auth/change-password", { current_password: current, new_password: next });
  getTeam = () => this.req<User[]>("GET", "/team");
  addTeamMember = (input: NewTeamMember) => this.req<TempPassword>("POST", "/team", input);
  updateTeamMember = (userId: string, patch: { name?: string; role?: Role; active?: boolean }) =>
    this.req<User>("PATCH", `/team/${userId}`, patch);
  resetTeamMemberPassword = (userId: string) => this.req<TempPassword>("POST", `/team/${userId}/reset-password`);

  // ---------- queries ----------

  getUsers = () => this.req<User[]>("GET", "/users");
  getFacility = () => this.req<Facility>("GET", "/facility");
  getModels = () => this.req<ModelRevision[]>("GET", "/models");
  getElements = () => this.req<IfcElement[]>("GET", "/elements");
  getAssets = () => this.req<Asset[]>("GET", "/assets");
  getChannels = () => this.req<Channel[]>("GET", "/channels");
  getAssetStates = () => this.req<AssetState[]>("GET", "/asset-states");
  getLatest = () => this.req<Reading[]>("GET", "/telemetry/latest");
  getHistory = () => this.req<Record<string, Reading[]>>("GET", "/telemetry/history");
  getEvents = (assetId?: string) =>
    this.req<TimelineEvent[]>("GET", assetId ? `/events?asset_id=${encodeURIComponent(assetId)}` : "/events");
  getAlerts = () => this.req<Alert[]>("GET", "/alerts");
  getReports = () => this.req<Report[]>("GET", "/reports");
  getWorkOrders = () => this.req<WorkOrder[]>("GET", "/work-orders");
  getSim = () => this.req<SimState>("GET", "/sim");

  // ---------- commands ----------

  acknowledgeAlert = (id: string, comment: string) => this.req<Alert>("POST", `/alerts/${id}/acknowledge`, { comment });
  resolveAlert = (id: string, comment: string) => this.req<Alert>("POST", `/alerts/${id}/resolve`, { comment });
  createReport = (input: NewReport) => this.req<Report>("POST", "/reports", input);
  reviewReport = (id: string, decision: ReviewDecision, comment: string) =>
    this.req<Report>("POST", `/reports/${id}/reviews`, { decision, comment });
  createWorkOrder = (input: NewWorkOrder) => this.req<WorkOrder>("POST", "/work-orders", input);
  updateWorkOrder = (id: string, patch: { status?: WorkOrderStatus; assignee?: string | null }) =>
    this.req<WorkOrder>("PATCH", `/work-orders/${id}`, patch);
  completeWorkOrder = (id: string, completion: Omit<WorkOrderCompletion, "completed_by" | "completed_at">) =>
    this.req<WorkOrder>("POST", `/work-orders/${id}/complete`, completion);

  async uploadAttachment(file: File): Promise<Attachment> {
    const body = new FormData();
    const upload = file.type.startsWith("image/") && file.type !== "image/heic" ? await downscale(file) : file;
    body.append("file", upload, upload === file ? file.name : file.name.replace(/\.\w+$/, ".jpg"));
    return this.req<Attachment>("POST", "/attachments", body);
  }

  uploadModel(file: File) {
    const body = new FormData();
    body.append("file", file, file.name);
    return this.req<ModelRevision>("POST", "/models", body);
  }

  publishModel = (revisionId: string) => this.req<ModelRevision>("POST", `/models/${revisionId}/publish`);
  modelGeometryUrl = (rev: ModelRevision) => (rev.has_geometry ? `${this.base}/models/${rev.revision_id}/geometry` : null);

  setSim = (patch: Partial<SimState>) => this.req<SimState>("PATCH", "/sim", patch);
  reset = () => this.req<{ ok: boolean }>("POST", "/sim/reset");
}

/** Field photos are large; send a 1600px JPEG instead of the camera original. */
async function downscale(file: File, max = 1600): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b ?? file), "image/jpeg", 0.82));
  } catch {
    return file;
  }
}
