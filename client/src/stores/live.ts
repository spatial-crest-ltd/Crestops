import { create } from "zustand";
import type { Reading } from "@/types/api";

const HISTORY_LEN = 150;

interface LiveState {
  connection: "connecting" | "live" | "offline";
  now: number;
  latest: Record<string, Reading>;
  history: Record<string, Reading[]>;
  setConnection: (c: LiveState["connection"]) => void;
  tickClock: () => void;
  hydrate: (latest: Reading[], history: Record<string, Reading[]>) => void;
  push: (r: Reading) => void;
}

export const useLive = create<LiveState>((set) => ({
  connection: "connecting",
  now: 0,
  latest: {},
  history: {},
  setConnection: (connection) => set({ connection }),
  tickClock: () => set({ now: Date.now() }),
  hydrate: (latest, history) =>
    set({ latest: Object.fromEntries(latest.map((r) => [r.channel_id, r])), history }),
  push: (r) =>
    set((s) => {
      const prev = s.history[r.channel_id] ?? [];
      const next = prev.length >= HISTORY_LEN ? [...prev.slice(1), r] : [...prev, r];
      return {
        latest: { ...s.latest, [r.channel_id]: r },
        history: { ...s.history, [r.channel_id]: next },
      };
    }),
}));
