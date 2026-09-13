import test from "node:test";
import assert from "node:assert/strict";
import { crewEvents } from "../src/lib/crew/events";
import { emptyData } from "../src/lib/defaults";
import { startOfDay } from "../src/lib/dates";
import { FEELING_FINE } from "../src/lib/effects";
import type { CheckinEntry, Scale5 } from "../src/types";

const date = (day: string, hour = 20) => new Date(`${day}T${String(hour).padStart(2, "0")}:00:00`).getTime();
const checkin = (id: string, day: string, energy: Scale5 = 3): CheckinEntry => ({ id, day: startOfDay(date(day)), slots: { morning: { energy } } });
const noise = (id: string, day: string, foodNoise: Scale5): CheckinEntry => ({ id, day: startOfDay(date(day)), slots: { morning: { foodNoise } } });

test("crew events need real records; no missing date becomes fine or rest", () => {
  const data = emptyData();
  data.shots = [{ id: "shot", ts: date("2026-09-07"), doseMg: 2.5, site: "ab-l" }];
  data.weights = [{ id: "weight", ts: date("2026-09-07"), lbs: 200 }];
  data.checkins = [{ id: "blank", day: startOfDay(date("2026-09-08")), note: " " }];
  data.effects = [{ id: "empty", ts: date("2026-09-08"), effects: [], severity: 3 }];
  data.intake = [{ id: "zero", day: startOfDay(date("2026-09-08")), proteinG: 0, waterFlOz: 0 }];
  assert.deepEqual(crewEvents(data, date("2026-09-14")), []);
});

test("daily events wait for a fixed local summary time and stay stable as now advances", () => {
  const data = emptyData();
  data.checkins = [checkin("first", "2026-09-08")];
  assert.equal(crewEvents(data, date("2026-09-08", 17)).length, 0);
  const first = crewEvents(data, date("2026-09-08", 19))[0];
  const later = crewEvents(data, date("2026-09-10", 22)).find((event) => event.key === first.key);
  assert.ok(later);
  assert.deepEqual(later, first);
  assert.equal(first.ts, date("2026-09-08", 18));
  assert.equal(first.sourceKind, "daily");
  assert.equal(first.sourceDay, startOfDay(date("2026-09-08")));
  assert.equal(first.sourceId, `daily-${startOfDay(date("2026-09-08"))}`);
});

test("backfilled daily symptoms use their selected date and avoid present-tense sleep claims", () => {
  const data = emptyData();
  data.effects = [{ id: "backfill", ts: date("2026-09-14"), checkinDay: startOfDay(date("2026-09-05")), effects: ["Nausea"], severity: 3 }];
  const event = crewEvents(data, date("2026-09-14"))[0];
  assert.equal(event.kind, "rough");
  assert.equal(event.ts, date("2026-09-05", 18));
  assert.match(event.detail!, /Sep 5, 2026/);
  assert.doesNotMatch(`${event.title} ${event.detail}`, /last night|today|yesterday/i);
  assert.equal(event.gentle, true);
});

test("rough takes priority over fine, a return, and new food noise on the same date", () => {
  const data = emptyData();
  data.checkins = [checkin("prior", "2026-09-01"), { ...noise("later", "2026-09-08", 3), sleep: 2 }];
  data.effects = [{ id: "fine", ts: date("2026-09-08", 8), effects: [FEELING_FINE], severity: 1 }];
  const events = crewEvents(data, date("2026-09-08"));
  const onDate = events.filter((event) => event.sourceDay === startOfDay(date("2026-09-08")));
  assert.equal(onDate.length, 1);
  assert.equal(onDate[0].kind, "rough");
  assert.match(onDate[0].detail!, /sleep rated 1–2\/5/);
  assert.equal(onDate[0].gentle, true);
});

