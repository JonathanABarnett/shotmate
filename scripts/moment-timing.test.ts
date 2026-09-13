import test from "node:test";
import assert from "node:assert/strict";
import { moments, earnedDates } from "../src/lib/moments";
import { crewComments, crewFeed } from "../src/lib/crew/index";
import { defaultSettings, emptyData } from "../src/lib/defaults";
import { DAY, HOUR, startOfDay } from "../src/lib/dates";
import { sampleData } from "../src/lib/sample";

const at = (date: string, hour = 12) => new Date(`${date}T${String(hour).padStart(2, "0")}:00:00`).getTime();

test("first-shot badge uses its real record time and never moves with a refresh", () => {
  const data = emptyData();
  const shotTs = at("2026-09-13", 7);
  data.shots = [{ id: "first", ts: shotTs, doseMg: 2.5, site: "ab-l" }];
  assert.equal(moments(data, shotTs - 1).length, 0);
  const first = moments(data, shotTs).find((moment) => moment.key === "badge:first-shot")!;
  assert.equal(first.ts, shotTs);
  for (const now of [shotTs + HOUR, shotTs + 10 * HOUR, at("2026-09-14", 22)]) {
    const feed = moments(data, now);
    assert.deepEqual(feed.find((moment) => moment.key === first.key), first);
    assert.equal(earnedDates(feed).get("first-shot"), shotTs);
  }
});

test("a delayed badge comment arrives while the original log remains unchanged", () => {
  const data = emptyData();
  const shotTs = at("2026-09-13", 7);
  data.shots = [{ id: "first", ts: shotTs, doseMg: 2.5, site: "ab-l" }];
  const badge = moments(data, shotTs).find((moment) => moment.key === "badge:first-shot")!;
  const planned = crewComments(badge, data.settings);
  assert.ok(planned.length > 0);
  const due = planned[0].ts;
  assert.ok(due > shotTs && due < at("2026-09-14", 0));
  assert.ok(!crewFeed(data, due - 1).some((comment) => comment.key === planned[0].key));
  assert.ok(crewFeed(data, due + 1).some((comment) => comment.key === planned[0].key));
  assert.deepEqual(crewComments(moments(data, due + 1).find((moment) => moment.key === badge.key)!, data.settings), planned);
});

test("activity badges are earned at the qualifying activity, not the end of that day", () => {
  const data = emptyData();
  data.activities = [
    { id: "walk", ts: at("2026-09-12", 8), type: "walk", minutes: 20 },
    { id: "run", ts: at("2026-09-13", 10), type: "run", minutes: 25 },
  ];
  const early = moments(data, at("2026-09-13", 11));
  const later = moments(data, at("2026-09-15", 20));
  for (const [key, ts] of [["badge:move-1", data.activities[0].ts], ["badge:run-1", data.activities[1].ts], ["badge:run-20", data.activities[1].ts], ["record:run", data.activities[1].ts]] as const) {
    assert.equal(early.find((moment) => moment.key === key)?.ts, ts);
    assert.deepEqual(later.find((moment) => moment.key === key), early.find((moment) => moment.key === key));
  }
});

test("future wins, activities, shots, weights and date-only entries never leak into moments", () => {
  const data = emptyData();
  const now = at("2026-09-13", 12);
  const future = at("2026-09-14", 10);
  data.wins = [{ id: "future-win", ts: future, text: "A future win" }];
  data.activities = [{ id: "future-run", ts: future, type: "run", minutes: 40 }];
  data.shots = [{ id: "future-shot", ts: future, doseMg: 2.5, site: "ab-l" }];
  data.weights = [{ id: "future-weight", ts: future, lbs: 190 }];
  data.checkins = [{ id: "future-checkin", day: startOfDay(future), sleep: 4 }];
  data.effects = [{ id: "future-summary", ts: now - HOUR, checkinDay: startOfDay(future), effects: ["Feeling fine"], severity: 1 }];
  assert.deepEqual(moments(data, now), []);
  data.wins.push({ id: "past-win", ts: now - HOUR, text: "A recorded win" });
  const feed = moments(data, now);
  assert.ok(feed.some((moment) => moment.key === "win:past-win"));
  assert.ok(feed.every((moment) => moment.ts <= now && !moment.key.includes("future")));
  assert.equal(feed.find((moment) => moment.key === "badge:win-1")?.ts, now - HOUR);
});

