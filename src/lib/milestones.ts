import type { AppData, Unit } from "../types";
import { trendLossLbs } from "./insights/noiseTrend";
import { startWeightLbs, toDisplayWeight } from "./weight";
import { LBS_MARKS, PCT_MARKS } from "./weightMarks";

export interface Milestone {
  key: string;
  emoji: string;
  title: string;
  sub: string;
  winText: string;
}

export const lbsKey = (lbs: number) => `lbs-${lbs}`;
export const pctKey = (pct: number) => `pct-${pct}`;

/** Celebration-owned achievement keys — the unlock-toast hook leaves these alone. */
export const MILESTONE_KEYS = new Set([
  ...LBS_MARKS.map(([lbs]) => lbsKey(lbs)),
  ...PCT_MARKS.map(({ pct }) => pctKey(pct)),
  "goal-half",
  "goal-reached",
]);

const label = (lbs: number, unit: Unit) => `${Math.round(toDisplayWeight(lbs, unit))} ${unit}`;

export type MilestoneStop = Milestone & {
  atLostLbs: number;
  /** headline for the first single reading past the stop, before the average confirms it */
  scaleTitle: string;
};

/** Every weight milestone on the road, smallest first — the ones the user's start and goal define. */
export function milestoneStops(data: AppData): MilestoneStop[] {
  const start = startWeightLbs(data);
  if (start == null) return [];
  const unit = data.settings.unit;

  const stops: MilestoneStop[] = [
    ...LBS_MARKS.map(
      ([lbs, emoji]): MilestoneStop => ({
        key: lbsKey(lbs),
        emoji,
        atLostLbs: lbs,
        title: `${label(lbs, unit)} down!`,
        scaleTitle: `${label(lbs, unit)} down on the scale!`,
        sub: "Your 7-day average just crossed it — that's real change, not a water blip. You did that.",
        winText: `${label(lbs, unit)} down (7-day average) 🎉`,
      })
    ),
    ...PCT_MARKS.map(
      ({ pct, emoji, note }): MilestoneStop => ({
        key: pctKey(pct),
        emoji,
        atLostLbs: (start * pct) / 100,
        title: `${pct}% of your starting weight!`,
        scaleTitle: `${pct}% down on the scale!`,
        sub: note,
        winText: `Lost ${pct}% of my starting weight ${emoji}`,
      })
    ),
  ];

  const goal = data.settings.goalLbs;
  if (goal != null && goal < start) {
    const totalLbs = start - goal;
    stops.push(
      {
        key: "goal-half",
        emoji: "🧗",
        atLostLbs: totalLbs / 2,
        title: "Halfway to your goal!",
        scaleTitle: "Halfway there on the scale!",
        sub: `From ${label(start, unit)} toward ${label(goal, unit)} — the 7-day average says you're past the midpoint. The view's better from here.`,
        winText: "Halfway to my goal weight 🧗",
      },
      {
        key: "goal-reached",
        emoji: "🏁",
        atLostLbs: totalLbs,
        title: "You reached your goal!",
        scaleTitle: "Goal weight on the scale!",
        sub: `The 7-day average is at ${label(goal, unit)} — the number you picked when this whole thing started. Extraordinary work.`,
        winText: `Reached my goal weight — ${label(goal, unit)} 🏁`,
      }
    );
  }

  return stops.sort((a, b) => a.atLostLbs - b.atLostLbs);
}

/** The next uncelebrated weight milestone the 7-day trend has crossed — smallest first, so parties arrive in order. */
export function crossedMilestone(data: AppData, now = Date.now()): Milestone | undefined {
  if (data.sample || !data.onboarded) return undefined;
  const lost = trendLossLbs(data, now);
  if (lost == null) return undefined;
  const seen = new Set(data.seenAchievements);
  return milestoneStops(data).find((s) => lost >= s.atLostLbs && !seen.has(s.key));
}
