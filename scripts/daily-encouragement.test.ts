import assert from "node:assert/strict";
import test from "node:test";
import type { CheckinEntry, EffectEntry, Scale5 } from "../src/types";
import { dailyPatterns, returnToCheckinMessage } from "../src/lib/dailyEncouragement";

// March dates exercise the spring DST change when run in America/Chicago.
const at = (month: number, day: number, hour = 12, minute = 0) => new Date(2026, month - 1, day, hour, minute).getTime();
const now = at(3, 11);
let nextId = 0;
const effect = (ts: number, effects = ["Feeling fine"]): EffectEntry => ({ id: String(++nextId), ts, effects, severity: 1 });
const checkin = (day: number, foodNoise: Scale5): CheckinEntry => ({
  id: String(++nextId), day, slots: { morning: { foodNoise } },
});
const patterns = (effects: EffectEntry[] = [], checkins: CheckinEntry[] = [], clock = now) =>
  dailyPatterns({ effects, checkins }, clock);

test("missing data never becomes symptom-free or food-noise observations", () => {
  assert.deepEqual(patterns(), { symptomFree: undefined, foodNoise: undefined });
  assert.equal(patterns([], [{ id: "empty", day: at(3, 10), slots: {} }]).foodNoise, undefined);
});

test("symptom-free numerator requires explicit fine logs and no contradictory symptom", () => {
  const result = patterns([
    effect(at(3, 8)), effect(at(3, 8, 18)), // Duplicate fine logs are still one day.
    effect(at(3, 9)), effect(at(3, 9, 18), ["Nausea"]),
    effect(at(3, 10), ["Feeling fine", "Fatigue"]), // Mixed import is contradictory too.
    effect(at(3, 11, 8), []), // An empty entry does not supply a denominator.
  ]).symptomFree;
  assert.deepEqual(result, { days: 1, loggedDays: 3, windowDays: 14 });
});

test("multiple logs on fewer than three days cannot unlock a symptom metric", () => {
  assert.equal(patterns([effect(at(3, 9)), effect(at(3, 9, 18)), effect(at(3, 10))]).symptomFree, undefined);
});

test("symptom dates include the first local day, exclude prior and future events", () => {
  assert.deepEqual(patterns([
    effect(at(2, 25, 23, 59), ["Nausea"]),
    effect(at(2, 26, 0)), // First of the fourteen local dates.
    effect(at(3, 10)),
    effect(at(3, 11, 8)),
    effect(at(3, 11, 15), ["Nausea"]), // Later than now.
    effect(at(3, 12), ["Nausea"]),
  ]).symptomFree, { days: 3, loggedDays: 3, windowDays: 14 });
});

test("daily symptom markers use their selected calendar date", () => {
  const daily = { ...effect(at(3, 11, 12)), checkinDay: at(3, 11, 0) };
  assert.deepEqual(patterns([effect(at(3, 9)), effect(at(3, 10)), daily], [], at(3, 11, 8)).symptomFree,
    { days: 3, loggedDays: 3, windowDays: 14 });
});

test("food-noise windows require at least three separate dates on each side", () => {
  const recent = [checkin(at(3, 8), 2), checkin(at(3, 9), 2), checkin(at(3, 10), 2)];
  const prior = [checkin(at(2, 26), 4), checkin(at(2, 27), 4)];
  assert.equal(patterns([], [...prior, ...recent]).foodNoise, undefined);
  assert.equal(patterns([], [...prior, prior[0], ...recent]).foodNoise, undefined);
  assert.equal(patterns([], [...recent, recent[0], recent[0]]).foodNoise, undefined);
});

test("food noise weights days equally and duplicate records do not inflate coverage", () => {
  const first = checkin(at(3, 8), 1);
  first.slots!.afternoon = { foodNoise: 3 };
  first.slots!.evening = { foodNoise: 5 }; // Day average 3, same weight as one-reading days.
  const result = patterns([], [
    checkin(at(2, 26), 4), checkin(at(2, 27), 4), checkin(at(2, 28), 4),
    first, first, checkin(at(3, 9), 1), checkin(at(3, 10), 2),
  ]).foodNoise!;
  assert.equal(result.previousMean, 4);
  assert.equal(result.recentMean, 2);
  assert.equal(result.previousDays, 3);
  assert.equal(result.recentDays, 3);
});

test("same-day records merge separate slots and resolve repeated slots without extra weight", () => {
  const day = at(3, 8);
  const result = patterns([], [
    checkin(at(2, 26), 4), checkin(at(2, 27), 4), checkin(at(2, 28), 4),
    checkin(day, 5), checkin(day, 1),
    { id: "evening", day, slots: { evening: { foodNoise: 5 } } },
    checkin(at(3, 9), 3), checkin(at(3, 10), 3),
  ]).foodNoise!;
  assert.equal(result.recentMean, 3);
  assert.equal(result.recentDays, 3);
});

test("food-noise ranges span complete local dates across DST and omit today", () => {
  if (process.env.TZ === "America/Chicago") {
    assert.equal(at(3, 9, 0) - at(3, 8, 0), 23 * 60 * 60 * 1000);
  }
  const result = patterns([], [
    checkin(at(2, 24, 23, 59), 5), // Too old.
    checkin(at(2, 25, 0), 4), checkin(at(2, 26), 4), checkin(at(3, 3, 23, 59), 4),
    checkin(at(3, 4, 0), 2), checkin(at(3, 8), 2), checkin(at(3, 10, 23, 59), 2),
    checkin(at(3, 11, 0), 5), checkin(at(3, 12), 5),
  ]).foodNoise!;
  assert.equal(result.previousStart, at(2, 25, 0));
  assert.equal(result.recentStart, at(3, 4, 0));
  assert.equal(result.recentEnd, at(3, 10, 0));
  assert.equal(result.previousDays, 3);
  assert.equal(result.recentDays, 3);
  assert.equal(result.previousMean, 4);
  assert.equal(result.recentMean, 2);
});

test("food-noise comparisons preserve increases and equal values without grading them", () => {
  const prior = [checkin(at(2, 26), 2), checkin(at(2, 27), 2), checkin(at(2, 28), 2)];
  const recent = [checkin(at(3, 8), 4), checkin(at(3, 9), 4), checkin(at(3, 10), 4)];
  assert.equal(patterns([], [...prior, ...recent]).foodNoise!.recentMean, 4);
  assert.equal(patterns([], [...prior, ...recent.map((entry) => checkin(entry.day, 2))]).foodNoise!.recentMean, 2);
});

test("return message needs prior real logging and a gap of at least two unlogged days", () => {
  assert.equal(returnToCheckinMessage([], now), undefined);
  assert.equal(returnToCheckinMessage([{ id: "empty", day: at(3, 1) }], now), undefined);
  assert.equal(returnToCheckinMessage([checkin(at(3, 9), 2)], now), undefined);
  assert.equal(returnToCheckinMessage([checkin(at(3, 12), 2)], now), undefined);
  const previous = checkin(at(3, 8), 2);
  const before = returnToCheckinMessage([previous], now);
  assert.match(before!, /Welcome back/);
  assert.equal(returnToCheckinMessage([previous, checkin(at(3, 11), 2)], now), before);
});

test("return message recognizes legacy check-ins and note-only days", () => {
  assert.ok(returnToCheckinMessage([{ id: "legacy", day: at(3, 7), hunger: 3 }], now));
  assert.equal(returnToCheckinMessage([
    checkin(at(3, 7), 2), { id: "note", day: at(3, 10), note: "A busy day" },
  ], now), undefined);
});
