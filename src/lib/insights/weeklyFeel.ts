import type { AppData } from "../../types";
import { dayEnergy, dayHunger } from "../checkin";
import { shotCycles, type ShotCycle } from "../cycleComparison";
import { HOUR, startOfDay } from "../dates";
import { mean, symptomDays } from "./shared";

export interface FeelWeek {
  cycle: ShotCycle;
  index: number;
  hunger?: number;
  energy?: number;
  checkinDays: number;
  symptomEntries: number;
}

export interface WeeklyFeel {
  weeks: FeelWeek[];
  /** energy fell by at least ENERGY_DRIFT from the first shown week to the latest rated one */
  energyDrift?: { from: number; to: number };
  /** the latest week's symptom count against the average of the weeks before it */
  symptomsUp?: { latest: number; priorAvg: number };
}

const MAX_WEEKS = 6;
const MIN_CHECKIN_DAYS = 3;
const MIN_WEEKS = 2;
const ENERGY_DRIFT = 0.5;
const SYMPTOM_MIN = 3;
const SYMPTOM_RATIO = 1.8;

/** Hunger, energy, and symptom counts for each shot cycle side by side. */
export function weeklyFeel(data: AppData, now = Date.now()): WeeklyFeel | undefined {
  const cycles = shotCycles(data.shots, now).filter((c) => c.dayCount > 0);
  if (cycles.length < MIN_WEEKS) return undefined;
  const symptoms = symptomDays(data.effects.filter((e) => (e.checkinDay ?? e.ts) <= now));

  const all: FeelWeek[] = cycles.map((cycle, i) => {
    const inWeek = (ts: number) => ts >= cycle.startDay && ts < cycle.endDay;
    const checkins = data.checkins.filter((c) => inWeek(startOfDay(c.day) + 12 * HOUR));
    const hunger = checkins.map(dayHunger).filter((v): v is number => v != null);
    const energy = checkins.map(dayEnergy).filter((v): v is number => v != null);
    const rated = Math.max(hunger.length, energy.length);
    return {
      cycle,
      index: i + 1,
      hunger: rated >= MIN_CHECKIN_DAYS ? mean(hunger) : undefined,
      energy: rated >= MIN_CHECKIN_DAYS ? mean(energy) : undefined,
      checkinDays: rated,
      symptomEntries: symptoms.filter(inWeek).length,
    };
  });
  const weeks = all.slice(-MAX_WEEKS);
  const rated = weeks.filter((w) => w.energy != null || w.hunger != null);
  if (rated.length < MIN_WEEKS) return undefined;

  const energies = rated.flatMap((w) => (w.energy != null ? [w.energy] : []));
  const energyDrift = energies.length >= MIN_WEEKS && energies[0] - energies.at(-1)! >= ENERGY_DRIFT
    ? { from: energies[0], to: energies.at(-1)! } : undefined;

  const latest = weeks.at(-1)!;
  const priorAvg = mean(weeks.slice(0, -1).map((w) => w.symptomEntries));
  const symptomsUp = priorAvg != null && latest.symptomEntries >= SYMPTOM_MIN && latest.symptomEntries >= priorAvg * SYMPTOM_RATIO
    ? { latest: latest.symptomEntries, priorAvg } : undefined;

  return { weeks, energyDrift, symptomsUp };
}
