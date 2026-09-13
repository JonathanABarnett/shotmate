import type { AppData, CheckinEntry, CheckinSlot, Scale5 } from "../types";
import { dayFoodNoise, SLOTS } from "./checkin";
import { daysBetween, startOfDay } from "./dates";
import { FEELING_FINE } from "./effects";

const MIN_LOGGED_DAYS = 3;
const SYMPTOM_WINDOW_DAYS = 14;
const NOISE_WINDOW_DAYS = 7;

export interface SymptomFreeDays {
  days: number;
  loggedDays: number;
  windowDays: number;
}

export interface FoodNoiseChange {
  previousMean: number;
  recentMean: number;
  previousDays: number;
  recentDays: number;
  windowDays: number;
  previousStart: number;
  recentStart: number;
  /** Last completed calendar day, inclusive. */
  recentEnd: number;
}

export interface DailyPatterns {
  symptomFree?: SymptomFreeDays;
  foodNoise?: FoodNoiseChange;
}

/** Calendar arithmetic keeps local midnight boundaries intact across DST. */
function shiftDay(day: number, amount: number): number {
  const date = new Date(day);
  date.setDate(date.getDate() + amount);
  return startOfDay(date.getTime());
}

function symptomFreeDays(data: Pick<AppData, "effects">, now: number): SymptomFreeDays | undefined {
  const today = startOfDay(now);
  const from = shiftDay(today, 1 - SYMPTOM_WINDOW_DAYS);
  const days = new Map<number, { fine: boolean; symptoms: boolean }>();

  for (const entry of data.effects) {
    // Daily summaries belong to their chosen calendar day; ordinary events retain their exact time.
    if (entry.checkinDay == null && entry.ts > now) continue;
    const day = startOfDay(entry.checkinDay ?? entry.ts);
    if (!Number.isFinite(day) || day < from || day > today) continue;
    const tags = entry.effects.map((tag) => tag.trim()).filter(Boolean);
    if (tags.length === 0) continue;
    const state = days.get(day) ?? { fine: false, symptoms: false };
    state.fine ||= tags.includes(FEELING_FINE);
    // Even a malformed mixed "fine + symptom" entry cannot count as a symptom-free day.
    state.symptoms ||= tags.some((tag) => tag !== FEELING_FINE);
    days.set(day, state);
  }

  if (days.size < MIN_LOGGED_DAYS) return undefined;
  return {
    days: [...days.values()].filter((day) => day.fine && !day.symptoms).length,
    loggedDays: days.size,
    windowDays: SYMPTOM_WINDOW_DAYS,
  };
}

function validScale(value: unknown): value is Scale5 {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 5;
}

/** Merge duplicate days by slot, so neither duplicate entries nor extra readings weight a day more. */
function foodNoiseDays(checkins: CheckinEntry[], from: number, to: number): number[] {
  const days = new Map<number, Partial<Record<CheckinSlot, { foodNoise: Scale5 }>>>();
  for (const entry of checkins) {
    const day = startOfDay(entry.day);
    if (!Number.isFinite(day) || day < from || day >= to) continue;
    for (const { key } of SLOTS) {
      const value = entry.slots?.[key]?.foodNoise;
      if (!validScale(value)) continue;
      const slots = days.get(day) ?? {};
      slots[key] = { foodNoise: value };
      days.set(day, slots);
    }
  }
  return [...days].flatMap(([day, slots]) => {
    const value = dayFoodNoise({ id: "daily-pattern", day, slots });
    return value == null ? [] : [value];
  });
}

/** Descriptive findings only: unknown days are omitted, and each observed day has equal weight. */
export function dailyPatterns(data: Pick<AppData, "effects" | "checkins">, now = Date.now()): DailyPatterns {
  const today = startOfDay(now);
  const recentStart = shiftDay(today, -NOISE_WINDOW_DAYS);
  const previousStart = shiftDay(recentStart, -NOISE_WINDOW_DAYS);
  const recent = foodNoiseDays(data.checkins, recentStart, today);
  const previous = foodNoiseDays(data.checkins, previousStart, recentStart);
  const average = (values: number[]) => values.reduce((total, value) => total + value, 0) / values.length;

  return {
    symptomFree: symptomFreeDays(data, now),
    foodNoise: recent.length >= MIN_LOGGED_DAYS && previous.length >= MIN_LOGGED_DAYS
      ? {
          previousMean: average(previous),
          recentMean: average(recent),
          previousDays: previous.length,
          recentDays: recent.length,
          windowDays: NOISE_WINDOW_DAYS,
          previousStart,
          recentStart,
          recentEnd: shiftDay(today, -1),
        }
      : undefined,
  };
}

function hasCheckin(entry: CheckinEntry): boolean {
  return validScale(entry.sleep) || validScale(entry.hunger) || validScale(entry.energy) || !!entry.note?.trim() ||
    SLOTS.some(({ key }) => {
      const moment = entry.slots?.[key];
      return validScale(moment?.hunger) || validScale(moment?.energy) || validScale(moment?.foodNoise);
    });
}

/** For saving today's check-in: works with either the pre-save or post-save list. */
export function returnToCheckinMessage(checkins: CheckinEntry[], now = Date.now()): string | undefined {
  const today = startOfDay(now);
  const priorDays = checkins
    .filter(hasCheckin)
    .map((entry) => startOfDay(entry.day))
    .filter((day) => Number.isFinite(day) && day < today);
  if (priorDays.length === 0) return undefined;
  const latest = Math.max(...priorDays);
  if (daysBetween(latest, today) < 3) return undefined;
  return "Welcome back. Today's check-in counts; there's no need to fill every gap.";
}
