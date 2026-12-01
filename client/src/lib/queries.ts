"use client";

import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { SimState } from "@/lib/backend";
import type {
  Asset,
  Channel,
  NewReport,
  NewTeamMember,
  NewWorkOrder,
  ReviewDecision,
  Role,
  WorkOrderCompletion,
  WorkOrderStatus,
} from "@/types/api";

const STATIC = { staleTime: Infinity } as const;

export const useFacility = () => useQuery({ queryKey: ["facility"], queryFn: () => api().getFacility(), ...STATIC });
export const useUsers = () => useQuery({ queryKey: ["users"], queryFn: () => api().getUsers(), staleTime: 60_000 });
export const useModels = () => useQuery({ queryKey: ["models"], queryFn: () => api().getModels() });
export const useElements = () => useQuery({ queryKey: ["elements"], queryFn: () => api().getElements(), ...STATIC });
export const useAssets = () => useQuery({ queryKey: ["assets"], queryFn: () => api().getAssets(), ...STATIC });
export const useChannels = () => useQuery({ queryKey: ["channels"], queryFn: () => api().getChannels(), ...STATIC });
export const useAssetStates = () => useQuery({ queryKey: ["asset-state"], queryFn: () => api().getAssetStates() });
export const useAlerts = () => useQuery({ queryKey: ["alerts"], queryFn: () => api().getAlerts() });
export const useReports = () => useQuery({ queryKey: ["reports"], queryFn: () => api().getReports() });
export const useWorkOrders = () => useQuery({ queryKey: ["work-orders"], queryFn: () => api().getWorkOrders() });
export const useSim = () => useQuery({ queryKey: ["sim"], queryFn: () => api().getSim() });

export const useEvents = (assetId?: string) =>
  useQuery({ queryKey: ["events", assetId ?? "all"], queryFn: () => api().getEvents(assetId) });

export function useAssetMap() {
  const { data } = useAssets();
  return useMemo(() => new Map<string, Asset>((data ?? []).map((a) => [a.asset_id, a])), [data]);
}

export function useChannelsByAsset() {
  const { data } = useChannels();
  return useMemo(() => {
    const m = new Map<string, Channel[]>();
    for (const c of data ?? []) m.set(c.asset_id, [...(m.get(c.asset_id) ?? []), c]);
    return m;
  }, [data]);
}

export function useZoneName() {
  const { data } = useFacility();
  return useMemo(() => {
    const m = new Map((data?.zones ?? []).map((z) => [z.zone_id, z.name]));
    return (id?: string) => (id ? m.get(id) ?? id : "—");
  }, [data]);
}

// ---------- mutations ----------

export const useAckAlert = () =>
  useMutation({ mutationFn: (v: { id: string; comment: string }) => api().acknowledgeAlert(v.id, v.comment) });

export const useResolveAlert = () =>
  useMutation({ mutationFn: (v: { id: string; comment: string }) => api().resolveAlert(v.id, v.comment) });

export const useCreateReport = () => useMutation({ mutationFn: (v: NewReport) => api().createReport(v) });

export const useReviewReport = () =>
  useMutation({
    mutationFn: (v: { id: string; decision: ReviewDecision; comment: string }) =>
      api().reviewReport(v.id, v.decision, v.comment),
  });

export const useCreateWorkOrder = () => useMutation({ mutationFn: (v: NewWorkOrder) => api().createWorkOrder(v) });

export const useUpdateWorkOrder = () =>
  useMutation({
    mutationFn: (v: { id: string; status?: WorkOrderStatus; assignee?: string | null }) =>
      api().updateWorkOrder(v.id, { status: v.status, assignee: v.assignee }),
  });

export const useCompleteWorkOrder = () =>
  useMutation({
    mutationFn: (v: { id: string; completion: Omit<WorkOrderCompletion, "completed_by" | "completed_at"> }) =>
      api().completeWorkOrder(v.id, v.completion),
  });

export const useUploadModel = () => useMutation({ mutationFn: (f: File) => api().uploadModel(f) });

// ---------- authentication & team ----------

export const useMe = () =>
  useQuery({
    queryKey: ["me"],
    queryFn: () => api().me(),
    retry: false,
    staleTime: 60_000,
  });

export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { email: string; password: string }) => api().login(v.email, v.password),
    meta: { silent: true }, // the form shows the error inline
    onSuccess: (user) => {
      qc.clear(); // nothing cached from a previous user may leak into this session
      qc.setQueryData(["me"], user);
    },
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api().logout(),
    onSettled: () => qc.clear(),
  });
}

export function useChangePassword() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { current: string; next: string }) => api().changePassword(v.current, v.next),
    meta: { silent: true },
    onSuccess: (user) => qc.setQueryData(["me"], user),
  });
}

export const useTeam = (enabled = true) => useQuery({ queryKey: ["team"], queryFn: () => api().getTeam(), enabled });

export function useAddTeamMember() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: NewTeamMember) => api().addTeamMember(v),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["team"] });
      qc.invalidateQueries({ queryKey: ["users"] });
    },
  });
}

export function useUpdateTeamMember() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; patch: { name?: string; role?: Role; active?: boolean } }) => api().updateTeamMember(v.id, v.patch),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["team"] });
      qc.invalidateQueries({ queryKey: ["users"] });
    },
  });
}

export const useResetTeamMemberPassword = () => useMutation({ mutationFn: (id: string) => api().resetTeamMemberPassword(id) });

export const usePublishModel = () => useMutation({ mutationFn: (revisionId: string) => api().publishModel(revisionId) });

/** The revision the viewer and registry use (published), with its GLB URL if it has geometry. */
export function usePublishedModel() {
  const { data: models } = useModels();
  return useMemo(() => {
    const rev = models?.find((m) => m.published) ?? models?.find((m) => m.status === "ready") ?? null;
    return { rev, geometryUrl: rev ? api().modelGeometryUrl(rev) : null, loaded: models !== undefined };
  }, [models]);
}

export function useSetSim() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: Partial<SimState>) => api().setSim(patch),
    onSuccess: (sim) => qc.setQueryData(["sim"], sim),
  });
}

export function useResetDemo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api().reset(),
    onSuccess: () => qc.invalidateQueries(),
  });
}
