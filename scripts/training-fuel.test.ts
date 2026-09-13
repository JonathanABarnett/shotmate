import assert from "node:assert/strict";
import test from "node:test";
import type { ActivityEntry, AppData, DailyIntake } from "../src/types";
import { emptyData } from "../src/lib/defaults";
import { trainingFuel } from "../src/lib/insights/trainingFuel";
import { fuelVsPace } from "../src/lib/insights/fuel";

const at = (month: number, day: number, hour = 12, minute = 0) => new Date(2026, month - 1, day, hour, minute).getTime();
const now = at(3, 11);
const food = (day: number, kcal?: number, proteinG = 0): DailyIntake => ({ id: `food-${day}`, day, kcal, proteinG, waterFlOz: 0 });
const workout = (id: string, ts: number, type: ActivityEntry["type"], minutes: number): ActivityEntry => ({ id, ts, type, minutes });

test("unlogged food is unknown and cannot lower the seven-day observed average", () => {
  const data = emptyData();
  const empty = trainingFuel(data, now);
  assert.equal(empty.days.length, 7);
  assert.equal(empty.foodDays, 0);
  assert.equal(empty.avgKcal, undefined);
  assert.ok(empty.days.every((day) => day.kcal == null));
  data.intake = [food(at(3, 8), 1600), food(at(3, 10), 2000)];
  const week = trainingFuel(data, now);
  assert.equal(week.foodDays, 2);
  assert.equal(week.avgKcal, 1800);
  assert.equal(week.days.filter((day) => day.kcal == null).length, 5);
});

test("explicit zero calories are retained while protein-only days do not supply calorie totals", () => {
  const data = emptyData();
  data.intake = [food(at(3, 8), 0), food(at(3, 9), undefined, 80), food(at(3, 10), 1800, 90)];
  const week = trainingFuel(data, now);
  assert.equal(week.foodDays, 2);
  assert.equal(week.avgKcal, 900);
  const proteinOnly = week.days.find((day) => day.day === at(3, 9, 0))!;
  assert.equal(proteinOnly.proteinG, 80);
  assert.equal(proteinOnly.kcal, undefined);
  assert.equal(week.days.find((day) => day.day === at(3, 8, 0))!.proteinG, undefined);
});

test("duplicate food dates replace totals without adding calories or coverage", () => {
  const data = emptyData();
  data.intake = [food(at(3, 8, 0), 1200), food(at(3, 9), 1800), food(at(3, 8, 18), 1600, 75)];
  const week = trainingFuel(data, now);
  assert.equal(week.foodDays, 2);
  assert.equal(week.avgKcal, 1700);
  assert.equal(week.days.find((day) => day.day === at(3, 8, 0))!.proteinG, 75);
});

test("the completed window includes its first local midnight and excludes today and future records", () => {
  const data = emptyData();
  data.intake = [
    food(at(3, 3, 23, 59), 4000), food(at(3, 4, 0), 1600), food(at(3, 10, 23, 59), 1800),
    food(at(3, 11, 0), 5000), food(at(3, 12), 6000),
  ];
  data.activities = [
    workout("old", at(3, 3, 23, 59), "run", 90), workout("first", at(3, 4, 0), "walk", 20),
    workout("last", at(3, 10, 23, 59), "run", 30), workout("today", at(3, 11, 0), "ride", 100),
    workout("future", at(3, 12), "run", 100),
  ];
  const week = trainingFuel(data, now);
  assert.equal(week.from, at(3, 4, 0));
  assert.equal(week.through, at(3, 10, 0));
  assert.equal(week.avgKcal, 1700);
  assert.equal(week.sessions, 2);
  assert.equal(week.activityMinutes, 50);
});

test("seven local dates remain distinct through spring daylight saving time", () => {
  const week = trainingFuel(emptyData(), now);
  assert.deepEqual(week.days.map((day) => day.day), [10, 9, 8, 7, 6, 5, 4].map((day) => at(3, day, 0)));
  if (process.env.TZ === "America/Chicago") {
    assert.equal(week.days[1].day - week.days[2].day, 23 * 60 * 60 * 1000);
  }
});

