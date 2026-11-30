import type { AppData, FullSignal, PastFullEntry } from "../../types";
import { DAY, startOfDay } from "../dates";
import { cycleOffsetDays, latestWeightPerDay, mean, offsetLabel } from "./shared";

export interface CycleDayCount {
  offsetDays: number;
  label: string;
  count: number;
}

export interface ReasonCount {
  reason: string;
  count: number;
}

export interface NextMorning {
  /** average morning-to-morning change across a long meal */
  afterLbs: number;
  /** the same change on every other day */
  usualLbs: number;
  mornings: number;
}

export interface PastFullPattern {
  total: number;
  /** entries in the last four weeks */
  recent: number;
  /** enough entries for the breakdowns to mean something */
  ready: boolean;
  /** how many more entries until the breakdowns unlock */
  needed: number;
  /** every day of the shot week, entries or not */
  byCycleDay: CycleDayCount[];
  /** the one shot-week day holding a clear share of the entries */
  peak?: CycleDayCount;
  /** the peak sits in the last two days before the next shot */
  peakIsLate: boolean;
  evenings: number;
  signals: Record<FullSignal, number>;
  topReasons: ReasonCount[];
  nextMorning?: NextMorning;
}

const RECENT_DAYS = 28;
const MIN_FOR_PATTERN = 4;
const PEAK_SHARE = 0.4;
const MIN_PEAK = 2;
const EVENING_HOUR = 17;
const MAX_REASONS = 3;
const MIN_MORNINGS = 3;
const BASELINE_DAYS = 90;
const MAX_CYCLE_SPAN = 14;

/** Entries bucketed by days since the shot; a cycle that ran long counts in its last day. */
function cycleDayCounts(entries: PastFullEntry[], data: AppData): CycleDayCount[] {
  const span = Math.max(1, Math.min(data.settings.scheduleDays, MAX_CYCLE_SPAN));
  const buckets = Array.from({ length: span }, (_, offsetDays): CycleDayCount => ({ offsetDays, label: offsetLabel(offsetDays), count: 0 }));
  for (const entry of entries) {
    const offset = cycleOffsetDays(entry.ts, data.shots);
    if (offset != null) buckets[Math.min(offset, span - 1)].count++;
  }
  return buckets;
}

function peakDay(buckets: CycleDayCount[]): CycleDayCount | undefined {
  const placed = buckets.reduce((sum, b) => sum + b.count, 0);
  const top = buckets.reduce((best, b) => (b.count > best.count ? b : best));
  const tied = buckets.filter((b) => b.count === top.count).length > 1;
  return !tied && top.count >= MIN_PEAK && top.count / placed >= PEAK_SHARE ? top : undefined;
}

function reasonCounts(entries: PastFullEntry[]): ReasonCount[] {
  const counts = new Map<string, number>();
  for (const reason of entries.flatMap((e) => e.reasons)) counts.set(reason, (counts.get(reason) ?? 0) + 1);
  return [...counts.entries()]
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, MAX_REASONS);
}

/** What the scale did the morning after a long meal, next to what it does on any other morning. */
function nextMorning(entries: PastFullEntry[], data: AppData, now: number): NextMorning | undefined {
  const lbsByDay = new Map(latestWeightPerDay(data.weights).map((w) => [startOfDay(w.ts), w.lbs]));
  const change = (day: number) => {
    const before = lbsByDay.get(day);
    const after = lbsByDay.get(startOfDay(day + 1.5 * DAY));
    return before != null && after != null ? after - before : undefined;
  };
  const defined = (values: (number | undefined)[]) => values.filter((v): v is number => v != null);

  const fullDays = new Set(entries.map((e) => startOfDay(e.ts)));
  const after = defined([...fullDays].map(change));
  const otherDays = [...lbsByDay.keys()].filter((day) => !fullDays.has(day) && day >= now - BASELINE_DAYS * DAY);
  const usual = defined(otherDays.map(change));
  if (after.length < MIN_MORNINGS || usual.length < MIN_MORNINGS) return undefined;
  return { afterLbs: mean(after)!, usualLbs: mean(usual)!, mornings: after.length };
}

/** Where the meals that ran long cluster — in the shot week, on the clock, and in what was going on. */
export function pastFullPattern(data: AppData, now = Date.now()): PastFullPattern | undefined {
  const entries = data.pastFull.filter((e) => Number.isFinite(e.ts) && e.ts <= now);
  if (entries.length === 0) return undefined;

  const ready = entries.length >= MIN_FOR_PATTERN;
  const byCycleDay = cycleDayCounts(entries, data);
  const peak = ready ? peakDay(byCycleDay) : undefined;
  const count = (signal: FullSignal) => entries.filter((e) => e.signal === signal).length;
  return {
    total: entries.length,
    recent: entries.filter((e) => e.ts >= now - RECENT_DAYS * DAY).length,
    ready,
    needed: Math.max(0, MIN_FOR_PATTERN - entries.length),
    byCycleDay,
    peak,
    peakIsLate: peak != null && peak.offsetDays >= byCycleDay.length - 2,
    evenings: entries.filter((e) => new Date(e.ts).getHours() >= EVENING_HOUR).length,
    signals: { missed: count("missed"), ignored: count("ignored") },
    topReasons: reasonCounts(entries),
    nextMorning: ready ? nextMorning(entries, data, now) : undefined,
  };
}