test("only real explicit feeling-fine dates qualify, with contradictory entries disqualifying the date", () => {
  const data = emptyData();
  data.effects = [
    { id: "fine1", ts: date("2026-09-01", 9), effects: [FEELING_FINE], severity: 1 },
    { id: "fine2", ts: date("2026-09-08", 9), effects: [FEELING_FINE], severity: 1 },
    { id: "mild", ts: date("2026-09-08", 12), effects: ["Nausea"], severity: 1 },
    { id: "mixed", ts: date("2026-09-09", 12), effects: [FEELING_FINE, "Fatigue"], severity: 1 },
    { id: "fine3", ts: date("2026-09-10", 9), effects: [FEELING_FINE], severity: 1 },
    { id: "fine4", ts: date("2026-09-11", 9), effects: [FEELING_FINE], severity: 1 },
  ];
  const fine = crewEvents(data, date("2026-09-14")).filter((event) => event.kind === "fine");
  assert.equal(fine.length, 2);
  assert.deepEqual(fine.map((event) => event.sourceDay), [startOfDay(date("2026-09-10")), startOfDay(date("2026-09-01"))]);
  assert.equal(fine[0].ts, date("2026-09-10", 9));
  assert.equal(fine[0].sourceKind, "effect");
  assert.equal(fine[0].sourceId, "fine3");
});

test("return needs a prior real daily log and a gap of at least three calendar days", () => {
  const data = emptyData();
  data.checkins = [checkin("first", "2026-09-01"), checkin("two", "2026-09-03"), checkin("three", "2026-09-06")];
  const returns = crewEvents(data, date("2026-09-07")).filter((event) => event.kind === "return");
  assert.equal(returns.length, 1);
  assert.equal(returns[0].sourceDay, startOfDay(date("2026-09-06")));
  assert.match(returns[0].detail!, /3 calendar days apart/);
  assert.equal(returns[0].gentle, true);
});

test("initial daily and first food-noise readings are recognized without fanfare for every later entry", () => {
  const data = emptyData();
  data.checkins = [checkin("first", "2026-09-07"), noise("noise", "2026-09-08", 4), noise("later", "2026-09-09", 3)];
  const events = crewEvents(data, date("2026-09-10")).filter((event) => event.kind === "checkin");
  assert.equal(events.length, 2);
  assert.match(events[0].title, /first food-noise/i);
  assert.match(events[1].title, /first daily/i);
  data.checkins = [noise("only", "2026-09-08", 3)];
  assert.equal(crewEvents(data, date("2026-09-10")).filter((event) => event.kind === "checkin").length, 1);
});

test("weekly consistency counts distinct dates once and needs at least four of seven", () => {
  const data = emptyData();
  data.checkins = [checkin("a", "2026-09-07"), checkin("duplicate", "2026-09-07"), checkin("b", "2026-09-08"), checkin("c", "2026-09-09")];
  assert.equal(crewEvents(data, date("2026-09-13")).filter((event) => event.kind === "consistency").length, 0);
  data.checkins.push(checkin("d", "2026-09-10"));
  const event = crewEvents(data, date("2026-09-13")).find((item) => item.kind === "consistency")!;
  assert.ok(event);
  assert.equal(event.title, "4 of 7 days recorded");
  assert.equal(event.ts, date("2026-09-13", 18));
  assert.equal(event.sourceDay, startOfDay(date("2026-09-10")));
  assert.match(event.detail!, /Sep 7, 2026–Sep 13, 2026/);
});

test("rough daily context wins over a weekly consistency summary on that date", () => {
  const data = emptyData();
  data.checkins = [checkin("a", "2026-09-07"), checkin("b", "2026-09-08"), checkin("c", "2026-09-09"), checkin("d", "2026-09-13", 1)];
  const events = crewEvents(data, date("2026-09-13"));
  assert.equal(events.filter((event) => event.ts === date("2026-09-13", 18)).length, 1);
  assert.equal(events.find((event) => event.ts === date("2026-09-13", 18))?.kind, "rough");
});

test("food-noise weekly summaries require both coverage thresholds and preserve measured direction", () => {
  const data = emptyData();
  data.checkins = [
    noise("a", "2026-08-31", 2), noise("b", "2026-09-02", 2), noise("c", "2026-09-04", 2),
    noise("d", "2026-09-07", 4), noise("e", "2026-09-09", 4),
  ];
  assert.equal(crewEvents(data, date("2026-09-14")).filter((event) => event.kind === "foodNoise").length, 0);
  data.checkins.push(noise("f", "2026-09-11", 4));
  const event = crewEvents(data, date("2026-09-14")).find((item) => item.kind === "foodNoise")!;
  assert.ok(event);
  assert.equal(event.ts, date("2026-09-14", 18));
  assert.match(event.detail!, /2\.0\/5 from 3\/7 recorded days/);
  assert.match(event.detail!, /4\.0\/5 from 3\/7 recorded days/);
  assert.match(event.detail!, /Aug 31, 2026–Sep 6, 2026/);
  assert.match(event.detail!, /Sep 7, 2026–Sep 13, 2026/);
  assert.equal(event.sourceKind, "insights");
  assert.doesNotMatch(event.title, /better|improv|worse/i);
});

