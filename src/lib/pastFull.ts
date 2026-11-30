import type { FullSignal, PastFullEntry } from "../types";

export interface FullSignalInfo {
  key: FullSignal;
  label: string;
}

/** The two ways a meal runs long: the signal never arrives, or it arrives and gets overruled. */
export const FULL_SIGNALS: FullSignalInfo[] = [
  { key: "missed", label: "Never felt full" },
  { key: "ignored", label: "Felt full, kept going" },
];

/** Context the timestamp can't know — the clock and the shot week are read off the entry itself. */
export const PAST_FULL_REASONS = ["Too hungry going in", "Eating out", "Social", "Drinks", "Stress", "Tired", "Bored", "Just tasted good"];

export function signalLabel(signal: FullSignal): string {
  return FULL_SIGNALS.find((s) => s.key === signal)!.label;
}

/** The one-line story of an entry: the signal, what was going on, and any note. */
export function pastFullDetails(entry: PastFullEntry): string {
  const parts = [...(entry.signal ? [signalLabel(entry.signal)] : []), ...entry.reasons];
  const tags = parts.join(" · ");
  return entry.note ? (tags ? `${tags} — ${entry.note}` : entry.note) : tags;
}
