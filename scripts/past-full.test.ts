import test from "node:test";
import assert from "node:assert/strict";
import type { AppData, PastFullEntry } from "../src/types";
import { emptyData } from "../src/lib/defaults";
import { buildEntries, entrySummary } from "../src/lib/entries";
import { pastFullPattern } from "../src/lib/insights/pastFull";
import { withDataDefaults } from "../src/store/persistence";
import { reducer } from "../src/store/reducer";
import { mergeSnapshots } from "../src/sync/merge";

const DAY = 86_400_000;
const HOUR = 3_600_000;
/** a Thursday — eight weekly shots at 6 pm, each followed by a full week */
const FIRST_SHOT = new Date("2026-10-01T18:00:00").getTime();
const NOW = new Date("2026-11-26T12:00:00").getTime();
const midnight = (ts: number) => new Date(ts).setHours(0, 0, 0, 0);

function weeklyShots(): AppData {
  const data = emptyData();
  data.onboarded = true;
  for (let w = 0; w < 8; w++) data.shots.push({ id: `s${w}`, ts: FIRST_SHOT + w * 7 * DAY, doseMg: 5, site: "ab-l" });
  return data;
}

/** A long meal `daysAfter` the shot of week `week`, at a local hour. */
const meal = (week: number, daysAfter: number, hour = 19, extra: Partial<PastFullEntry> = {}): PastFullEntry => ({
  id: `p${week}-${daysAfter}-${hour}`,
  ts: midnight(FIRST_SHOT + week * 7 * DAY) + daysAfter * DAY + hour * HOUR,
  reasons: [],
  ...extra,
});

const withMeals = (...meals: PastFullEntry[]): AppData => ({ ...weeklyShots(), pastFull: meals });

test("nothing logged means no card", () => {
  assert.equal(pastFullPattern(weeklyShots(), NOW), undefined);
});

test("the first few entries are counted but not broken down", () => {
  const pattern = pastFullPattern(withMeals(meal(0, 6), meal(1, 6), meal(2, 6)), NOW)!;
  assert.equal(pattern.total, 3);
  assert.equal(pattern.ready, false);
  assert.equal(pattern.needed, 1);
  assert.equal(pattern.peak, undefined);
  assert.equal(pattern.nextMorning, undefined);
});

test("meals clustered late in the shot week name the day", () => {
  const pattern = pastFullPattern(withMeals(meal(0, 6), meal(1, 6), meal(2, 2), meal(3, 6), meal(4, 5)), NOW)!;
  assert.equal(pattern.ready, true);
  assert.equal(pattern.byCycleDay.length, 7);
  assert.deepEqual(pattern.byCycleDay.map((b) => b.count), [0, 0, 1, 0, 0, 1, 3]);
  assert.equal(pattern.peak?.offsetDays, 6);
  assert.equal(pattern.peak?.count, 3);
  assert.equal(pattern.peakIsLate, true);
});

test("an early-week cluster is a peak, but not a late one", () => {
  const pattern = pastFullPattern(withMeals(meal(0, 1), meal(1, 1), meal(2, 1), meal(3, 5)), NOW)!;
  assert.equal(pattern.peak?.offsetDays, 1);
  assert.equal(pattern.peakIsLate, false);
});

test("a tie or a thin spread names no day", () => {
  assert.equal(pastFullPattern(withMeals(meal(0, 2), meal(1, 2), meal(2, 5), meal(3, 5)), NOW)!.peak, undefined);
  assert.equal(pastFullPattern(withMeals(meal(0, 1), meal(1, 2), meal(2, 3), meal(3, 4), meal(4, 5)), NOW)!.peak, undefined);
});

test("the clock, the signal and the reasons are tallied; only recent entries count as recent", () => {
  const pattern = pastFullPattern(
    withMeals(
      meal(0, 6, 19, { signal: "missed", reasons: ["Tired", "Stress"] }),
      meal(1, 6, 12, { signal: "ignored", reasons: ["Eating out"] }),
      meal(5, 5, 21, { signal: "missed", reasons: ["Tired"] }),
      meal(6, 6, 17, { reasons: ["Tired", "Drinks", "Bored", "Social"] }),
    ),
    NOW,
  )!;
  assert.equal(pattern.evenings, 3);
  assert.deepEqual(pattern.signals, { missed: 2, ignored: 1 });
  assert.deepEqual(pattern.topReasons[0], { reason: "Tired", count: 3 });
  assert.equal(pattern.topReasons.length, 3);
  assert.equal(pattern.recent, 2);
});

test("the next morning is compared with every other morning, once three are on record", () => {
  const meals = [meal(0, 6), meal(1, 6), meal(2, 6), meal(3, 6)];
  const mealDays = new Set(meals.map((m) => midnight(m.ts)));
  const data = withMeals(...meals);
  for (let d = 0; d < 56; d++) {
    const day = midnight(FIRST_SHOT) + d * DAY;
    const bump = mealDays.has(day - DAY) ? 1.3 : 0;
    data.weights.push({ id: `w${d}`, ts: day + 7 * HOUR, lbs: 210 - 0.3 * d + bump });
  }
  const { nextMorning } = pastFullPattern(data, NOW)!;
  assert.equal(nextMorning?.mornings, 4);
  assert.ok(Math.abs(nextMorning!.afterLbs - 1.0) < 1e-9);
  assert.ok(nextMorning!.usualLbs < 0);

  const sparse = { ...data, weights: data.weights.filter((_, i) => i % 3 === 0) };
  assert.equal(pastFullPattern(sparse, NOW)!.nextMorning, undefined);
});

test("entries save, show in history, and delete like any other", () => {
  const entry = meal(0, 6, 19, { signal: "missed", reasons: ["Tired"], note: "pizza night" });
  const saved = reducer(weeklyShots(), { type: "upsert", collection: "pastFull", item: entry });
  assert.deepEqual(saved.pastFull, [entry]);
  const row = buildEntries(saved).find((e) => e.kind === "pastFull")!;
  assert.deepEqual(entrySummary(row, "lbs"), { title: "Ate past full", sub: "Never felt full · Tired — pizza night" });
  assert.equal(entrySummary({ kind: "pastFull", item: meal(0, 1) }, "lbs").sub, "One meal, noted");
  assert.deepEqual(reducer(saved, { type: "remove", collection: "pastFull", id: entry.id }).pastFull, []);
});

test("a snapshot from before the collection existed still loads and merges", () => {
  const { pastFull: _dropped, ...older } = weeklyShots();
  const remote = withDataDefaults(older as AppData);
  assert.deepEqual(remote.pastFull, []);
  const local = withMeals(meal(0, 6));
  assert.equal(mergeSnapshots(remote, local).pastFull.length, 1);
  assert.equal(mergeSnapshots(local, local).pastFull.length, 1, "the same entry on both sides isn't doubled");
});