test("C25K events use only actual run/walk minutes and source timestamps, with no invented pace or week", () => {
  const data = emptyData();
  data.activities = [
    { id: "run", ts: date("2026-09-08", 8), type: "run", minutes: 12.5 },
    { id: "walk", ts: date("2026-09-08", 9), type: "walk", minutes: 10 },
    { id: "walk", ts: date("2026-09-08", 9), type: "walk", minutes: 10 },
    { id: "bike", ts: date("2026-09-08", 10), type: "ride", minutes: 100 },
    { id: "tiny", ts: date("2026-09-09", 8), type: "walk", minutes: 2 },
    { id: "future", ts: date("2026-09-15", 9), type: "run", minutes: 30 },
  ];
  const events = crewEvents(data, date("2026-09-14")).filter((event) => event.kind === "c25k");
  assert.equal(events.length, 1);
  assert.equal(events[0].title, "22.5 minutes of running and walking logged");
  assert.equal(events[0].ts, date("2026-09-08", 9));
  assert.equal(events[0].sourceKind, "activity");
  assert.equal(events[0].sourceId, "walk");
  assert.match(events[0].detail!, /^2 activities/);
  assert.doesNotMatch(`${events[0].title} ${events[0].detail}`, /week|pace|speed|rest|finish|faster/i);
});

test("callbacks retain the exact saved win and revisit it once 28 calendar days later", () => {
  const data = emptyData();
  data.wins = [{ id: "win", ts: date("2026-08-17", 9), text: "Walked to the park with my kid" }];
  assert.equal(crewEvents(data, date("2026-09-14", 17)).length, 0);
  const event = crewEvents(data, date("2026-09-14", 19))[0];
  assert.equal(event.kind, "callback");
  assert.equal(event.title, data.wins[0].text);
  assert.equal(event.ts, date("2026-09-14", 18));
  assert.equal(event.sourceId, "win");
  assert.equal(event.sourceKind, "win");
  assert.equal(event.sourceDay, startOfDay(data.wins[0].ts));
  assert.deepEqual(crewEvents(data, date("2026-09-15"))[0], event);
});

test("old and future records are not newly announced and all event timestamps are bounded", () => {
  const data = emptyData();
  data.checkins = [checkin("old", "2026-01-01"), checkin("future", "2026-09-15")];
  data.effects = [{ id: "future", ts: date("2026-09-14", 22), effects: ["Nausea"], severity: 3 }];
  assert.deepEqual(crewEvents(data, date("2026-09-14", 20)), []);
  data.checkins.push(checkin("recent", "2026-09-13"));
  const events = crewEvents(data, date("2026-09-14", 20));
  assert.ok(events.length > 0);
  assert.ok(events.every((event) => event.ts <= date("2026-09-14", 20) && event.ts >= startOfDay(date("2026-08-18"))));
  assert.deepEqual(crewEvents(data, Number.NaN), []);
});

test("summary and callback clocks remain at local 18:00 across spring and autumn DST", () => {
  for (const [winDay, callbackDay, logDay] of [["2026-02-10", "2026-03-10", "2026-03-08"], ["2026-10-06", "2026-11-03", "2026-11-01"]]) {
    const data = emptyData();
    data.wins = [{ id: "win", ts: date(winDay), text: "An actual saved win" }];
    data.checkins = [checkin("check", logDay)];
    const events = crewEvents(data, date(callbackDay));
    const callback = events.find((event) => event.kind === "callback")!;
    const daily = events.find((event) => event.kind === "checkin")!;
    assert.equal(callback.ts, date(callbackDay, 18));
    assert.equal(daily.ts, date(logDay, 18));
    assert.equal(new Date(callback.ts).getHours(), 18);
    assert.equal(new Date(daily.ts).getHours(), 18);
  }
});
