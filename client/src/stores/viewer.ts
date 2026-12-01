import { create } from "zustand";

export type VisualState = "normal" | "warning" | "alarm" | "maintenance" | "stale" | "offline" | "unmanaged";

interface ViewerState {
  selected: string | null;
  hovered: string | null;
  focus: { gid: string | null; nonce: number };
  showLabels: boolean;
  visual: Record<string, VisualState>;
  select: (gid: string | null) => void;
  hover: (gid: string | null) => void;
  focusOn: (gid: string | null) => void;
  toggleLabels: () => void;
  setVisual: (v: Record<string, VisualState>) => void;
}

export const useViewer = create<ViewerState>((set) => ({
  selected: null,
  hovered: null,
  focus: { gid: null, nonce: 0 },
  showLabels: true,
  visual: {},
  select: (selected) => set({ selected }),
  hover: (hovered) => set({ hovered }),
  focusOn: (gid) => set((s) => ({ focus: { gid, nonce: s.focus.nonce + 1 } })),
  toggleLabels: () => set((s) => ({ showLabels: !s.showLabels })),
  setVisual: (visual) => set({ visual }),
}));
