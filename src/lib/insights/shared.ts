import type { EffectEntry, Shot, WeightEntry } from "../../types";
import { daysBetween, HOUR, startOfDay } from "../dates";
import { symptomEntries } from "../effects";
import { sortedShots } from "../shots";
/** Calendar days since the most recent shot at or before ts (shot day = 0); undefined before the first shot. */
export function cycleOffsetDays(ts: number, shots: Shot[]): number | undefined {
  let last: Shot | undefined;
  for (const s of sortedShots(shots)) {
    if (s.ts <= ts) last = s;
    else break;
  }
  return last ? daysBetween(last.ts, ts) : undefined;
}

export function mean(values: number[]): number | undefined {
  return values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : undefined;
}

export function offsetLabel(days: number): string {
  if (days === 0) return "Shot day";
  if (days === 1) return "1 day after";
  return `${days} days after`;
}

export const round1 = (n: number): number => Math.round(n * 10) / 10;

/** One weigh-in per local day (the latest), sorted by time. */
export function latestWeightPerDay(weights: WeightEntry[]): WeightEntry[] {
  const byDay = new Map<number, WeightEntry>();
  for (const w of weights) {
    if (!Number.isFinite(w.ts) || !Number.isFinite(w.lbs) || w.lbs <= 0) continue;
    const day = startOfDay(w.ts);
    const prev = byDay.get(day);
    if (!prev || w.ts >= prev.ts) byDay.set(day, w);
  }
  return [...byDay.values()].sort((a, b) => a.ts - b.ts);
}

/** Symptom entries (no "feeling fine") keyed to the day they describe, at local noon. */
export function symptomDays(effects: EffectEntry[]): number[] {
  return symptomEntries(effects).map((e) => startOfDay(e.checkinDay ?? e.ts) + 12 * HOUR);
}
