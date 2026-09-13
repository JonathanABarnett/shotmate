import type { AppData } from "../types";
import { achievements } from "./achievements";
import { activityTypeInfo } from "./activity";
import { DAY, startOfDay } from "./dates";
import { trendLossLbs } from "./insights/noiseTrend";
import { MILESTONE_KEYS, milestoneStops } from "./milestones";
import { isLongestYet } from "./records";
import { reachedTapeStops } from "./tapeMilestones";

export type MomentKind = "badge" | "milestone" | "tape" | "record" | "win";

/** One entry in the trophy room — derived from the data, never stored, so dates are always right. */
export interface Moment {
  key: string;
  ts: number;
  kind: MomentKind;
  emoji: string;
  title: string;
  detail?: string;
}

/** Date-only records have no creation time: use one explicit, stable local checkpoint. */
function dailyCheckpoint(day: number): number {
  const date = new Date(day);
  date.setHours(18, 0, 0, 0);
  return date.getTime();
}

/** The recorded evidence available at `ts`, including the selected dates of backfills. */
function dataUpTo(data: AppData, ts: number): AppData {
  const upTo = <T extends { ts: number }>(items: T[]) => items.filter((i) => Number.isFinite(i.ts) && i.ts <= ts);
  return {
    ...data,
    shots: upTo(data.shots),
    weights: upTo(data.weights),
    effects: upTo(data.effects.map((effect) => effect.checkinDay != null
      ? { ...effect, ts: dailyCheckpoint(effect.checkinDay) } : effect)),
    measures: upTo(data.measures),
    photos: upTo(data.photos),
    wins: upTo(data.wins),
    activities: upTo(data.activities),
    vitals: upTo(data.vitals),
    intake: data.intake.filter((i) => dailyCheckpoint(i.day) <= ts),
    checkins: data.checkins.filter((c) => dailyCheckpoint(c.day) <= ts),
  };
}

/**
 * Evaluate only instants at which evidence or time-based eligibility can change.
 * Crucially, `now` itself is not a checkpoint: a refresh must not postpone an
 * already earned moment (and its delayed crew reply).
 */
function replayCheckpoints(data: AppData, now: number): number[] {
  const stamped = [...data.shots, ...data.weights, ...data.effects, ...data.measures, ...data.photos, ...data.wins, ...data.activities, ...data.vitals];
  const times = new Set([
    ...stamped.map((entry) => entry.ts),
    ...[...data.intake, ...data.checkins].map((entry) => dailyCheckpoint(entry.day)),
    // A reading exits the inclusive 7-day window one millisecond after this
    // boundary; an average can cross a milestone even without a new weigh-in.
    ...data.weights.map((entry) => entry.ts + 7 * DAY + 1),
  ].filter((ts) => Number.isFinite(ts) && ts <= now));
  const first = Math.min(...times);
  if (!Number.isFinite(first)) return [];
  const firstTenureLog = Math.min(...data.shots.map((entry) => entry.ts), ...data.weights.map((entry) => entry.ts));
  for (const days of [90, 365]) {
    const threshold = firstTenureLog + days * DAY;
    if (Number.isFinite(threshold) && threshold <= now) times.add(threshold);
  }
  // Calendar-dependent badge visibility (for example the recent fuel mode)
  // changes at local midnight. Step with setDate so DST cannot repeat a date.
  for (const date = new Date(startOfDay(first)); date.getTime() <= now; date.setDate(date.getDate() + 1)) {
    times.add(date.getTime());
  }
  return [...times].sort((a, b) => a - b);
}

/** Badges and milestones stamped at the first stable qualifying checkpoint. */
function replayedMoments(data: AppData, now: number): Moment[] {
  const out: Moment[] = [];
  const seen = new Set<string>();
  const stops = milestoneStops(data);
  for (const ts of replayCheckpoints(data, now)) {
    const snapshot = dataUpTo(data, ts);
    for (const a of achievements(snapshot, ts)) {
      if (!a.earned || MILESTONE_KEYS.has(a.key) || seen.has(a.key)) continue;
      seen.add(a.key);
      out.push({ key: `badge:${a.key}`, ts, kind: "badge", emoji: a.emoji, title: a.title, detail: a.desc });
    }
    for (const s of reachedTapeStops(snapshot)) {
      if (seen.has(s.key)) continue;
      seen.add(s.key);
      out.push({ key: `tape:${s.key}`, ts, kind: "tape", emoji: s.emoji, title: s.title, detail: "Held across two tape check-ins" });
    }
    const lost = trendLossLbs(snapshot, ts);
    if (lost == null) continue;
    for (const s of stops) {
      if (lost < s.atLostLbs || seen.has(s.key)) continue;
      seen.add(s.key);
      out.push({ key: `milestone:${s.key}`, ts, kind: "milestone", emoji: s.emoji, title: s.title, detail: "On the 7-day average" });
    }
  }
  return out;
}

/** Every activity that was the longest yet when it happened — the same rule the toast uses. */
function recordMoments(data: AppData): Moment[] {
  const sorted = [...data.activities].sort((a, b) => a.ts - b.ts);
  return sorted.flatMap((a, i) => {
    if (!isLongestYet(sorted.slice(0, i), a)) return [];
    const info = activityTypeInfo(a.type);
    return [{ key: `record:${a.id}`, ts: a.ts, kind: "record" as const, emoji: info.emoji, title: `Longest one yet — ${a.minutes} minutes`, detail: info.label }];
  });
}

function winMoments(data: AppData): Moment[] {
  return data.wins.map((w) => ({ key: `win:${w.id}`, ts: w.ts, kind: "win" as const, emoji: "🎉", title: w.text, detail: "Non-scale victory" }));
}

/** The whole trophy room, newest first. */
export function moments(data: AppData, now = Date.now()): Moment[] {
  if (!Number.isFinite(now)) return [];
  const recorded = dataUpTo(data, now);
  return [...replayedMoments(recorded, now), ...recordMoments(recorded), ...winMoments(recorded)]
    .sort((a, b) => b.ts - a.ts || a.key.localeCompare(b.key));
}

/** When each badge or milestone key was first earned. */
export function earnedDates(feed: Moment[]): Map<string, number> {
  const dates = new Map<string, number>();
  for (const m of feed) {
    if (m.kind === "badge" || m.kind === "milestone") dates.set(m.key.slice(m.key.indexOf(":") + 1), m.ts);
  }
  return dates;
}
