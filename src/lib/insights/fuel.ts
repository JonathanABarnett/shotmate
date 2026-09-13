import type { AppData, DailyIntake, WeightEntry } from "../../types";
import { startOfDay } from "../dates";
import { slopeLbsPerWeek } from "../weight";
import { mean } from "./shared";

export interface FuelCheck {
  avgKcal: number;
  days: number;
  weeklyRateLbs: number;
  impliedBurnKcal: number;
  lowDays7: number;
  loggedDays7: number;
  windowDays: number;
  summary: string;
  careNote?: string;
}

const MIN_DAYS = 10;
const WINDOW_DAYS = 21;
const KCAL_PER_LB = 3500;
const LOW_KCAL = 1200;
const LOW_DAYS_WORTH_NOTING = 3;

function shiftDay(day: number, amount: number): number {
  const date = new Date(day);
  date.setDate(date.getDate() + amount);
  return startOfDay(date.getTime());
}

/** Observed food totals alongside weight change in the same completed calendar window. */
export function fuelVsPace(data: AppData, now = Date.now()): FuelCheck | undefined {
  const today = startOfDay(now);
  const windowStart = shiftDay(today, -WINDOW_DAYS);
  const byDay = new Map<number, DailyIntake>();
  for (const entry of data.intake) {
    const day = startOfDay(entry.day);
    if (Number.isFinite(day) && day >= windowStart && day < today) byDay.set(day, { ...entry, day });
  }
  const logged = [...byDay.values()].filter((entry) => entry.kcal != null && Number.isFinite(entry.kcal) && entry.kcal >= 0);
  if (logged.length < MIN_DAYS) return undefined;
  const weightsByDay = new Map<number, WeightEntry>();
  for (const entry of data.weights) {
    if (!Number.isFinite(entry.ts) || entry.ts < windowStart || entry.ts >= today || !Number.isFinite(entry.lbs) || entry.lbs <= 0) continue;
    const day = startOfDay(entry.ts);
    const previous = weightsByDay.get(day);
    if (!previous || entry.ts >= previous.ts) weightsByDay.set(day, entry);
  }
  const rate = slopeLbsPerWeek([...weightsByDay.values()].sort((a, b) => a.ts - b.ts));
  if (rate == null) return undefined;

  const avgKcal = Math.round(mean(logged.map((i) => i.kcal!))!);
  // Retained for compatibility only. A fixed energy-per-pound model is not measured expenditure.
  const impliedBurnKcal = Math.round(avgKcal - (rate * KCAL_PER_LB) / 7);
  const lastWeek = logged.filter((entry) => entry.day >= shiftDay(today, -7));
  const lowDays7 = lastWeek.filter((entry) => entry.kcal! < LOW_KCAL).length;

  const direction = rate <= -0.2 ? "downward" : rate >= 0.2 ? "upward" : "fairly level";
  const summary = `Your recorded food averaged ${avgKcal} kcal across ${logged.length} of these ${WINDOW_DAYS} days, alongside a ${direction} weight trend. This describes the logs; it does not measure calorie burn or explain the change.`;
  const careNote =
    lowDays7 >= LOW_DAYS_WORTH_NOTING
      ? `${lowDays7} of ${lastWeek.length} days with calorie totals in the past 7 completed days were below ${LOW_KCAL} kcal. Check that those totals include the whole day; this cutoff is not a personal calorie target.`
      : undefined;

  return { avgKcal, days: logged.length, weeklyRateLbs: rate, impliedBurnKcal, lowDays7, loggedDays7: lastWeek.length, windowDays: WINDOW_DAYS, summary, careNote };
}