test("tenure badges appear at the exact elapsed-time threshold without a new log", () => {
  const data = emptyData();
  const firstTs = at("2026-06-15", 10);
  data.shots = [{ id: "first", ts: firstTs, doseMg: 2.5, site: "ab-l" }];
  const threshold = firstTs + 90 * DAY;
  assert.ok(!moments(data, threshold - 1).some((moment) => moment.key === "badge:days-90"));
  assert.equal(moments(data, threshold).find((moment) => moment.key === "badge:days-90")?.ts, threshold);
  assert.equal(moments(data, threshold + 3 * DAY).find((moment) => moment.key === "badge:days-90")?.ts, threshold);
});

test("date-only badges use stable local checkpoints and retain their original calendar date", () => {
  const data = emptyData();
  for (let day = 1; day <= 7; day++) data.checkins.push({ id: `check-${day}`, day: startOfDay(at(`2026-09-0${day}`)), sleep: 3 });
  const checkpoint = at("2026-09-07", 18);
  assert.ok(!moments(data, checkpoint - 1).some((moment) => moment.key === "badge:checkin-7"));
  assert.equal(moments(data, checkpoint).find((moment) => moment.key === "badge:checkin-7")?.ts, checkpoint);
  assert.equal(moments(data, at("2026-09-10")).find((moment) => moment.key === "badge:checkin-7")?.ts, checkpoint);
});

test("weight-window expiry can earn a milestone at a stable boundary without another weigh-in", () => {
  const data = emptyData();
  data.settings.startLbs = 200;
  data.weights = [
    { id: "first", ts: at("2026-09-01", 8), lbs: 200 },
    { id: "second", ts: at("2026-09-02", 8), lbs: 190 },
    { id: "third", ts: at("2026-09-03", 8), lbs: 190 },
  ];
  const boundary = data.weights[0].ts + 7 * DAY + 1;
  assert.ok(!moments(data, boundary - 1).some((moment) => moment.key === "milestone:lbs-10"));
  assert.equal(moments(data, boundary).find((moment) => moment.key === "milestone:lbs-10")?.ts, boundary);
  assert.equal(moments(data, boundary + DAY).find((moment) => moment.key === "milestone:lbs-10")?.ts, boundary);
});

test("tape milestones keep the actual confirming measurement time on later days", () => {
  const data = emptyData();
  data.measures = [
    { id: "base", ts: at("2026-09-01", 8), valuesIn: { waist: 40 } },
    { id: "first", ts: at("2026-09-07", 9), valuesIn: { waist: 38 } },
    { id: "confirm", ts: at("2026-09-13", 10), valuesIn: { waist: 38 } },
  ];
  const before = moments(data, data.measures[2].ts - 1);
  assert.ok(!before.some((moment) => moment.kind === "tape"));
  const sameDay = moments(data, at("2026-09-13", 11)).filter((moment) => moment.kind === "tape");
  assert.equal(sameDay.length, 2);
  assert.ok(sameDay.every((moment) => moment.ts === data.measures[2].ts));
  assert.deepEqual(moments(data, at("2026-09-15")).filter((moment) => moment.kind === "tape"), sameDay);
});

test("checkpoints remain stable across both daylight-saving transitions", () => {
  for (const day of ["2026-03-08", "2026-11-01"]) {
    const data = emptyData();
    const ts = at(day, 1);
    data.shots = [{ id: "first", ts, doseMg: 2.5, site: "ab-l" }];
    assert.equal(moments(data, ts + HOUR).find((moment) => moment.key === "badge:first-shot")?.ts, ts);
    assert.equal(moments(data, ts + 2 * DAY).find((moment) => moment.key === "badge:first-shot")?.ts, ts);
  }
});

test("sample replay remains comfortably below one second", () => {
  const data = sampleData(defaultSettings());
  const now = Date.now();
  const started = performance.now();
  const feed = moments(data, now);
  const elapsed = performance.now() - started;
  assert.ok(feed.length > 10);
  assert.ok(feed.every((moment) => moment.ts <= now));
  assert.ok(elapsed < 1_000, `Sample replay took ${elapsed.toFixed(1)} ms`);
});
