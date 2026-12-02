import type { AppData } from "../types";
import { DAY, daysBetween, fmtDay } from "./dates";
import { trendLossLbs } from "./insights/noiseTrend";
import { milestoneStops } from "./milestones";
import { fmtWeight, sortedWeights, startWeightLbs } from "./weight";

/** A sighting is news only while its reading still sits inside the trend's 7-day window. */
const FRESH_DAYS = 7;
/** Slack for float noise in stops derived from percentages. */
const EPS = 1e-9;
/** Smallest gap worth printing — "0 lbs behind" would read as already there. */
const MIN_GAP_LBS = 0.1;

/** The first single reading past a milestone, before the 7-day average makes it official. */
export interface Sighting {
  /** seen-keys for every stop this reading touched — one dismissal settles them all */
  keys: string[];
  /** the weigh-in that first touched the furthest stop */
  entryId: string;
  emoji: string;
  title: string;
  sub: string;
}

const sightKey = (stopKey: string) => `sight:${stopKey}`;

function whenPhrase(ts: number, now: number): string {
  const days = daysBetween(ts, now);
  return days === 0 ? "today" : days === 1 ? "yesterday" : `on ${fmtDay(ts)}`;
}

/**
 * The furthest milestone a recent weigh-in was the first ever to reach while the average
 * still trails it. The trend-crossed celebration stays the official one; this is the
 * same-day reward for seeing the number.
 */
export function scaleSighting(data: AppData, now = Date.now()): Sighting | undefined {
  if (data.sample || !data.onboarded) return undefined;
  const start = startWeightLbs(data);
  const trendLost = trendLossLbs(data, now);
  if (start == null || trendLost == null) return undefined;

  const weights = sortedWeights(data.weights);
  const seen = new Set(data.seenAchievements);
  const fresh = milestoneStops(data).flatMap((stop) => {
    if (trendLost >= stop.atLostLbs || seen.has(stop.key) || seen.has(sightKey(stop.key))) return [];
    const entry = weights.find((w) => start - w.lbs >= stop.atLostLbs - EPS);
    return entry && entry.ts > now - FRESH_DAYS * DAY && entry.ts <= now ? [{ stop, entry }] : [];
  });
  const top = fresh.at(-1);
  if (!top) return undefined;

  const unit = data.settings.unit;
  const gapLbs = Math.max(MIN_GAP_LBS, top.stop.atLostLbs - trendLost);
  return {
    keys: fresh.map(({ stop }) => sightKey(stop.key)),
    entryId: top.entry.id,
    emoji: top.stop.emoji,
    title: top.stop.scaleTitle,
    sub: `${fmtWeight(top.entry.lbs, unit)} ${whenPhrase(top.entry.ts, now)} — the first reading past this mark. Your 7-day average is ${fmtWeight(gapLbs, unit)} behind; the full celebration lands when it catches up.`,
  };
}
