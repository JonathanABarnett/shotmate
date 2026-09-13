import test from "node:test";
import assert from "node:assert/strict";
import { reducer } from "../src/store/reducer";
import { emptyData } from "../src/lib/defaults";
import { dayFoodNoise, dayHunger } from "../src/lib/checkin";
import { buildEntries, entrySummary } from "../src/lib/entries";
import { withDataDefaults } from "../src/store/persistence";
import type { AppData, CheckinEntry } from "../src/types";

const day = new Date(2025, 2, 9).getTime();
const checkin: CheckinEntry = { id: "c", day, sleep: 4, slots: { morning: { hunger: 2, energy: 3, foodNoise: 1 } } };

test("daily save updates one day atomically and preserves timed symptoms and other days", () => {
  const data = emptyData();
  data.checkins = [{ id: "old", day, hunger: 3 }, { ...checkin, id: "other", day: day - 86400000 }];
  data.effects = [
    { id: "timed", ts: day + 3600000, effects: ["Nausea"], severity: 2 },
    { id: "summary", ts: day, checkinDay: day, effects: ["Feeling fine"], severity: 1 },
  ];
  data.intake = [{ id: "fuel", day, proteinG: 20, waterFlOz: 30, kcal: 1600 }];
  const next = reducer(data, {
    type: "saveDailyLog", checkin,
    effect: { id: "new", ts: day, effects: ["Fatigue"], severity: 1 },
    intake: { id: "new-fuel", day, proteinG: 60, waterFlOz: 70, kcal: 1700 },
  });
  assert.equal(next.checkins.length, 2);
  assert.equal(next.checkins.find((c) => c.day === day)?.id, "old");
  assert.equal(next.effects.find((e) => e.id === "timed"), data.effects[0]);
  assert.deepEqual(next.effects.find((e) => e.id === "summary")?.effects, ["Fatigue"]);
  assert.equal(next.intake[0].id, "fuel");
  assert.equal(next.intake[0].kcal, 1700);
  assert.equal(data.intake[0].kcal, 1600);
});

test("clearing daily values removes only daily records and preserves untouched fuel", () => {
  const data = emptyData();
  data.checkins = [checkin];
  data.effects = [
    { id: "timed", ts: day + 1000, effects: ["Nausea"], severity: 2 },
    { id: "summary", ts: day, checkinDay: day, effects: ["Feeling fine"], severity: 1 },
  ];
  data.intake = [{ id: "fuel", day, proteinG: 20, waterFlOz: 30 }];
  const next = reducer(data, { type: "saveDailyLog", checkin: { id: "c", day } });
  assert.equal(next.checkins.length, 0);
  assert.deepEqual(next.effects.map((e) => e.id), ["timed"]);
  assert.equal(next.intake, data.intake);
  const cleared = reducer(next, { type: "saveDailyLog", checkin: { id: "c", day }, intake: { id: "fuel", day, proteinG: 0, waterFlOz: 0 } });
  assert.equal(cleared.intake.length, 0);
});

test("repeated daily saves do not duplicate summaries or add fuel totals", () => {
  const action = { type: "saveDailyLog" as const, checkin, effect: { id: "e", ts: day, effects: ["Feeling fine"], severity: 1 as const }, intake: { id: "i", day, proteinG: 40, waterFlOz: 50 } };
  const first = reducer(emptyData(), action);
  assert.deepEqual(reducer(first, action), first);
});

test("slot updates preserve other slots, legacy ratings, and food noise", () => {
  const data = emptyData();
  data.checkins = [{ ...checkin, hunger: 4 }];
  const next = reducer(data, { type: "setCheckin", ts: day, slot: "evening", energy: 5, foodNoise: 3 });
  assert.equal(next.checkins[0].slots?.morning?.foodNoise, 1);
  assert.equal(next.checkins[0].hunger, 4);
  assert.equal(dayFoodNoise(next.checkins[0]), 2);
  assert.equal(dayHunger(next.checkins[0]), 3);
});

test("daily history combines checkin, fuel and summary while preserving timed symptom rows", () => {
  const data = emptyData();
  data.checkins = [checkin];
  data.intake = [{ id: "i", day, proteinG: 40, waterFlOz: 50, kcal: 1800 }];
  data.effects = [
    { id: "summary", ts: day, checkinDay: day, effects: ["Feeling fine"], severity: 1 },
    { id: "timed", ts: day + 1000, effects: ["Headache"], severity: 1 },
  ];
  const entries = buildEntries(data);
  assert.equal(entries.length, 2);
  const daily = entries.find((e) => e.kind === "daily")!;
  assert.match(entrySummary(daily, "lbs").sub, /Food noise 1\/5/);
  assert.match(entrySummary(daily, "lbs").sub, /1800 kcal/);
  assert.equal(daily.kind === "daily" && daily.item.day, day);
});

test("intake-only and daily-symptom-only dates are editable from history", () => {
  const data = emptyData();
  data.intake = [{ id: "i", day, proteinG: 1, waterFlOz: 0 }];
  assert.equal(buildEntries(data)[0].kind, "daily");
  data.intake = [];
  data.effects = [{ id: "e", ts: day, checkinDay: day, effects: ["Nausea"], severity: 1 }];
  assert.equal(buildEntries(data)[0].kind, "daily");
});

test("legacy snapshots work and new optional fields survive a JSON round trip", () => {
  const legacy = withDataDefaults({ ...emptyData(), checkins: undefined } as unknown as AppData);
  assert.deepEqual(legacy.checkins, []);
  const saved = reducer(legacy, { type: "saveDailyLog", checkin: { ...checkin, note: "A busy day" } });
  const restored = withDataDefaults(JSON.parse(JSON.stringify(saved)));
  assert.equal(restored.checkins[0].slots?.morning?.foodNoise, 1);
  assert.equal(restored.checkins[0].note, "A busy day");
});

test("invalid and future dates cannot create daily records", () => {
  const data = emptyData();
  assert.equal(reducer(data, { type: "saveDailyLog", checkin: { ...checkin, day: NaN } }), data);
  assert.equal(reducer(data, { type: "saveDailyLog", checkin: { ...checkin, day: Date.now() + 7 * 86400000 } }), data);
});
