import type { ActivityEntry, ActivityType, AppData, CheckinEntry, CheckinMoment, Entry, Scale5, WinEntry } from "../types";
import { ACTIVITY_TYPES } from "./activity";
import { validC25kSession } from "./c25k";
import { dayEnergy, dayFoodNoise, dayHunger, SLOTS } from "./checkin";
import { startOfDay } from "./dates";
import { FEELING_FINE } from "./effects";
import { buildEntries } from "./entries";

export const RECAP_WEEK_COUNT = 8;
export type RecapRatingKey = "hunger" | "energy" | "foodNoise" | "sleep";
export interface RecapRating { key: RecapRatingKey; label: string; average?: number; days: number }
export interface RecapActivityGroup { type: ActivityType; label: string; count: number; minutes: number }

export interface WeeklyRecap {
  key: string;
  /** Zero is the latest completed Monday–Sunday week. */
  weeksAgo: number;
  startDay: number;
  /** Exclusive local Monday boundary. */
  endDay: number;
  days: number[];
  narrative: string;
  encouragement: string;
  stats: { value: string; label: string }[];
  loggingDays: number;
  weightDays: number;
  checkinDays: number;
  activeMinutes: number;
  activityGroups: RecapActivityGroup[];
  activities: ActivityEntry[];
  c25kSessions: ActivityEntry[];
  c25kCompleted: number;
  c25kAdapted: number;
  longestRunMinutes?: number;
  ratings: RecapRating[];
  symptomDays: number;
  feelingFineDays: number;
  dailyDays: number[];
  win?: WinEntry;
  sources: Entry[];
}

function shiftDay(day: number, amount: number): number {
  const date = new Date(day);
  date.setDate(date.getDate() + amount);
  return startOfDay(date.getTime());
}

/** Calendar weeks remain seven local dates even across 23/25-hour DST days. */
export function recapWeekBounds(now = Date.now(), weeksAgo = 0) {
  const safeOffset = Number.isFinite(weeksAgo) ? Math.max(0, Math.min(RECAP_WEEK_COUNT - 1, Math.floor(weeksAgo))) : 0;
  const today = startOfDay(now);
  const monday = shiftDay(today, -((new Date(today).getDay() + 6) % 7));
  const endDay = shiftDay(monday, -7 * safeOffset);
  const startDay = shiftDay(endDay, -7);
  return { weeksAgo: safeOffset, startDay, endDay, days: Array.from({ length: 7 }, (_, index) => shiftDay(startDay, index)) };
}

const validScale = (value: unknown): value is Scale5 => typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 5;
const positive = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;
const distinct = <T extends { id: string }>(items: T[]): T[] => [...new Map(items.map((item) => [item.id, item])).values()];
const mean = (values: number[]) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : undefined;
const recorded = (value: number | undefined): value is number => value != null && Number.isFinite(value);

/** Merge duplicate dates by slot, retaining one reading per field per slot. */
function dailyCheckins(entries: CheckinEntry[]): CheckinEntry[] {
  const byDay = new Map<number, CheckinEntry>();
  for (const entry of entries) {
    const day = startOfDay(entry.day);
    const combined = byDay.get(day) ?? { id: entry.id, day };
    if (validScale(entry.sleep)) combined.sleep = entry.sleep;
    if (validScale(entry.hunger)) combined.hunger = entry.hunger;
    if (validScale(entry.energy)) combined.energy = entry.energy;
    if (entry.note?.trim()) combined.note = entry.note.trim();
    for (const { key } of SLOTS) {
      const source = entry.slots?.[key];
      if (!source) continue;
      for (const field of ["hunger", "energy", "foodNoise"] as const) {
        if (!validScale(source[field])) continue;
        combined.slots ??= {};
        const moment: CheckinMoment = combined.slots[key] ?? {};
        moment[field] = source[field];
        combined.slots[key] = moment;
      }
    }
    if (combined.sleep != null || combined.hunger != null || combined.energy != null || combined.note || Object.keys(combined.slots ?? {}).length) byDay.set(day, combined);
  }
  return [...byDay.values()].sort((a, b) => a.day - b.day);
}

function activityPhrase(group: RecapActivityGroup): string {
  const nouns: Record<ActivityType, [string, string]> = {
    run: ["run", "runs"], walk: ["walk", "walks"], ride: ["ride", "rides"],
    strength: ["strength session", "strength sessions"], other: ["other activity", "other activities"],
  };
  return `${group.count} ${nouns[group.type][group.count === 1 ? 0 : 1]}`;
}

