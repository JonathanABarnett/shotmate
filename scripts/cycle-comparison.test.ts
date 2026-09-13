import test from "node:test";
import assert from "node:assert/strict";
import { addCycleDays, compareCycles, defaultComparisonId, shotCycles } from "../src/lib/cycleComparison";
import { emptyData } from "../src/lib/defaults";
import { cycleReview } from "../src/lib/insights/cycle";
import { FEELING_FINE } from "../src/lib/effects";
import { startOfDay } from "../src/lib/dates";
import type { CheckinEntry, Shot, WeightEntry } from "../src/types";

const date = (day: string, hour = 12) => new Date(`${day}T${String(hour).padStart(2, "0")}:00:00`).getTime();
const shot = (id: string, day: string, doseMg = 2.5, hour = 12): Shot => ({ id, ts: date(day, hour), doseMg, site: "ab-l" });
const checkin = (id: string, day: string, hunger: CheckinEntry["hunger"]): CheckinEntry => ({ id, day: startOfDay(date(day)), hunger });
const weight = (id: string, day: string, lbs: number): WeightEntry => ({ id, ts: date(day, 8), lbs });

test("defaults to previous same dose, skips intervening dose, and excludes future shots", () => {
  const cycles = shotCycles([
    shot("a", "2026-08-01"), shot("b", "2026-08-08", 5),
    shot("c", "2026-08-15"), shot("future", "2026-08-25"),
  ], date("2026-08-17"));
  assert.equal(cycles.length, 3);
  assert.equal(defaultComparisonId(cycles, "c"), "a");
  assert.equal(defaultComparisonId(cycles, "b"), undefined);
  assert.equal(cycles.at(-1)?.dayCount, 3);
});

test("partial cycle uses only matching elapsed calendar days, even with irregular shot times", () => {
  const data = emptyData();
  data.shots = [shot("a", "2026-08-01", 2.5, 21), shot("b", "2026-08-10", 2.5, 17)];
  data.checkins = [
    checkin("a0", "2026-08-01", 1), checkin("a1", "2026-08-02", 3),
    checkin("a5", "2026-08-06", 5), checkin("b0", "2026-08-10", 3), checkin("b1", "2026-08-11", 5),
  ];
  const result = compareCycles(data, "b", "a", date("2026-08-11", 19))!;
  assert.equal(result.matchedDays, 2);
  assert.deepEqual(result.comparisonDays.map((day) => day.hunger), [1, 3]);
  assert.equal(result.summaries.hunger.selected, 4);
  assert.equal(result.summaries.hunger.comparison, 2);
  assert.equal(result.summaries.hunger.pairedDifference, 2);
});

test("historical cycles stop at the next shot and match the shorter irregular cycle", () => {
  const data = emptyData();
  data.shots = [shot("a", "2026-08-01"), shot("b", "2026-08-05"), shot("c", "2026-08-14")];
  const result = compareCycles(data, "b", "a", date("2026-08-19"))!;
  assert.equal(result.selected.dayCount, 9);
  assert.equal(result.comparison?.dayCount, 4);
  assert.equal(result.matchedDays, 4);
  assert.equal(result.selectedDays.at(-1)?.day, startOfDay(date("2026-08-08")));
});

test("daily averages give days equal weight, preserve optional food noise, and pair only shared days", () => {
  const data = emptyData();
  data.shots = [shot("a", "2026-08-01"), shot("b", "2026-08-08")];
  data.checkins = [
    { id: "a", day: startOfDay(date("2026-08-01")), slots: { morning: { hunger: 1, energy: 4, foodNoise: 2 }, evening: { hunger: 5, energy: 2, foodNoise: 4 } }, sleep: 5 },
    checkin("a2", "2026-08-02", 1), checkin("b1", "2026-08-08", 4), checkin("b3", "2026-08-10", 2),
  ];
  const result = compareCycles(data, "b", "a", date("2026-08-10"))!;
  assert.equal(result.summaries.hunger.selected, 3);
  assert.equal(result.summaries.hunger.comparison, 2);
  assert.equal(result.summaries.hunger.pairedDays, 1);
  assert.equal(result.summaries.hunger.pairedDifference, 1);
  assert.equal(result.summaries.foodNoise.selected, undefined);
  assert.equal(result.summaries.foodNoise.comparison, 3);
  assert.equal(result.summaries.energy.comparison, 3);
  assert.equal(result.summaries.sleep.comparison, 5);
});

test("unlogged symptoms are unknown; Feeling fine is zero; same-day sources use highest severity once", () => {
  const data = emptyData();
  data.shots = [shot("a", "2026-08-01"), shot("b", "2026-08-08")];
  data.effects = [
    { id: "fine", ts: date("2026-08-08"), effects: [FEELING_FINE], severity: 1 },
    { id: "daily", ts: date("2026-08-11"), checkinDay: startOfDay(date("2026-08-09")), effects: ["Nausea"], severity: 1 },
    { id: "individual", ts: date("2026-08-09", 16), effects: ["Nausea"], severity: 3 },
    { id: "earlier-fine", ts: date("2026-08-09", 8), effects: [FEELING_FINE], severity: 1 },
  ];
  const result = compareCycles(data, "b", "a", date("2026-08-10", 20))!;
  assert.deepEqual(result.selectedDays.map((day) => day.symptoms), [0, 3, undefined]);
  assert.deepEqual(result.comparisonDays.map((day) => day.symptoms), [undefined, undefined, undefined]);
  assert.equal(result.summaries.symptoms.selectedDays, 2);
  assert.equal(result.summaries.symptoms.selected, 1.5);
  assert.equal(result.summaries.symptoms.comparison, undefined);
  assert.equal(result.summaries.symptoms.pairedDays, 0);
});

