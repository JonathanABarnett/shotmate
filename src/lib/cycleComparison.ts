import type { AppData, Shot, WeightEntry } from "../types";
import { dayEnergy, dayFoodNoise, dayHunger } from "./checkin";
import { daysBetween, startOfDay } from "./dates";
import { FEELING_FINE } from "./effects";

export type CycleMetric = "hunger" | "energy" | "foodNoise" | "sleep" | "symptoms" | "weight";
type RatingMetric = Exclude<CycleMetric, "weight">;

export interface ShotCycle {
  id: string;
  shot: Shot;
  startDay: number;
  /** Exclusive calendar-day boundary: next shot day, or tomorrow for the current cycle. */
  endDay: number;
  dayCount: number;
  current: boolean;
}

export interface CycleDay {
  offset: number;
  day: number;
  hunger?: number;
  energy?: number;
  foodNoise?: number;
  sleep?: number;
  /** Highest severity actually logged that day; explicit Feeling fine = 0, no log = undefined. */
  symptoms?: number;
  weightLbs?: number;
  /** Actual daily weight minus the comparable baseline; never carried into unlogged days. */
  weight?: number;
}

export interface CycleMetricSummary {
  selected?: number;
  comparison?: number;
  selectedDays: number;
  comparisonDays: number;
  pairedDays: number;
  /** Mean difference only on relative days with records in both cycles. */
  pairedDifference?: number;
}

export interface CycleComparison {
  selected: ShotCycle;
  comparison?: ShotCycle;
  matchedDays: number;
  selectedDays: CycleDay[];
  comparisonDays: CycleDay[];
  summaries: Record<CycleMetric, CycleMetricSummary>;
  weightBaselineOffset?: number;
  weightEndOffset?: number;
}

/** Local calendar arithmetic, including 23/25-hour days around daylight saving changes. */
export function addCycleDays(day: number, amount: number): number {
  const date = new Date(day);
  date.setDate(date.getDate() + amount);
  return startOfDay(date.getTime());
}

export function shotCycles(shots: Shot[], now = Date.now()): ShotCycle[] {
  const sorted = [...shots].filter((shot) => shot.ts <= now).sort((a, b) => a.ts - b.ts);
  return sorted.map((shot, index) => {
    const startDay = startOfDay(shot.ts);
    const next = sorted[index + 1];
    const endDay = next ? startOfDay(next.ts) : addCycleDays(startOfDay(now), 1);
    return {
      id: shot.id,
      shot,
      startDay,
      endDay,
      dayCount: Math.max(0, daysBetween(startDay, endDay)),
      current: !next,
    };
  });
}

/** Numeric dose only: historical shots do not store medication identity. */
export function defaultComparisonId(cycles: ShotCycle[], selectedId: string): string | undefined {
  const selectedIndex = cycles.findIndex((cycle) => cycle.id === selectedId);
  const selected = cycles[selectedIndex];
  if (!selected) return undefined;
  return cycles.slice(0, selectedIndex).reverse().find((cycle) =>
    cycle.dayCount > 0 && cycle.shot.doseMg === selected.shot.doseMg,
  )?.id;
}

const mean = (values: number[]): number | undefined =>
  values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : undefined;

const defined = (value: number | undefined): value is number => value != null && Number.isFinite(value);

function dailyWeights(weights: WeightEntry[], now: number): Map<number, WeightEntry> {
  const map = new Map<number, WeightEntry>();
  for (const weight of weights) {
    if (weight.ts > now || !Number.isFinite(weight.lbs)) continue;
    const day = startOfDay(weight.ts);
    if (!map.has(day) || map.get(day)!.ts < weight.ts) map.set(day, weight);
  }
  return map;
}

