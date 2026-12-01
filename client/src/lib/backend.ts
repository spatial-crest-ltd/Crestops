// The contract every backend implementation fulfils (in-browser mock or FastAPI over HTTP).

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

export interface SimState {
  paused: boolean;
  overheat: boolean;
}

export type StreamStatus = "connecting" | "live" | "offline";

export interface Backend {
  // ---- authentication & team ----
  login(email: string, password: string): Promise<User>;
  logout(): Promise<unknown>;
  /** Signed-in user; rejects with status 401 when signed out. */
  me(): Promise<User>;
  changePassword(current: string, next: string): Promise<User>;
  getTeam(): Promise<User[]>;
  addTeamMember(input: NewTeamMember): Promise<TempPassword>;
  updateTeamMember(userId: string, patch: { name?: string; role?: Role; active?: boolean }): Promise<User>;
  resetTeamMemberPassword(userId: string): Promise<TempPassword>;

  /** Live stream. `onStatus` reports connection state; reconnection is the backend's job. */
  subscribe(listener: (msg: LiveMessage) => void, onStatus?: (s: StreamStatus) => void): () => void;

  getUsers(): Promise<User[]>;
  getFacility(): Promise<Facility>;
  getModels(): Promise<ModelRevision[]>;
  getElements(): Promise<IfcElement[]>;
  getAssets(): Promise<Asset[]>;
  getChannels(): Promise<Channel[]>;
  getAssetStates(): Promise<AssetState[]>;
  getLatest(): Promise<Reading[]>;
  getHistory(): Promise<Record<string, Reading[]>>;
  getEvents(assetId?: string): Promise<TimelineEvent[]>;
  getAlerts(): Promise<Alert[]>;
  getReports(): Promise<Report[]>;
  getWorkOrders(): Promise<WorkOrder[]>;
  getSim(): Promise<SimState>;

  acknowledgeAlert(alertId: string, comment: string): Promise<Alert>;
  resolveAlert(alertId: string, comment: string): Promise<Alert>;
  createReport(input: NewReport): Promise<Report>;
  reviewReport(reportId: string, decision: ReviewDecision, comment: string): Promise<Report>;
  createWorkOrder(input: NewWorkOrder): Promise<WorkOrder>;
  updateWorkOrder(id: string, patch: { status?: WorkOrderStatus; assignee?: string | null }): Promise<WorkOrder>;
  completeWorkOrder(id: string, completion: Omit<WorkOrderCompletion, "completed_by" | "completed_at">): Promise<WorkOrder>;
  uploadAttachment(file: File): Promise<Attachment>;
  uploadModel(file: File): Promise<ModelRevision>;
  publishModel(revisionId: string): Promise<ModelRevision>;
  /** URL of the revision's GLB, or null when it has no processed geometry. */
  modelGeometryUrl(rev: ModelRevision): string | null;
  setSim(patch: Partial<SimState>): Promise<SimState>;
  reset(): Promise<unknown>;
}
