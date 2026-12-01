import type { Channel, Reading } from "@/types/api";

export type Freshness = "live" | "stale" | "offline" | "no_data";

/**
 * A reading is LIVE while it is within 2.5× the channel's expected interval,
 * STALE up to 15×, and OFFLINE after that. Missing data is never shown as live.
 */
export function freshnessOf(reading: Reading | undefined, channel: Channel, now: number): Freshness {
  if (!reading) return "no_data";
  if (!now) return "live";
  const ageS = (now - new Date(reading.received_at).getTime()) / 1000;
  if (ageS <= channel.expected_interval_s * 2.5) return "live";
  if (ageS <= channel.expected_interval_s * 15) return "stale";
  return "offline";
}

/** Worst freshness across an asset's channels (null when the asset has no telemetry). */
export function worstFreshness(values: Freshness[]): Freshness | null {
  if (values.length === 0) return null;
  const order: Freshness[] = ["no_data", "offline", "stale", "live"];
  return order.find((f) => values.includes(f)) ?? "live";
}

export function levelOf(value: number, channel: Channel): "normal" | "warning" | "alarm" {
  if (channel.alarm_high !== undefined && value >= channel.alarm_high) return "alarm";
  if (channel.warn_high !== undefined && value >= channel.warn_high) return "warning";
  if (channel.warn_low !== undefined && value <= channel.warn_low) return "warning";
  return "normal";
}
