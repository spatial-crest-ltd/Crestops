"use client";

import { useMemo } from "react";
import { freshnessOf, levelOf, worstFreshness, type Freshness } from "@/lib/freshness";
import { useAssetStates, useChannelsByAsset, useElements } from "@/lib/queries";
import { useLive } from "@/stores/live";
import type { VisualState } from "@/stores/viewer";
import type { Channel, Reading } from "@/types/api";

export const useNow = () => useLive((s) => s.now);

export interface ChannelLive {
  channel: Channel;
  reading?: Reading;
  freshness: Freshness;
  level: "normal" | "warning" | "alarm";
}

export function useChannelLive(channel: Channel): ChannelLive {
  const reading = useLive((s) => s.latest[channel.channel_id]);
  const now = useNow();
  const freshness = freshnessOf(reading, channel, now);
  return { channel, reading, freshness, level: reading ? levelOf(reading.value, channel) : "normal" };
}

/** Visual state per GlobalId for the 3D scene: alerts first, then data freshness. */
export function useVisualStates(): Record<string, VisualState> {
  const { data: elements = [] } = useElements();
  const { data: states = [] } = useAssetStates();
  const byAsset = useChannelsByAsset();
  const latest = useLive((s) => s.latest);
  const now = useNow();

  return useMemo(() => {
    const stateMap = new Map(states.map((s) => [s.asset_id, s]));
    const out: Record<string, VisualState> = {};
    for (const el of elements) {
      if (!el.asset_id) {
        out[el.global_id] = "unmanaged";
        continue;
      }
      const st = stateMap.get(el.asset_id);
      if (st && st.condition !== "normal") {
        out[el.global_id] = st.condition;
        continue;
      }
      const channels = byAsset.get(el.asset_id) ?? [];
      const worst = worstFreshness(channels.map((c) => freshnessOf(latest[c.channel_id], c, now)));
      out[el.global_id] = worst === "stale" ? "stale" : worst === "offline" || worst === "no_data" ? "offline" : "normal";
    }
    return out;
  }, [elements, states, byAsset, latest, now]);
}