test("weight change uses a common relative baseline and shared measured endpoint without interpolation", () => {
  const data = emptyData();
  data.shots = [shot("a", "2026-08-01"), shot("b", "2026-08-08")];
  data.weights = [
    weight("a-base", "2026-07-31", 210), weight("b-base", "2026-08-07", 208),
    weight("a-end", "2026-08-03", 209), weight("b-end", "2026-08-10", 207.5),
    weight("b-only", "2026-08-11", 206),
  ];
  const result = compareCycles(data, "b", "a", date("2026-08-11"))!;
  assert.equal(result.weightBaselineOffset, -1);
  assert.equal(result.weightEndOffset, 2);
  assert.equal(result.summaries.weight.selected, -0.5);
  assert.equal(result.summaries.weight.comparison, -1);
  assert.equal(result.selectedDays[1].weight, undefined);
  assert.equal(result.selectedDays[3].weight, -2);
  assert.equal(result.summaries.weight.selectedDays, 2);
});

test("mismatched or stale baseline dates do not manufacture comparable weight changes", () => {
  const data = emptyData();
  data.shots = [shot("a", "2026-08-01"), shot("b", "2026-08-15")];
  data.weights = [weight("a-base", "2026-07-31", 210), weight("b-base", "2026-08-13", 208), weight("a-end", "2026-08-03", 209), weight("b-end", "2026-08-17", 207)];
  const result = compareCycles(data, "b", "a", date("2026-08-17"))!;
  assert.equal(result.weightBaselineOffset, undefined);
  assert.equal(result.summaries.weight.selected, undefined);
  assert.equal(result.summaries.weight.comparison, undefined);
  assert.equal(result.summaries.weight.selectedDays, 1);
  assert.equal(result.selectedDays[2].weightLbs, 207);
});

test("same-day shots do not duplicate calendar-day records", () => {
  const data = emptyData();
  data.shots = [shot("a", "2026-08-01", 2.5, 8), shot("b", "2026-08-01", 2.5, 18)];
  data.checkins = [checkin("check", "2026-08-01", 3)];
  const cycles = shotCycles(data.shots, date("2026-08-02"));
  assert.equal(cycles[0].dayCount, 0);
  assert.equal(defaultComparisonId(cycles, "b"), undefined);
  assert.equal(compareCycles(data, "a", undefined, date("2026-08-02"))?.selectedDays.length, 0);
  assert.equal(compareCycles(data, "b", undefined, date("2026-08-02"))?.summaries.hunger.selectedDays, 1);
});

test("calendar alignment stays at local midnight across spring and autumn DST", () => {
  for (const [first, second, now] of [["2026-03-01", "2026-03-08", "2026-03-10"], ["2026-10-25", "2026-11-01", "2026-11-03"]]) {
    const data = emptyData();
    data.shots = [shot("a", first), shot("b", second)];
    const result = compareCycles(data, "b", "a", date(now))!;
    assert.equal(result.matchedDays, 3);
    assert.equal(result.selectedDays[2].day, startOfDay(date(now)));
    assert.ok(result.selectedDays.every((day) => new Date(day.day).getHours() === 0));
    assert.equal(addCycleDays(result.comparison!.startDay, 7), result.selected.startDay);
  }
});

test("home review aligns current and prior windows and distinguishes missing symptom logs", () => {
  const data = emptyData();
  data.shots = [shot("a", "2026-08-01"), shot("b", "2026-08-08")];
  data.activities = [
    { id: "a1", ts: date("2026-08-01"), type: "walk", minutes: 10 },
    { id: "a5", ts: date("2026-08-05"), type: "walk", minutes: 90 },
    { id: "b1", ts: date("2026-08-08"), type: "walk", minutes: 20 },
  ];
  data.effects = [{ id: "fine", ts: date("2026-08-08"), effects: [FEELING_FINE], severity: 1 }];
  const review = cycleReview(data, date("2026-08-09"))!;
  assert.equal(review.comparedDays, 2);
  assert.equal(review.activeMinutes, 20);
  assert.equal(review.prevActiveMinutes, 10);
  assert.equal(review.effectCount, 0);
  assert.equal(review.effectTrackedDays, 1);
  assert.equal(review.prevEffectCount, undefined);
});

test("empty and single-shot histories remain useful without a comparison", () => {
  const data = emptyData();
  assert.equal(compareCycles(data, "none"), undefined);
  assert.equal(cycleReview(data), undefined);
  data.shots = [shot("one", "2026-08-01")];
  const result = compareCycles(data, "one", "one", date("2026-08-02"))!;
  assert.equal(result.comparison, undefined);
  assert.equal(result.matchedDays, 2);
  assert.equal(result.summaries.hunger.selected, undefined);
});