function cycleDays(data: AppData, cycle: ShotCycle, length: number, weights: Map<number, WeightEntry>, now: number): CycleDay[] {
  const checkins = new Map<number, typeof data.checkins>();
  for (const entry of data.checkins) {
    const day = startOfDay(entry.day);
    checkins.set(day, [...(checkins.get(day) ?? []), entry]);
  }
  const symptoms = new Map<number, number>();
  for (const effect of data.effects) {
    if (effect.checkinDay == null && effect.ts > now) continue;
    if (!effect.effects.length) continue;
    const day = startOfDay(effect.checkinDay ?? effect.ts);
    const hasSymptoms = effect.effects.some((name) => name !== FEELING_FINE);
    const severity = hasSymptoms ? effect.severity : 0;
    symptoms.set(day, Math.max(symptoms.get(day) ?? 0, severity));
  }
  return Array.from({ length }, (_, offset) => {
    const day = addCycleDays(cycle.startDay, offset);
    const entries = checkins.get(day) ?? [];
    return {
      offset,
      day,
      hunger: mean(entries.map(dayHunger).filter(defined)),
      energy: mean(entries.map(dayEnergy).filter(defined)),
      foodNoise: mean(entries.map(dayFoodNoise).filter(defined)),
      sleep: mean(entries.flatMap((entry) => entry.sleep != null ? [entry.sleep] : [])),
      symptoms: symptoms.get(day),
      weightLbs: weights.get(day)?.lbs,
    };
  });
}

function summarize(metric: RatingMetric, selected: CycleDay[], comparison: CycleDay[]): CycleMetricSummary {
  const a = selected.map((day) => day[metric]).filter(defined);
  const b = comparison.map((day) => day[metric]).filter(defined);
  const differences = selected.flatMap((day, index) => {
    const left = day[metric];
    const right = comparison[index]?.[metric];
    return defined(left) && defined(right) ? [left - right] : [];
  });
  return {
    selected: mean(a), comparison: mean(b),
    selectedDays: a.length, comparisonDays: b.length,
    pairedDays: differences.length, pairedDifference: mean(differences),
  };
}

/**
 * Align on calendar days after each shot and stop at the shorter observed cycle.
 * Weight uses the nearest relative baseline day recorded in both cycles (within
 * seven days before the shot through shot day), then a shared measured end day.
 * This avoids comparing changes measured over different spans or stale baselines.
 */
export function compareCycles(
  data: AppData,
  selectedId: string,
  comparisonId?: string,
  now = Date.now(),
): CycleComparison | undefined {
  const cycles = shotCycles(data.shots, now);
  const selected = cycles.find((cycle) => cycle.id === selectedId);
  if (!selected) return undefined;
  const comparison = comparisonId !== selectedId ? cycles.find((cycle) => cycle.id === comparisonId) : undefined;
  const matchedDays = Math.min(selected.dayCount, comparison?.dayCount ?? selected.dayCount);
  const weights = dailyWeights(data.weights, now);
  const a = cycleDays(data, selected, matchedDays, weights, now);
  const b = comparison ? cycleDays(data, comparison, matchedDays, weights, now) : [];
  let weightBaselineOffset: number | undefined;
  for (let offset = 0; offset >= -7; offset--) {
    const first = weights.get(addCycleDays(selected.startDay, offset));
    const second = comparison ? weights.get(addCycleDays(comparison.startDay, offset)) : undefined;
    if (first && (!comparison || second)) {
      weightBaselineOffset = offset;
      for (const day of a) if (day.weightLbs != null) day.weight = day.weightLbs - first.lbs;
      for (const day of b) if (day.weightLbs != null && second) day.weight = day.weightLbs - second.lbs;
      break;
    }
  }
  const weightPairs = a.filter((day, index) =>
    day.offset > (weightBaselineOffset ?? 0) && defined(day.weight) && (!comparison || defined(b[index]?.weight)),
  );
  const weightEndOffset = weightPairs.at(-1)?.offset;
  const weightSelected = weightEndOffset != null ? a[weightEndOffset].weight : undefined;
  const weightComparison = weightEndOffset != null ? b[weightEndOffset]?.weight : undefined;
  return {
    selected, comparison, matchedDays, selectedDays: a, comparisonDays: b,
    weightBaselineOffset, weightEndOffset,
    summaries: {
      hunger: summarize("hunger", a, b),
      energy: summarize("energy", a, b),
      foodNoise: summarize("foodNoise", a, b),
      sleep: summarize("sleep", a, b),
      symptoms: summarize("symptoms", a, b),
      weight: {
        selected: weightSelected, comparison: weightComparison,
        selectedDays: a.filter((day) => defined(day.weightLbs)).length,
        comparisonDays: b.filter((day) => defined(day.weightLbs)).length,
        pairedDays: comparison ? weightPairs.length : 0,
      },
    },
  };
}
