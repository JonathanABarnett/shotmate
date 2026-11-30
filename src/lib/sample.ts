import type {
  AppData,
  CheckinEntry,
  CheckinSlot,
  DailyIntake,
  EffectEntry,
  MeasurementEntry,
  PastFullEntry,
  Scale5,
  Settings,
  Shot,
  SiteId,
  VitalsEntry,
  WeightEntry,
  WinEntry,
} from "../types";
import { DAY, HOUR, startOfDay } from "./dates";
import { uid } from "./ids";
import { SLOTS } from "./checkin";
import { FEELING_FINE, STILL_HUNGRY } from "./effects";

/** Deterministic pseudo-random so the demo always looks good. */
function mulberry(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ROTATION: SiteId[] = ["ab-l", "ab-r", "th-l", "th-r", "arm-l", "arm-r"];
const WEEKS = 12;

function sampleSettings(base: Settings, now: number): Settings {
  return {
    ...base,
    name: base.name || "Sam",
    medKey: "zepbound",
    scheduleDays: 7,
    plannedDoseMg: 7.5,
    unit: base.unit || "lbs",
    startLbs: 231.8,
    goalLbs: 185,
    heightIn: base.heightIn ?? 69,
    vialMgPerMl: 10,
    supplyMg: 40,
    supplySetTs: now - 3 * DAY,
  };
}

function sampleShots(firstShot: number, rnd: () => number): Shot[] {
  return Array.from({ length: WEEKS }, (_, w) => ({
    id: uid(),
    ts: firstShot + w * 7 * DAY + (rnd() - 0.5) * 6 * HOUR,
    doseMg: w < 4 ? 2.5 : w < 8 ? 5 : 7.5,
    site: ROTATION[w % ROTATION.length],
    note: w === 0 ? "First shot — a little nervous, went fine!" : undefined,
  }));
}

function sampleWeights(firstShot: number, startLbs: number, now: number, rnd: () => number): WeightEntry[] {
  const weights: WeightEntry[] = [];
  const start = firstShot - 2 * DAY;
  let lbs = startLbs;
  for (let d = 0; d <= (now - start) / DAY; d++) {
    const ts = start + d * DAY + 8 * HOUR + rnd() * 2 * HOUR;
    if (ts > now) break;
    // Slow start, then steady loss that gently eases; daily noise on top.
    const week = d / 7;
    const weeklyLoss = week < 1.5 ? 0.9 : week < 8 ? 2.3 : 1.7;
    lbs -= (weeklyLoss / 7) * (0.7 + rnd() * 0.6);
    if (rnd() < 0.55) {
      weights.push({ id: uid(), ts, lbs: Math.round((lbs + (rnd() - 0.5) * 1.6) * 10) / 10 });
    }
  }
  return weights;
}

function sampleEffects(firstShot: number): EffectEntry[] {
  const entry = (day: number, effects: string[], severity: 1 | 2 | 3, note?: string): EffectEntry => ({
    id: uid(),
    ts: firstShot + day * DAY,
    effects,
    severity,
    note,
  });
  return [
    entry(1.2, ["Nausea", "Fatigue"], 2, "Worst the day after the shot."),
    entry(8.4, ["Nausea"], 1),
    entry(12.5, [FEELING_FINE], 1),
    entry(22, ["Constipation"], 2, "More water + fiber helped."),
    entry(26.6, [STILL_HUNGRY], 2, "Appetite creeping back by day 6."),
    entry(29.3, ["Nausea", "Sulfur burps"], 2, "Started 5 mg this week."),
    entry(36, ["Fatigue"], 1),
    entry(44, [FEELING_FINE], 1, "Best week so far."),
    entry(57.5, ["Nausea"], 1, "Mild, passed by evening."),
    entry(64.2, ["Low appetite"], 1),
    entry(71, [FEELING_FINE], 1),
  ];
}

function sampleMeasures(firstShot: number): MeasurementEntry[] {
  // Fortnightly tape check-ins, easing down alongside the weight trend.
  const chest = [46.0, 45.4, 44.9, 44.5, 44.1, 43.8];
  const waist = [44.0, 43.2, 42.4, 41.8, 41.2, 40.6];
  const stomach = [46.5, 45.6, 44.7, 44.0, 43.4, 42.8];
  const hips = [47.0, 46.5, 46.1, 45.8, 45.5, 45.2];
  return chest.map((c, i) => ({
    id: uid(),
    ts: firstShot + i * 14 * DAY + 9 * HOUR,
    valuesIn: { chest: c, waist: waist[i], stomach: stomach[i], hips: hips[i] },
    note: i === 0 ? "Starting numbers — deep breath!" : undefined,
  }));
}

function sampleWins(firstShot: number): WinEntry[] {
  return [
    { id: uid(), ts: firstShot + 26 * DAY, text: "Belt moved in a notch!" },
    { id: uid(), ts: firstShot + 52 * DAY, text: "Hiked the long loop without stopping — first time in years." },
    { id: uid(), ts: firstShot + 74 * DAY, text: "Wore the shirt from the back of the closet 🎉" },
  ];
}

/** A handful of long meals, mostly late in the shot week — enough for the pattern card to speak. */
function samplePastFull(shots: Shot[]): PastFullEntry[] {
  const finished = shots.slice(-7, -1);
  const meal = (cycle: number, daysAfter: number, hour: number, entry: Pick<PastFullEntry, "signal" | "reasons">): PastFullEntry[] =>
    finished[cycle] ? [{ id: uid(), ts: startOfDay(finished[cycle].ts) + daysAfter * DAY + hour * HOUR, ...entry }] : [];
  return [
    ...meal(0, 6, 19, { signal: "missed", reasons: ["Too hungry going in"] }),
    ...meal(1, 2, 13, { signal: "ignored", reasons: ["Eating out", "Social"] }),
    ...meal(2, 5, 20, { signal: "missed", reasons: ["Tired"] }),
    ...meal(3, 6, 19, { signal: "missed", reasons: ["Stress"] }),
    ...meal(4, 6, 21, { signal: "ignored", reasons: ["Just tasted good"] }),
    ...meal(5, 5, 20, { signal: "missed", reasons: ["Too hungry going in", "Tired"] }),
  ];
}

function sampleActivities(firstShot: number): AppData["activities"] {
  const walk = (day: number, minutes: number, mi: number) => ({
    id: uid(),
    ts: firstShot + day * DAY + 17 * HOUR,
    type: "walk" as const,
    minutes,
    distanceMi: mi,
  });
  const run = (day: number, minutes: number, mi: number) => ({
    id: uid(),
    ts: firstShot + day * DAY + 7 * HOUR,
    type: "run" as const,
    minutes,
    distanceMi: mi,
    imported: true,
  });
  return [
    walk(35, 25, 1.1),
    walk(42, 30, 1.4),
    walk(46, 35, 1.6),
    run(52, 22, 1.8),
    walk(56, 40, 2.0),
    run(60, 25, 2.1),
    walk(63, 45, 2.2),
    { ...run(67, 28, 2.4), c25k: { week: 4, session: 3, outcome: "completed", longestRunMinutes: 5, felt: 3 } },
    walk(70, 40, 2.1),
    { ...run(74, 30, 2.7), c25k: { week: 5, session: 1, outcome: "completed", longestRunMinutes: 5, felt: 4 } },
    { ...run(77, 31, 2.5), note: "Sample C25K log: repeated a session and kept the notes.", c25k: { week: 5, session: 2, outcome: "adapted", longestRunMinutes: 8, felt: 2, intervals: "8 min running, walking, then a shorter running interval" } },
  ];
}

const SLOT_HUNGER: Record<CheckinSlot, number> = { morning: -0.7, afternoon: 0, evening: 0.8 };
const SLOT_ENERGY: Record<CheckinSlot, number> = { morning: 0.3, afternoon: -0.6, evening: 0 };

/** Five weeks of check-ins, up to three a day: hunger creeps up late in each cycle and builds toward evening, energy dips after shots and mid-afternoon, rough nights mean hungrier days. */
function sampleCheckins(shots: Shot[], now: number, rnd: () => number): CheckinEntry[] {
  const clamp = (n: number): Scale5 => Math.max(1, Math.min(5, Math.round(n))) as Scale5;
  const hourNow = new Date(now).getHours();
  const entries: CheckinEntry[] = [];
  for (let d = 34; d >= 0; d--) {
    const day = startOfDay(now - d * DAY);
    const lastShot = [...shots].reverse().find((s) => s.ts <= day + 12 * HOUR);
    if (!lastShot) continue;
    const offset = Math.floor((day + 12 * HOUR - lastShot.ts) / DAY);
    const sleep = clamp(3.3 + (rnd() - 0.5) * 3.2);
    const hungerBase = 1.5 + offset * 0.4 + (sleep <= 2 ? 1.1 : 0);
    const energyBase = (offset <= 1 ? 2.6 : 3.7) + (sleep >= 4 ? 0.5 : sleep <= 2 ? -0.7 : 0);
    const slots: CheckinEntry["slots"] = {};
    for (const slot of SLOTS) {
      if (rnd() < 0.2) continue; // the odd missed check-in
      if (d === 0 && slot.fromHour > hourNow) continue; // today's later slots haven't happened yet
      slots[slot.key] = {
        hunger: clamp(hungerBase + SLOT_HUNGER[slot.key] + (rnd() - 0.5) * 1.2),
        energy: clamp(energyBase + SLOT_ENERGY[slot.key] + (rnd() - 0.5) * 1.2),
        foodNoise: clamp(1.6 + offset * 0.25 + (rnd() - 0.5) * 2),
      };
    }
    entries.push({ id: uid(), day, sleep, slots });
  }
  return entries;
}

function sampleVitals(firstShot: number): VitalsEntry[] {
  const at = (day: number, values: VitalsEntry["values"], note?: string): VitalsEntry => ({
    id: uid(),
    ts: firstShot + day * DAY + 8 * HOUR,
    values,
    note,
  });
  return [
    at(0, { systolic: 138, diastolic: 88, restingHr: 78, a1c: 6.1, fastingGlucose: 108, ldl: 142, hdl: 41, triglycerides: 190 }, "Baseline labs from the intake visit."),
    at(42, { systolic: 131, diastolic: 84, restingHr: 72 }),
    at(77, { systolic: 126, diastolic: 81, restingHr: 68, a1c: 5.7, fastingGlucose: 98, ldl: 128, hdl: 44, triglycerides: 150 }, "3-month follow-up panel."),
  ];
}

function sampleIntake(now: number, rnd: () => number): DailyIntake[] {
  const today = startOfDay(now);
  return Array.from({ length: 14 }, (_, i) => {
    const day = today - (13 - i) * DAY;
    if (i === 13) return { id: uid(), day, proteinG: 45, waterFlOz: 24 };
    return {
      id: uid(),
      day,
      proteinG: Math.round(70 + rnd() * 45),
      waterFlOz: Math.round(48 + rnd() * 48),
      kcal: Math.round(1500 + rnd() * 400),
    };
  });
}

export function sampleData(base: Settings): AppData {
  const rnd = mulberry(20260821);
  const now = Date.now();
  const firstShot = now - (WEEKS - 1) * 7 * DAY - 2 * DAY;
  const settings = sampleSettings(base, now);
  const shots = sampleShots(firstShot, rnd);
  return {
    v: 1,
    onboarded: true,
    sample: true,
    settings,
    shots,
    weights: sampleWeights(firstShot, settings.startLbs!, now, rnd),
    effects: sampleEffects(firstShot),
    measures: sampleMeasures(firstShot),
    photos: [],
    wins: sampleWins(firstShot),
    pastFull: samplePastFull(shots),
    intake: sampleIntake(now, rnd),
    activities: sampleActivities(firstShot),
    checkins: sampleCheckins(shots, now, rnd),
    vitals: sampleVitals(firstShot),
    seenAchievements: [],
  };
}