test("run and walk counts do not relabel rides, strength or other sessions as running", () => {
  const data = emptyData();
  const run = workout("run", at(3, 8), "run", 20);
  data.activities = [run, run, workout("walk", at(3, 8, 17), "walk", 30),
    workout("ride", at(3, 9, 8), "ride", 40), workout("strength", at(3, 9, 9), "strength", 15),
    workout("other", at(3, 9, 17), "other", 10)];
  const week = trainingFuel(data, now);
  assert.equal(week.sessions, 5);
  assert.equal(week.activityMinutes, 115);
  assert.equal(week.runSessions, 1);
  assert.equal(week.walkSessions, 1);
  assert.equal(week.activityDays, 2);
  assert.equal(week.days.find((day) => day.day === at(3, 8, 0))!.activityMinutes, 50);
});

test("different workout ids remain distinct even when sessions share a timestamp", () => {
  const data = emptyData();
  data.activities = [workout("one", at(3, 8), "run", 20), workout("two", at(3, 8), "walk", 20)];
  assert.equal(trainingFuel(data, now).sessions, 2);
});

test("hunger and energy use recorded readings without filling unlogged dates", () => {
  const data = emptyData();
  data.checkins = [
    { id: "recorded", day: at(3, 8), hunger: 4, slots: { morning: { hunger: 2, energy: 1 }, evening: { energy: 3 } } },
    { id: "today", day: at(3, 11), slots: { morning: { hunger: 5, energy: 5 } } },
  ];
  const week = trainingFuel(data, now);
  const recorded = week.days.find((day) => day.day === at(3, 8, 0))!;
  assert.equal(recorded.hunger, 3);
  assert.equal(recorded.energy, 2);
  assert.equal(week.days.filter((day) => day.energy != null).length, 1);
});

function fuelData(): AppData {
  const data = emptyData();
  data.intake = Array.from({ length: 10 }, (_, index) => food(at(3, index + 1), 1600));
  data.weights = [1, 5, 10].map((day) => ({ id: `weight-${day}`, ts: at(3, day), lbs: 220 }));
  return data;
}

test("fuel-vs-pace requires ten distinct completed food dates, not duplicates or future logs", () => {
  const data = fuelData();
  data.intake.pop();
  data.intake.push(data.intake[0], food(at(3, 11), 1600), food(at(3, 12), 1600));
  assert.equal(fuelVsPace(data, now), undefined);
});

test("fuel-vs-pace honors the supplied clock for food and weights and excludes the partial day", () => {
  const data = fuelData();
  data.intake.push(food(at(3, 11), 5000), food(at(3, 12), 5000), food(at(2, 17), 5000));
  data.weights.push({ id: "today", ts: at(3, 11, 8), lbs: 100 }, { id: "future", ts: at(3, 12), lbs: 100 });
  const fuel = fuelVsPace(data, now)!;
  assert.equal(fuel.avgKcal, 1600);
  assert.equal(fuel.days, 10);
  assert.equal(fuel.weeklyRateLbs, 0);
  assert.equal(fuel.windowDays, 21);
  assert.match(fuel.summary, /does not measure calorie burn/);
  assert.doesNotMatch(fuel.summary, /true burn|small trim|more walks|starve/);
});

test("the low-calorie note reports observed days in exactly seven completed calendar dates", () => {
  const data = fuelData();
  data.intake = [19, 20, 21, 22, 23, 24, 25].map((day) => food(at(2, day), 1600));
  data.intake.push(food(at(3, 4, 0), 1000), food(at(3, 6), 1100), food(at(3, 10), 900));
  data.intake.push(food(at(3, 4, 18), 1000), food(at(3, 11), 800), food(at(3, 12), 800));
  const fuel = fuelVsPace(data, now)!;
  assert.equal(fuel.lowDays7, 3);
  assert.equal(fuel.loggedDays7, 3);
  assert.equal(fuel.days, 10);
  assert.match(fuel.careNote!, /3 of 3 days/);
  assert.match(fuel.careNote!, /past 7 completed days/);
  assert.doesNotMatch(fuel.careNote!, /appetite suppression|Protein first/);
});

test("multiple same-day weigh-ins cannot manufacture enough dates for a weight trend", () => {
  const data = fuelData();
  data.weights = [8, 12, 18].map((hour) => ({ id: `weight-${hour}`, ts: at(3, 10, hour), lbs: 220 }));
  assert.equal(fuelVsPace(data, now), undefined);
});
