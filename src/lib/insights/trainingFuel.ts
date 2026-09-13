import type { ActivityEntry, AppData, CheckinEntry, DailyIntake } from "../../types";
import { dayEnergy, dayHunger } from "../checkin";
import { startOfDay } from "../dates";

const WINDOW_DAYS = 7;

export interface TrainingFuelDay {
  day: number;
  kcal?: number;
  proteinG?: number;
  hunger?: number;
  energy?: number;
  activities: ActivityEntry[];
  activityMinutes: number;
}

export interface TrainingFuel {
  /** Seven completed local dates, newest first. Today is still in progress. */
  days: TrainingFuelDay[];
  from: number;
  through: number;
  windowDays: number;
  foodDays: number;
  avgKcal?: number;
  activityDays: number;
  sessions: number;
  activityMinutes: number;
  runSessions: number;
  walkSessions: number;
}

function shiftDay(day: number, amount: number): number {
  const date = new Date(day);
  date.setDate(date.getDate() + amount);
  return startOfDay(date.getTime());
}

/** Daily totals are replacements, never additions. A duplicate date keeps its last stored total. */
function totalsByDay<T extends { day: number }>(items: T[], from: number, to: number): Map<number, T> {
  const days = new Map<number, T>();
  for (const item of items) {
    const day = startOfDay(item.day);
    if (Number.isFinite(day) && day >= from && day < to) days.set(day, item);
  }
  return days;
}

function loggedKcal(intake: DailyIntake | undefined): number | undefined {
  return intake?.kcal != null && Number.isFinite(intake.kcal) && intake.kcal >= 0 ? intake.kcal : undefined;
}

function ratings(checkin: CheckinEntry | undefined): Pick<TrainingFuelDay, "hunger" | "energy"> {
  return checkin ? { hunger: dayHunger(checkin), energy: dayEnergy(checkin) } : {};
}

/** Food and workouts share dates for context; no exercise calories or inferred rest days. */
export function trainingFuel(data: Pick<AppData, "intake" | "activities" | "checkins">, now = Date.now()): TrainingFuel {
  const today = startOfDay(now);
  const from = shiftDay(today, -WINDOW_DAYS);
  const intake = totalsByDay(data.intake, from, today);
  const checkins = totalsByDay(data.checkins, from, today);
  // Repeated copies of the same stored activity are one session. Distinct ids remain distinct sessions.
  const uniqueActivities = new Map(data.activities.map((entry) => [entry.id, entry]));
  const activities = [...uniqueActivities.values()].filter((entry) =>
    Number.isFinite(entry.ts) && entry.ts >= from && entry.ts < today && Number.isFinite(entry.minutes) && entry.minutes > 0
  );
  const days = Array.from({ length: WINDOW_DAYS }, (_, index): TrainingFuelDay => {
    const day = shiftDay(today, -1 - index);
    const fuel = intake.get(day);
    const moves = activities.filter((entry) => startOfDay(entry.ts) === day).sort((a, b) => a.ts - b.ts);
    return {
      day,
      kcal: loggedKcal(fuel),
      // Older records use zero for untracked protein, so it cannot be distinguished from an explicit zero.
      proteinG: fuel && Number.isFinite(fuel.proteinG) && fuel.proteinG > 0 ? fuel.proteinG : undefined,
      ...ratings(checkins.get(day)),
      activities: moves,
      activityMinutes: moves.reduce((sum, entry) => sum + entry.minutes, 0),
    };
  });
  const calories = days.flatMap((entry) => entry.kcal == null ? [] : [entry.kcal]);

  return {
    days,
    from,
    through: shiftDay(today, -1),
    windowDays: WINDOW_DAYS,
    foodDays: calories.length,
    avgKcal: calories.length ? Math.round(calories.reduce((sum, kcal) => sum + kcal, 0) / calories.length) : undefined,
    activityDays: days.filter((entry) => entry.activities.length > 0).length,
    sessions: activities.length,
    activityMinutes: activities.reduce((sum, entry) => sum + entry.minutes, 0),
    runSessions: activities.filter((entry) => entry.type === "run").length,
    walkSessions: activities.filter((entry) => entry.type === "walk").length,
  };
}
