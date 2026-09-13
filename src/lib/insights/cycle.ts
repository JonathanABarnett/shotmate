import type { AppData } from "../../types";
import { addCycleDays, compareCycles, defaultComparisonId, shotCycles } from "../cycleComparison";
import { daysBetween, startOfDay } from "../dates";
import { proteinGoal } from "../intake";

export interface CycleReview {
  cycleStart: number;
  daysIn: number;
  comparedDays: number;
  previousCycleStart?: number;
  doseMg: number;
  weightChangeLbs?: number;
  prevWeightChangeLbs?: number;
  activeMinutes: number;
  prevActiveMinutes?: number;
  proteinDaysHit: number;
  proteinDaysTracked: number;
  effectCount?: number;
  effectTrackedDays: number;
  prevEffectCount?: number;
  prevEffectTrackedDays?: number;
  winCount: number;
}

const within = <T extends { ts: number }>(items: T[], from: number, to: number) =>
  items.filter((i) => i.ts >= from && i.ts < to);

const minutesOf = (items: { minutes: number }[]) => items.reduce((s, a) => s + a.minutes, 0);

/** Latest cycle vs. the previous recorded mg dose, using the same calendar-day window. */
export function cycleReview(data: AppData, now = Date.now()): CycleReview | undefined {
  const cycles = shotCycles(data.shots, now);
  const current = cycles.at(-1);
  if (!current) return undefined;
  const result = compareCycles(data, current.id, defaultComparisonId(cycles, current.id), now)!;
  const start = current.startDay;
  const end = Math.min(addCycleDays(start, result.matchedDays), now + 1);
  const prevStart = result.comparison?.startDay;
  const prevEnd = prevStart != null ? addCycleDays(prevStart, result.matchedDays) : undefined;
  const goal = proteinGoal(data);
  const intakeDays = data.intake.filter((entry) => entry.day >= start && entry.day < end);
  const effectDays = result.summaries.symptoms.selectedDays;
  const prevEffectDays = result.summaries.symptoms.comparisonDays;

  return {
    cycleStart: current.shot.ts,
    daysIn: daysBetween(start, startOfDay(now)),
    comparedDays: result.matchedDays,
    previousCycleStart: result.comparison?.shot.ts,
    doseMg: current.shot.doseMg,
    weightChangeLbs: result.summaries.weight.selected,
    prevWeightChangeLbs: result.summaries.weight.comparison,
    activeMinutes: minutesOf(within(data.activities, start, end)),
    prevActiveMinutes: prevStart != null && prevEnd != null ? minutesOf(within(data.activities, prevStart, prevEnd)) : undefined,
    proteinDaysHit: new Set(intakeDays.filter((entry) => entry.proteinG >= goal).map((entry) => entry.day)).size,
    proteinDaysTracked: new Set(intakeDays.map((entry) => entry.day)).size,
    effectCount: effectDays ? result.selectedDays.filter((day) => (day.symptoms ?? 0) > 0).length : undefined,
    effectTrackedDays: effectDays,
    prevEffectCount: prevEffectDays ? result.comparisonDays.filter((day) => (day.symptoms ?? 0) > 0).length : undefined,
    prevEffectTrackedDays: result.comparison ? prevEffectDays : undefined,
    winCount: within(data.wins, start, end).length,
  };
}
