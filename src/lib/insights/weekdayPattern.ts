import type { AppData } from "../../types";
import { DAY } from "../dates";
import { latestWeightPerDay, mean } from "./shared";

export interface WeekdayBucket {
  /** 0 = Sunday, as Date#getDay */
  weekday: number;
  label: string;
  /** mean of (weigh-in − average of the previous seven days), centred so a steady loss reads as zero */
  avgResidual: number;
  /** share of this weekday's weigh-ins that landed above the trailing average */
  aboveShare: number;
  n: number;
}

export interface WeekdayPattern {
  buckets: WeekdayBucket[];
  /** a weekday that reliably reads heavy — water, not fat */
  high?: WeekdayBucket;
  /** a weekday that reliably reads light */
  low?: WeekdayBucket;
}

const MIN_PER_DAY = 3;
const MIN_DAYS_COVERED = 5;
const MIN_PRIOR_READINGS = 3;
const NOTABLE_LBS = 0.5;
const CONSISTENT_SHARE = 0.75;

/** Sunday-first weekday names in the user's locale. */
export const weekdayLabel = (weekday: number) => new Date(2024, 0, 7 + weekday).toLocaleDateString(undefined, { weekday: "long" });

/** Does one day of the week always weigh in heavy or light against the week before it? */
export function weekdayPattern(data: AppData, now = Date.now()): WeekdayPattern | undefined {
  const weights = latestWeightPerDay(data.weights.filter((w) => w.ts <= now));
  const raw: { weekday: number; residual: number }[] = [];
  weights.forEach((w, i) => {
    const prior: number[] = [];
    for (let j = i - 1; j >= 0 && w.ts - weights[j].ts <= 7 * DAY; j--) prior.push(weights[j].lbs);
    if (prior.length >= MIN_PRIOR_READINGS) raw.push({ weekday: new Date(w.ts).getDay(), residual: w.lbs - mean(prior)! });
  });
  // while losing, every reading sits under its trailing week — remove that shared drift so only the weekday effect remains
  const drift = mean(raw.map((r) => r.residual)) ?? 0;
  const residuals: number[][] = Array.from({ length: 7 }, () => []);
  for (const r of raw) residuals[r.weekday].push(r.residual - drift);

  const buckets = residuals.flatMap((rs, weekday) => rs.length >= MIN_PER_DAY ? [{
    weekday,
    label: weekdayLabel(weekday),
    avgResidual: mean(rs)!,
    aboveShare: rs.filter((r) => r > 0).length / rs.length,
    n: rs.length,
  }] : []);
  if (buckets.length < MIN_DAYS_COVERED) return undefined;

  const top = buckets.reduce((a, b) => (b.avgResidual > a.avgResidual ? b : a));
  const bottom = buckets.reduce((a, b) => (b.avgResidual < a.avgResidual ? b : a));
  return {
    buckets,
    high: top.avgResidual >= NOTABLE_LBS && top.aboveShare >= CONSISTENT_SHARE ? top : undefined,
    low: bottom.avgResidual <= -NOTABLE_LBS && 1 - bottom.aboveShare >= CONSISTENT_SHARE ? bottom : undefined,
  };
}
