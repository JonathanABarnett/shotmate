import type { AppData, CheckinEntry } from "../../types";
import { dayFoodNoise, momentsOf } from "../checkin";
import { dailyPatterns } from "../dailyEncouragement";
import { daysBetween, startOfDay } from "../dates";
import { FEELING_FINE } from "../effects";
import type { CrewEventKind } from "./freshVoices";

export interface CrewEvent {
  key: string;
  ts: number;
  kind: CrewEventKind;
  title: string;
  detail?: string;
  sourceDay?: number;
  sourceKind?: "daily" | "win" | "activity" | "effect" | "insights";
  sourceId?: string;
  gentle?: boolean;
}

interface DayContext {
  day: number;
  daily: boolean;
  checkins: CheckinEntry[];
  fine: boolean;
  symptoms: boolean;
  roughSymptoms: boolean;
  lowEnergy: boolean;
  lowSleep: boolean;
  effectId?: string;
  effectTs?: number;
  roughEffectId?: string;
  roughEffectTs?: number;
}

const RECENT_DAYS = 28;
const CALLBACK_DAYS = 28;
const MIN_ACTIVITY_MINUTES = 10;

/** Calendar arithmetic preserves the intended local date through daylight saving changes. */
function shiftDay(day: number, amount: number): number {
  const date = new Date(day);
  date.setDate(date.getDate() + amount);
  return startOfDay(date.getTime());
}

/** A stable summary time, never Date.now() or a drifting "N days ago" timestamp. */
function summaryTime(day: number): number {
  const date = new Date(day);
  date.setHours(18, 0, 0, 0);
  return date.getTime();
}

function weekStart(day: number): number {
  return shiftDay(day, -((new Date(day).getDay() + 6) % 7));
}

const dateLabel = (day: number): string => new Date(day).toLocaleDateString("en-US", {
  month: "short", day: "numeric", year: "numeric",
});
const validScale = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 5;

function meaningfulCheckin(entry: CheckinEntry): boolean {
  return validScale(entry.sleep) || !!entry.note?.trim() || momentsOf(entry).some((moment) =>
    validScale(moment.hunger) || validScale(moment.energy) || validScale(moment.foodNoise),
  );
}

function contexts(data: AppData, now: number): DayContext[] {
  const today = startOfDay(now);
  const days = new Map<number, DayContext>();
  const get = (day: number) => {
    let context = days.get(day);
    if (!context) {
      context = {
        day, daily: false, checkins: [], fine: false, symptoms: false,
        roughSymptoms: false, lowEnergy: false, lowSleep: false,
      };
      days.set(day, context);
    }
    return context;
  };

  for (const entry of data.checkins) {
    const day = startOfDay(entry.day);
    if (!Number.isFinite(day) || day > today || !meaningfulCheckin(entry)) continue;
    const context = get(day);
    context.daily = true;
    context.checkins.push(entry);
    context.lowSleep ||= validScale(entry.sleep) && entry.sleep <= 2;
    context.lowEnergy ||= momentsOf(entry).some((moment) => validScale(moment.energy) && moment.energy <= 2);
  }
  for (const entry of data.intake) {
    const day = startOfDay(entry.day);
    if (!Number.isFinite(day) || day > today) continue;
    if ([entry.proteinG, entry.waterFlOz, entry.kcal].some((value) => typeof value === "number" && Number.isFinite(value) && value > 0)) {
      get(day).daily = true;
    }
  }
  for (const entry of data.effects) {
    if (entry.checkinDay == null && entry.ts > now) continue;
    const day = startOfDay(entry.checkinDay ?? entry.ts);
    const tags = entry.effects.map((tag) => tag.trim()).filter(Boolean);
    if (!Number.isFinite(day) || day > today || tags.length === 0) continue;
    const context = get(day);
    const hasSymptoms = tags.some((tag) => tag !== FEELING_FINE);
    context.daily ||= entry.checkinDay != null;
    context.fine ||= tags.includes(FEELING_FINE);
    context.symptoms ||= hasSymptoms;
    context.roughSymptoms ||= hasSymptoms && entry.severity === 3;
    // An ordinary event can be linked to its actual recorded timestamp. Daily
    // summaries use their selected date, including when they were backfilled.
    if (entry.checkinDay == null && Number.isFinite(entry.ts)) {
      if (context.effectTs == null || entry.ts > context.effectTs || (entry.ts === context.effectTs && entry.id > (context.effectId ?? ""))) {
        context.effectTs = entry.ts;
        context.effectId = entry.id;
      }
      if (hasSymptoms && entry.severity === 3 && (context.roughEffectTs == null || entry.ts > context.roughEffectTs)) {
        context.roughEffectTs = entry.ts;
        context.roughEffectId = entry.id;
      }
    }
  }
  return [...days.values()].sort((a, b) => a.day - b.day);
}