/** A permanent, source-backed recap; no weekday gate or dismissal state. */
export function weeklyRecap(data: AppData, now = Date.now(), weeksAgo = 0): WeeklyRecap {
  const bounds = recapWeekBounds(now, weeksAgo);
  const { startDay, endDay } = bounds;
  const inWeek = (ts: number) => Number.isFinite(ts) && ts >= startDay && ts < endDay && ts <= now;
  const timed = <T extends { id: string; ts: number }>(items: T[]) => distinct(items).filter((entry) => inWeek(entry.ts));
  const checkins = dailyCheckins(data.checkins.filter((entry) => inWeek(startOfDay(entry.day))));
  const effects = distinct(data.effects).filter((entry) => inWeek(entry.checkinDay ?? entry.ts) && entry.effects.some((tag) => tag.trim()))
    .map((entry) => entry.checkinDay != null ? { ...entry, checkinDay: startOfDay(entry.checkinDay) } : entry);
  const intake = [...new Map(data.intake.filter((entry) => inWeek(startOfDay(entry.day)) && (
    positive(entry.proteinG) || positive(entry.waterFlOz) || (typeof entry.kcal === "number" && Number.isFinite(entry.kcal) && entry.kcal >= 0)
  )).map((entry) => [startOfDay(entry.day), { ...entry, day: startOfDay(entry.day) }])).values()];
  const weights = timed(data.weights).filter((entry) => positive(entry.lbs));
  const activities = timed(data.activities).filter((entry) => positive(entry.minutes));
  const wins = timed(data.wins).filter((entry) => entry.text.trim()).sort((a, b) => b.ts - a.ts);
  const filtered: AppData = {
    ...data, checkins, effects, intake, weights, activities, wins,
    shots: timed(data.shots).filter((entry) => positive(entry.doseMg)),
    measures: timed(data.measures).filter((entry) => Object.values(entry.valuesIn).some(positive)),
    photos: timed(data.photos),
    vitals: timed(data.vitals).filter((entry) => Object.values(entry.values).some((value) => typeof value === "number" && Number.isFinite(value))),
  };
  const sources = buildEntries(filtered);
  const loggingDays = new Set(sources.map((entry) => startOfDay(entry.item.ts))).size;
  const weightDays = new Set(weights.map((entry) => startOfDay(entry.ts))).size;
  const dailyDays = sources.flatMap((entry) => entry.kind === "daily" ? [entry.item.day] : []).sort((a, b) => a - b);
  const activeMinutes = activities.reduce((sum, entry) => sum + entry.minutes, 0);
  const activityGroups = ACTIVITY_TYPES.flatMap(({ key, label }) => {
    const entries = activities.filter((entry) => entry.type === key);
    return entries.length ? [{ type: key, label, count: entries.length, minutes: entries.reduce((sum, entry) => sum + entry.minutes, 0) }] : [];
  });
  const c25kSessions = activities.filter((entry) => validC25kSession(entry));
  const c25kCompleted = c25kSessions.filter((entry) => entry.c25k!.outcome === "completed").length;
  const c25kAdapted = c25kSessions.length - c25kCompleted;
  const longestIntervals = c25kSessions.flatMap((entry) => entry.c25k?.longestRunMinutes != null ? [entry.c25k.longestRunMinutes] : []);
  const ratings: RecapRating[] = ([
    ["hunger", "Hunger", checkins.map(dayHunger)],
    ["energy", "Energy", checkins.map(dayEnergy)],
    ["foodNoise", "Food noise", checkins.map(dayFoodNoise)],
    ["sleep", "Sleep", checkins.map((entry) => entry.sleep)],
  ] as const).map(([key, label, readings]) => {
    const values: number[] = readings.flatMap((value) => recorded(value) ? [value] : []);
    return { key, label, average: mean(values), days: values.length };
  });
  const symptomStates = new Map<number, { fine: boolean; symptoms: boolean }>();
  for (const effect of effects) {
    const day = startOfDay(effect.checkinDay ?? effect.ts);
    const state = symptomStates.get(day) ?? { fine: false, symptoms: false };
    const tags = effect.effects.map((tag) => tag.trim()).filter(Boolean);
    state.fine ||= tags.includes(FEELING_FINE);
    state.symptoms ||= tags.some((tag) => tag !== FEELING_FINE);
    symptomStates.set(day, state);
  }
  const feelingFineDays = [...symptomStates.values()].filter((state) => state.fine && !state.symptoms).length;
  const bits = loggingDays ? [`You left a record on ${loggingDays} of 7 days${weightDays ? `, including ${weightDays === 1 ? "a weigh-in on one date" : `weigh-ins on ${weightDays} dates`}` : ""}.`]
    : ["No records are saved for this calendar week yet. Your recap is here whenever you want to look back or add a detail."];
  if (activities.length) bits.push(`You logged ${new Intl.ListFormat("en", { style: "long", type: "conjunction" }).format(activityGroups.map(activityPhrase))}, totaling ${Number(activeMinutes.toFixed(1))} minutes.`);
  if (c25kSessions.length) {
    const sessions = c25kSessions.length === 1 ? "one C25K session" : `${c25kSessions.length} C25K sessions`;
    bits.push(c25kCompleted && c25kAdapted ? `You recorded ${sessions}: ${c25kCompleted} as planned and ${c25kAdapted} adapted.`
      : c25kAdapted ? `You recorded ${sessions}, adapted to your day.` : `You recorded ${sessions} as planned.`);
  }
  if (!activities.length && wins.length) bits.push(`${wins.length === 1 ? "There’s a non-scale win" : `There are ${wins.length} non-scale wins`} here to revisit, too.`);
  const encouragement = c25kAdapted ? "An adapted session belongs in your story, too. There’s room here for the week you actually lived."
    : c25kSessions.some((entry) => entry.c25k!.week === 5) ? "Week 5 can feel daunting. These are the steps you actually recorded this time, and they’re worth noticing."
      : loggingDays ? "A week holds more than a number on the scale. These are the parts you chose to keep."
        : "Missing dates stay unknown. You can add what you remember, whenever that feels useful.";
  return {
    ...bounds, key: `recap:${startDay}`, narrative: bits.join(" "), encouragement,
    loggingDays, weightDays, checkinDays: checkins.length, activeMinutes, activities, activityGroups,
    c25kSessions, c25kCompleted, c25kAdapted, longestRunMinutes: longestIntervals.length ? Math.max(...longestIntervals) : undefined,
    ratings, symptomDays: symptomStates.size, feelingFineDays, dailyDays, win: wins[0], sources,
    stats: [
      { value: `${loggingDays}/7`, label: "days with any log" },
      ...(weightDays ? [{ value: `${weightDays}/7`, label: "weigh-in days" }] : []),
      ...(activities.length ? [{ value: String(Number(activeMinutes.toFixed(1))), label: "active minutes" }] : []),
      ...(c25kSessions.length ? [{ value: String(c25kSessions.length), label: "C25K sessions logged" }] : []),
    ],
  };
}
