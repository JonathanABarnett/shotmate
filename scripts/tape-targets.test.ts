import test from "node:test";
import assert from "node:assert/strict";
import type { AppData, MeasureKey } from "../src/types";
import { emptyData } from "../src/lib/defaults";
import { etaForWeight } from "../src/lib/forecast";
import { crossingLbs, markerOutlooks, previewStops, projectTape, tapeFits, tapeOutlook, tapeTarget, waistMarker } from "../src/lib/tapeTargets";

const DAY = 86_400_000;
const START = new Date("2026-08-21T07:00:00").getTime();
const START_LBS = 222;
const LBS_PER_DAY = 0.25;

type PerLb = Partial<Record<MeasureKey, { startIn: number; perLb: number }>>;

/** His shape: a belly that shrinks fast, a chest that follows, a waist that barely moves. */
const TORSO: PerLb = {
  chest: { startIn: 47, perLb: 0.16 },
  waist: { startIn: 39, perLb: 0.07 },
  stomach: { startIn: 46, perLb: 0.25 },
};

/** Daily weigh-ins on a steady loss, with a tape check-in every 7 days sitting exactly on each measure's line. */
function steadyLoss(days: number, measures: PerLb = TORSO, tapeEvery = 7): AppData {
  const data = emptyData();
  data.settings.goalLbs = 165;
  data.settings.heightIn = 68;
  for (let d = 0; d < days; d++) {
    const lost = LBS_PER_DAY * d;
    data.weights.push({ id: `w${d}`, ts: START + d * DAY, lbs: START_LBS - lost });
    if (d % tapeEvery !== 0) continue;
    const valuesIn: Partial<Record<MeasureKey, number>> = {};
    for (const [key, m] of Object.entries(measures)) valuesIn[key as MeasureKey] = m.startIn - m.perLb * lost;
    data.measures.push({ id: `m${d}`, ts: START + d * DAY, valuesIn });
  }
  return data;
}