function sourceFor(context: DayContext, rough = false): Pick<CrewEvent, "sourceDay" | "sourceKind" | "sourceId"> {
  return {
    sourceDay: context.day,
    sourceKind: context.daily ? "daily" : "effect",
    sourceId: context.daily ? `daily-${context.day}` : (rough ? context.roughEffectId : context.effectId),
  };
}

/**
 * Factual, source-linked reasons for a fictional crew comment. Dates determine
 * the event identity and timestamp, so opening the app later does not repost an
 * old check-in as a new one. At most one primary daily context wins each date.
 * Activity, weekly insights, and old-win callbacks remain separate contexts for
 * the feed to schedule and rate-limit.
 */
export function crewEvents(data: AppData, now = Date.now()): CrewEvent[] {
  if (!Number.isFinite(now)) return [];
  const today = startOfDay(now);
  const recentStart = shiftDay(today, 1 - RECENT_DAYS);
  const days = contexts(data, now);
  const dailyDays = days.filter((context) => context.daily);
  const firstDaily = dailyDays[0]?.day;
  const firstFoodNoise = days.find((context) => context.checkins.some((entry) => {
    const value = dayFoodNoise(entry);
    return value != null && Number.isFinite(value) && value >= 1 && value <= 5;
  }))?.day;
  const primary = new Map<number, { priority: number; event: CrewEvent }>();
  const other: CrewEvent[] = [];
  const eligible = (event: CrewEvent) => Number.isFinite(event.ts) && event.ts >= recentStart && event.ts <= now;
  const addPrimary = (day: number, priority: number, event: CrewEvent) => {
    if (!eligible(event)) return;
    const previous = primary.get(day);
    if (!previous || previous.priority < priority || (previous.priority === priority && event.key < previous.event.key)) {
      primary.set(day, { priority, event });
    }
  };
  const fineWeeks = new Set<number>();
  let previousDaily: number | undefined;

  for (const context of days) {
    const day = context.day;
    const ts = context.daily ? summaryTime(day) : (context.effectTs ?? summaryTime(day));
    const source = sourceFor(context);
    if (context.roughSymptoms || context.lowSleep || context.lowEnergy) {
      const reasons = [
        ...(context.roughSymptoms ? ["symptoms marked rough"] : []),
        ...(context.lowSleep ? ["sleep rated 1–2/5"] : []),
        ...(context.lowEnergy ? ["an energy reading of 1–2/5"] : []),
      ];
      addPrimary(day, 100, {
        key: `crew:rough:${day}`, ts: context.daily ? ts : (context.roughEffectTs ?? ts), kind: "rough",
        title: "A rough patch in the log",
        detail: `${dateLabel(day)} includes ${reasons.join(" and ")}.`,
        ...sourceFor(context, true), gentle: true,
      });
    }
    if (context.daily) {
      const gap = previousDaily != null ? daysBetween(previousDaily, day) : 0;
      if (gap >= 3) addPrimary(day, 90, {
        key: `crew:return:${day}`, ts, kind: "return", title: "A return to daily logging",
        detail: `Daily logs dated ${dateLabel(previousDaily!)} and ${dateLabel(day)}, ${gap} calendar days apart. This entry counts on its own.`,
        ...source, gentle: true,
      });
      previousDaily = day;
      if (day === firstFoodNoise) addPrimary(day, 80, {
        key: `crew:first-food-noise:${day}`, ts, kind: "checkin", title: "A first food-noise reading",
        detail: `Food noise first appears in the daily log dated ${dateLabel(day)}.`, ...source,
      });
      if (day === firstDaily) addPrimary(day, 70, {
        key: `crew:first-checkin:${day}`, ts, kind: "checkin", title: "Your first daily check-in",
        detail: `A daily log is recorded for ${dateLabel(day)}.`, ...source,
      });
    }
    // One explicit symptom-free context per calendar week, with all symptom
    // sources checked first. Missing or contradictory data can never qualify.
    if (context.fine && !context.symptoms) {
      const week = weekStart(day);
      if (!fineWeeks.has(week)) addPrimary(day, 30, {
        key: `crew:fine:${day}`, ts, kind: "fine", title: "A feeling-fine day on record",
        detail: `Feeling fine was explicitly recorded for ${dateLabel(day)}, with no symptoms logged for that date.`,
        ...source, gentle: true,
      });
      fineWeeks.add(week);
    }
  }

  for (let day = recentStart; day <= today; day = shiftDay(day, 1)) {
    const weekday = new Date(day).getDay();
    // Sunday: one count of unique daily-log dates in this Monday–Sunday week.
    if (weekday === 0) {
      const from = shiftDay(day, -6);
      const recorded = dailyDays.filter((context) => context.day >= from && context.day <= day);
      if (recorded.length >= 4) addPrimary(day, 40, {
        key: `crew:consistency:${from}`, ts: summaryTime(day), kind: "consistency",
        title: `${recorded.length} of 7 days recorded`,
        detail: `Daily logs on ${recorded.length} separate dates, ${dateLabel(from)}–${dateLabel(day)}.`,
        sourceKind: "daily", sourceDay: recorded.at(-1)!.day, sourceId: `daily-${recorded.at(-1)!.day}`,
      });
    }
    // Monday: both seven-day windows are complete, each with >=3 real dates.
    if (weekday === 1) {
      const pattern = dailyPatterns(data, day).foodNoise;
      if (pattern) {
        const previousEnd = shiftDay(pattern.recentStart, -1);
        const event: CrewEvent = {
          key: `crew:food-noise-week:${day}`, ts: summaryTime(day), kind: "foodNoise",
          title: "Food noise across two recorded weeks",
          detail: `${dateLabel(pattern.previousStart)}–${dateLabel(previousEnd)}: ${pattern.previousMean.toFixed(1)}/5 from ${pattern.previousDays}/7 recorded days. ${dateLabel(pattern.recentStart)}–${dateLabel(pattern.recentEnd)}: ${pattern.recentMean.toFixed(1)}/5 from ${pattern.recentDays}/7 recorded days.`,
          sourceKind: "insights", sourceDay: pattern.recentEnd,
        };
        if (eligible(event)) other.push(event);
      }
    }
  }

  const activityDays = new Map<number, typeof data.activities>();
  const seenActivityIds = new Set<string>();
  for (const activity of [...data.activities].sort((a, b) => a.ts - b.ts || a.id.localeCompare(b.id))) {
    if (seenActivityIds.has(activity.id) || !["run", "walk"].includes(activity.type) || !Number.isFinite(activity.ts) || activity.ts < recentStart || activity.ts > now || !Number.isFinite(activity.minutes) || activity.minutes <= 0) continue;
    seenActivityIds.add(activity.id);
    const day = startOfDay(activity.ts);
    activityDays.set(day, [...(activityDays.get(day) ?? []), activity]);
  }
  for (const [day, activities] of activityDays) {
    const total = activities.reduce((sum, activity) => sum + activity.minutes, 0);
    if (total < MIN_ACTIVITY_MINUTES) continue;
    const latest = activities.at(-1)!;
    const label = activities.every((activity) => activity.type === "walk") ? "walking"
      : activities.every((activity) => activity.type === "run") ? "running" : "running and walking";
    other.push({
      key: `crew:c25k:${day}`, ts: latest.ts, kind: "c25k",
      title: `${Number(total.toFixed(2))} minutes of ${label} logged`,
      detail: `${activities.length} ${activities.length === 1 ? "activity" : "activities"} recorded for ${dateLabel(day)}.`,
      sourceKind: "activity", sourceDay: day, sourceId: latest.id,
    });
  }

  const callbacks = new Map<number, CrewEvent>();
  for (const win of [...data.wins].sort((a, b) => a.ts - b.ts || a.id.localeCompare(b.id))) {
    if (!Number.isFinite(win.ts) || win.ts > now || !win.text.trim()) continue;
    const day = shiftDay(startOfDay(win.ts), CALLBACK_DAYS);
    const event: CrewEvent = {
      key: `crew:callback:${win.id}:${CALLBACK_DAYS}`, ts: summaryTime(day), kind: "callback", title: win.text.trim(),
      detail: `A win recorded on ${dateLabel(win.ts)}, revisited 28 calendar days later.`,
      sourceKind: "win", sourceDay: startOfDay(win.ts), sourceId: win.id,
    };
    if (eligible(event) && !callbacks.has(day)) callbacks.set(day, event);
  }

  return [...primary.values()].map(({ event }) => event).concat(other, [...callbacks.values()])
    .sort((a, b) => b.ts - a.ts || a.key.localeCompare(b.key));
}
