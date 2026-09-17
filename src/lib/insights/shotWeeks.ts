import type { AppData } from "../../types";
import { shotCycles, type ShotCycle } from "../cycleComparison";
import { startOfDay } from "../dates";
import { latestWeightPerDay, mean } from "./shared";

export interface ShotWeek {
  cycle: ShotCycle;
  /** 1-based, counted from the first shot on record */
  index: number;
  avgLbs?: number;
  weighIns: number;
  /** this week's average minus the previous week's — negative while losing */
  changeLbs?: number;
  avgKcal?: number;
  kcalDays: number;
  activeMinutes: number;
}

export interface ShotWeeksInsight {
  /** oldest first, at most MAX_WEEKS */
  weeks: ShotWeek[];
  /** mean week-to-week change across the weeks that have one */
  avgChangeLbs?: number;
  /** calories rose two weeks running by at least KCAL_RISE each step */
  kcalRising: boolean;
  /** the last three weekly calorie averages behind kcalRising, oldest first */
  kcalTrail: number[];
}

export const MAX_SHOT_WEEKS = 6;
const MIN_WEIGH_INS = 3;
const MIN_KCAL_DAYS = 3;
const MIN_WEEKS = 2;
const KCAL_RISE = 120;

/** Each shot cycle as a row: 7-day-style average weight, its change, calories, and movement. */
export function shotWeeks(data: AppData, now = Date.now()): ShotWeeksInsight | undefined {
  const cycles = shotCycles(data.shots, now).filter((c) => c.dayCount > 0);
  if (cycles.length < MIN_WEEKS) return undefined;
  const today = startOfDay(now);
  const weights = latestWeightPerDay(data.weights.filter((w) => w.ts <= now));

  let previousAvg: number | undefined;
  const all: ShotWeek[] = cycles.map((cycle, i) => {
    const inWeek = (ts: number) => ts >= cycle.startDay && ts < cycle.endDay;
    const lbs = weights.filter((w) => inWeek(w.ts)).map((w) => w.lbs);
    const avgLbs = lbs.length >= MIN_WEIGH_INS ? mean(lbs) : undefined;
    // today's calories are still being typed in — count completed days only
    const kcal = data.intake.filter((d) => inWeek(startOfDay(d.day)) && startOfDay(d.day) < today && d.kcal != null && Number.isFinite(d.kcal) && d.kcal > 0).map((d) => d.kcal!);
    const week: ShotWeek = {
      cycle,
      index: i + 1,
      avgLbs,
      weighIns: lbs.length,
      changeLbs: avgLbs != null && previousAvg != null ? avgLbs - previousAvg : undefined,
      avgKcal: kcal.length >= MIN_KCAL_DAYS ? Math.round(mean(kcal)!) : undefined,
      kcalDays: kcal.length,
      activeMinutes: data.activities.filter((a) => inWeek(a.ts) && a.ts <= now && a.minutes > 0).reduce((s, a) => s + a.minutes, 0),
    };
    if (avgLbs != null) previousAvg = avgLbs;
    return week;
  });
  if (all.filter((w) => w.avgLbs != null).length < MIN_WEEKS) return undefined;

  const weeks = all.slice(-MAX_SHOT_WEEKS);
  const changes = weeks.flatMap((w) => (w.changeLbs != null ? [w.changeLbs] : []));
  const kcalTrail = weeks.flatMap((w) => (w.avgKcal != null ? [w.avgKcal] : [])).slice(-3);
  const kcalRising = kcalTrail.length === 3 && kcalTrail[1] - kcalTrail[0] >= KCAL_RISE && kcalTrail[2] - kcalTrail[1] >= KCAL_RISE;
  return { weeks, avgChangeLbs: mean(changes), kcalRising, kcalTrail };
}