const nowAfter = (days: number) => START + (days - 1) * DAY + 3_600_000;
const near = (actual: number, expected: number, tolerance: number) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual.toFixed(2)} should be within ${tolerance} of ${expected}`);

test("the target is the goal weight, or the top of the healthy BMI range without one", () => {
  const data = emptyData();
  assert.equal(tapeTarget(data.settings), undefined);
  data.settings.heightIn = 68;
  const fallback = tapeTarget(data.settings)!;
  assert.equal(fallback.source, "healthyBmi");
  near(fallback.lbs, 163.8, 0.1);
  data.settings.goalLbs = 165;
  assert.deepEqual(tapeTarget(data.settings), { lbs: 165, source: "goal" });
});

test("a measure's own tape-per-pound carries it to the goal weight", () => {
  const fits = tapeFits(steadyLoss(98));
  const chest = fits.find((f) => f.key === "chest")!;
  assert.equal(chest.startIn, 47);
  near(chest.line!.slope, 0.16, 0.01);
  near(projectTape(fits, 165).chest!.inches, 47 - 0.16 * (START_LBS - 165), 0.3);
});

test("the likely range widens the further the projection reaches past the data", () => {
  const fits = tapeFits(steadyLoss(98));
  const width = (lbs: number) => {
    const chest = projectTape(fits, lbs).chest!;
    return chest.highIn - chest.lowIn;
  };
  assert.ok(width(165) > width(185));
  assert.ok(width(185) > width(205));
});

test("stomach and waist carry on as one line once the belly catches the waist", () => {
  const fits = tapeFits(steadyLoss(98));
  const today = projectTape(fits, 198);
  assert.ok(today.stomach!.inches > today.waist!.inches);
  assert.equal(today.stomach!.pooled, undefined);

  const atGoal = projectTape(fits, 165);
  assert.equal(atGoal.stomach!.inches, atGoal.waist!.inches);
  assert.equal(atGoal.stomach!.pooled, true);
  const rawStomach = 46 - 0.25 * (START_LBS - 165);
  const rawWaist = 39 - 0.07 * (START_LBS - 165);
  assert.ok(atGoal.stomach!.inches > rawStomach && atGoal.stomach!.inches < rawWaist);
});

test("no pooling when the user's own tape already reads stomach under waist", () => {
  const fits = tapeFits(steadyLoss(98, { waist: { startIn: 44, perLb: 0.05 }, stomach: { startIn: 43, perLb: 0.2 } }));
  const atGoal = projectTape(fits, 165);
  assert.ok(atGoal.stomach!.inches < atGoal.waist!.inches);
  assert.equal(atGoal.stomach!.pooled, undefined);
});

test("too few check-ins, too little scale movement, or a tape that isn't shrinking draws no line", () => {
  const line = (data: AppData) => tapeFits(data).find((f) => f.key === "chest")!.line;
  assert.equal(line(steadyLoss(20)), undefined, "three check-ins");
  assert.equal(line(steadyLoss(30, TORSO, 3)), undefined, "ten check-ins across only 7 lbs");
  assert.equal(line(steadyLoss(98, { chest: { startIn: 44, perLb: -0.05 } })), undefined, "tape growing as the scale falls");
  assert.ok(line(steadyLoss(98)));
});

test("a measure without a line is still on record, just not projected", () => {
  const data = steadyLoss(98);
  data.measures.at(-1)!.valuesIn.arm = 14;
  const fits = tapeFits(data);
  const arm = fits.find((f) => f.key === "arm")!;
  assert.equal(arm.currentIn, 14);
  assert.equal(arm.line, undefined);
  assert.equal(projectTape(fits, 165).arm, undefined);
});

test("the outlook needs a target, a weight, and a tape reading", () => {
  const data = steadyLoss(98);
  const outlook = tapeOutlook(data, nowAfter(98))!;
  assert.equal(outlook.target.lbs, 165);
  near(outlook.currentLbs, START_LBS - LBS_PER_DAY * 94, 0.5);
  assert.equal(tapeOutlook({ ...data, measures: [] }, nowAfter(98)), undefined);
  assert.equal(tapeOutlook({ ...data, weights: [] }, nowAfter(98)), undefined);
  assert.equal(tapeOutlook({ ...data, settings: { ...data.settings, goalLbs: undefined, heightIn: undefined } }, nowAfter(98)), undefined);
});

test("preview stops step down in whole units and land exactly on the target", () => {
  const lbs = previewStops(198.6, 165, "lbs");
  assert.equal(lbs[0], 199);
  assert.equal(lbs.at(-1), 165);
  assert.equal(lbs.length, 35);

  const kg = previewStops(198.6, 163.78, "kg");
  assert.equal(kg.at(-1), 163.78);
  near(kg[0] / 2.2046226218, 90, 1e-6);
  assert.ok(kg.every((stop, i) => i === 0 || stop < kg[i - 1]));

  assert.deepEqual(previewStops(164, 165, "lbs"), [165], "already at the target");
});

test("the waist marker is half your height, read at the navel, with the weight where the projection crosses it", () => {
  const data = steadyLoss(98);
  const outlook = tapeOutlook(data, nowAfter(98))!;
  const marker = waistMarker(outlook, data.settings.heightIn)!;
  assert.equal(marker.key, "stomach");
  assert.equal(marker.limitIn, 34);
  assert.ok(marker.crossesAtLbs! < outlook.currentLbs && marker.crossesAtLbs! >= 165);
  assert.ok(projectTape(outlook.fits, marker.crossesAtLbs!).stomach!.inches <= 34);
  assert.ok(projectTape(outlook.fits, marker.crossesAtLbs! + 1).stomach!.inches > 34);

  assert.equal(waistMarker(outlook, undefined), undefined);
  const tall = waistMarker(outlook, 84)!;
  assert.equal(tall.crossesAtLbs, undefined, "already under the line");
  const waistOnly = tapeOutlook({ ...data, measures: data.measures.map((m) => ({ ...m, valuesIn: { waist: m.valuesIn.waist } })) }, nowAfter(98))!;
  assert.equal(waistMarker(waistOnly, 68)!.key, "waist");
});

test("a personal marker is reached, dated by the weight that gets there, or out of reach", () => {
  const data = steadyLoss(98);
  const outlook = tapeOutlook(data, nowAfter(98))!;
  const chestNow = outlook.fits.find((f) => f.key === "chest")!.currentIn;
  const markers = markerOutlooks(outlook, [
    { id: "s", label: "Smalls", measure: "chest", inches: 34 },
    { id: "m", label: "Mediums", measure: "chest", inches: 40.5 },
    { id: "l", label: "Larges", measure: "chest", inches: chestNow + 0.5 },
    { id: "x", label: "No readings", measure: "thigh", inches: 22 },
  ]);
  assert.deepEqual(markers.map((m) => m.marker.id), ["l", "m", "s"], "nearest first; unmeasured tapes dropped");

  const [larges, mediums, smalls] = markers;
  assert.equal(larges.reached, true);
  assert.equal(larges.toGoIn, 0);
  assert.equal(larges.atLbs, undefined);

  assert.equal(mediums.reached, false);
  near(mediums.toGoIn, chestNow - 40.5, 1e-9);
  near(mediums.atLbs!, START_LBS - (47 - 40.5) / 0.16, 1.5);
  assert.equal(mediums.atLbs, crossingLbs(outlook, "chest", 40.5));

  assert.equal(smalls.atLbs, undefined, "not before the goal weight");
});

test("a weight's date uses the slower pace, and only while the trend is falling", () => {
  const data = steadyLoss(98);
  const now = nowAfter(98);
  const trend = tapeOutlook(data, now)!.currentLbs;
  const weeks = (etaForWeight(data, 180, now)! - now) / (7 * DAY);
  near(weeks, (trend - 180) / (LBS_PER_DAY * 7), 0.2);
  assert.equal(etaForWeight(data, trend + 5, now), undefined, "already past it");

  const flat = { ...data, weights: data.weights.map((w, i) => (i >= 70 ? { ...w, lbs: 204.5 + (i % 2) * 0.2 } : w)) };
  assert.equal(etaForWeight(flat, 180, now), undefined, "a flat recent month names no date");
});
