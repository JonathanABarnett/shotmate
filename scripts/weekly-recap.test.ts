import test from "node:test";
import assert from "node:assert/strict";
import { RECAP_WEEK_COUNT, recapWeekBounds, weeklyRecap } from "../src/lib/weeklyRecap";
import { emptyData } from "../src/lib/defaults";
import { startOfDay } from "../src/lib/dates";
import type { ActivityEntry } from "../src/types";

const at = (day: string, hour = 12) => new Date(`${day}T${String(hour).padStart(2, "0")}:00:00`).getTime();
const now = at("2026-09-16");
const activity = (id: string, day: string, type: ActivityEntry["type"], minutes: number): ActivityEntry => ({ id, ts: at(day), type, minutes });

test("weekly recap is available every day and uses the latest completed Monday–Sunday week", () => {
  const data = emptyData();
  for (const day of ["2026-09-14", "2026-09-15", "2026-09-16", "2026-09-17", "2026-09-18", "2026-09-19", "2026-09-20"]) {
    const recap = weeklyRecap(data, at(day, 20));
    assert.equal(recap.startDay, startOfDay(at("2026-09-07")));
    assert.equal(recap.endDay, startOfDay(at("2026-09-14")));
    assert.equal(recap.days.length, 7);
  }
  assert.equal(weeklyRecap(data, at("2026-09-13", 23)).endDay, startOfDay(at("2026-09-07")));
  assert.equal(weeklyRecap(data, at("2026-09-21", 0)).endDay, startOfDay(at("2026-09-21")));
});

test("eight-week navigation is bounded and each offset moves whole calendar weeks", () => {
  assert.equal(RECAP_WEEK_COUNT, 8);
  const latest = recapWeekBounds(now);
  const previous = recapWeekBounds(now, 1);
  assert.equal(previous.endDay, latest.startDay);
  assert.equal(recapWeekBounds(now, -1).weeksAgo, 0);
  assert.equal(recapWeekBounds(now, Number.NaN).weeksAgo, 0);
  assert.equal(recapWeekBounds(now, 100).weeksAgo, 7);
  assert.equal(recapWeekBounds(now, 1.9).weeksAgo, 1);
});

test("calendar weeks contain seven local dates across spring and autumn DST", () => {
  for (const [clock, first, last] of [["2026-03-09", "2026-03-02", "2026-03-08"], ["2026-11-02", "2026-10-26", "2026-11-01"]]) {
    const bounds = recapWeekBounds(at(clock));
    assert.equal(bounds.startDay, startOfDay(at(first)));
    assert.equal(bounds.days[6], startOfDay(at(last)));
    assert.equal(new Set(bounds.days).size, 7);
    assert.ok(bounds.days.every((day) => new Date(day).getHours() === 0));
    const data = emptyData();
    data.weights = bounds.days.map((day, index) => ({ id: `w-${index}`, ts: day + 10 * 3_600_000, lbs: 200 }));
    assert.equal(weeklyRecap(data, at(clock)).loggingDays, 7);
  }
});

test("weigh-ins count toward unique logging dates, independently of daily check-ins", () => {
  const data = emptyData();
  const bounds = recapWeekBounds(now);
  data.weights = bounds.days.map((day, index) => ({ id: `w-${index}`, ts: day + 8 * 3_600_000, lbs: 200 + index }));
  data.weights.push({ id: "extra", ts: data.weights[0].ts + 3_600_000, lbs: 201 });
  data.weights.push(data.weights[0]);
  data.activities = [activity("walk", "2026-09-07", "walk", 20)];
  const recap = weeklyRecap(data, now);
  assert.equal(recap.loggingDays, 7);
  assert.equal(recap.weightDays, 7);
  assert.equal(recap.checkinDays, 0);
  assert.match(recap.narrative, /7 of 7 days/);
  assert.match(recap.narrative, /weigh-ins on 7 dates/);
  assert.equal(recap.sources.filter((source) => source.kind === "weight").length, 8);
});

test("activity types retain their names and total actual minutes without duplicate-id inflation", () => {
  const data = emptyData();
  data.activities = [
    activity("run", "2026-09-07", "run", 20), activity("run2", "2026-09-07", "run", 10),
    activity("walk", "2026-09-08", "walk", 15), activity("ride", "2026-09-09", "ride", 30),
    activity("strength", "2026-09-10", "strength", 25), activity("other", "2026-09-11", "other", 5),
  ];
  data.activities.push(data.activities[0]);
  const recap = weeklyRecap(data, now);
  assert.equal(recap.activities.length, 6);
  assert.equal(recap.activeMinutes, 105);
  assert.equal(recap.activityGroups.find((group) => group.type === "run")?.count, 2);
  assert.match(recap.narrative, /2 runs, 1 walk, 1 ride, 1 strength session, and 1 other activity/);
  assert.match(recap.narrative, /105 minutes/);
  assert.doesNotMatch(recap.narrative, /6 walks/);
});

test("ratings merge duplicate dates and slots, then give recorded dates equal weight", () => {
  const data = emptyData();
  data.checkins = [
    { id: "a", day: startOfDay(at("2026-09-07")), sleep: 4, slots: { morning: { hunger: 1, energy: 3, foodNoise: 2 }, evening: { hunger: 5, foodNoise: 4 } } },
    { id: "duplicate-day", day: startOfDay(at("2026-09-07")), slots: { morning: { hunger: 5 } } },
    { id: "b", day: startOfDay(at("2026-09-08")), hunger: 1 },
  ];
  const recap = weeklyRecap(data, now);
  assert.equal(recap.checkinDays, 2);
  assert.equal(recap.loggingDays, 2);
  assert.deepEqual(recap.ratings.find((rating) => rating.key === "hunger"), { key: "hunger", label: "Hunger", average: 3, days: 2 });
  assert.equal(recap.ratings.find((rating) => rating.key === "foodNoise")?.average, 3);
  assert.equal(recap.ratings.find((rating) => rating.key === "foodNoise")?.days, 1);
  assert.equal(recap.ratings.find((rating) => rating.key === "sleep")?.days, 1);
  assert.equal(recap.sources.filter((source) => source.kind === "daily").length, 2);
});

test("ordinary activities never acquire inferred C25K weeks, outcomes, or continuous-run duration", () => {
  const data = emptyData();
  data.settings.c25kWeek = 5;
  data.settings.c25kFocus = "20-minute run";
  data.activities = [activity("run", "2026-09-07", "run", 20), activity("walk", "2026-09-08", "walk", 30)];
  const recap = weeklyRecap(data, now);
  assert.equal(recap.c25kSessions.length, 0);
  assert.equal(recap.c25kCompleted, 0);
  assert.equal(recap.longestRunMinutes, undefined);
  assert.doesNotMatch(recap.narrative, /C25K|week 5|continuous|nonstop/i);
});

test("explicit C25K metadata preserves historical week, adapted outcomes, and recorded intervals", () => {
  const data = emptyData();
  data.settings.c25kWeek = 6;
  data.activities = [
    { ...activity("a", "2026-09-07", "run", 30), c25k: { week: 5, session: 1, outcome: "completed", longestRunMinutes: 8, felt: 3 } },
    { ...activity("b", "2026-09-09", "walk", 20), c25k: { week: 5, session: 2, outcome: "adapted", longestRunMinutes: 5, intervals: "5 run / 2 walk" } },
  ];
  const recap = weeklyRecap(data, now);
  assert.equal(recap.c25kSessions.length, 2);
  assert.ok(recap.c25kSessions.every((entry) => entry.c25k?.week === 5));
  assert.equal(recap.c25kCompleted, 1);
  assert.equal(recap.c25kAdapted, 1);
  assert.equal(recap.longestRunMinutes, 8);
  assert.doesNotMatch(recap.narrative, /0 (?:completed|as planned)/);
  assert.match(recap.encouragement, /adapted session belongs/i);
  assert.equal(recap.sources.find((source) => source.kind === "activity" && source.item.id === "b")?.item.id, "b");
});

test("an adapted-only week is described without a zero-completion grade", () => {
  const data = emptyData();
  data.activities = [{ ...activity("adapted", "2026-09-09", "walk", 20), c25k: { week: 5, session: 2, outcome: "adapted" } }];
  const recap = weeklyRecap(data, now);
  assert.equal(recap.c25kSessions.length, 1);
  assert.equal(recap.c25kAdapted, 1);
  assert.match(recap.narrative, /adapted/);
  assert.doesNotMatch(recap.narrative, /0 (?:completed|as planned)|failed|incomplete/);
});

test("invalid, removed, or incompatible C25K metadata makes no session claims", () => {
  const data = emptyData();
  data.activities = [
    { ...activity("removed", "2026-09-07", "run", 30), c25k: null },
    { ...activity("invalid", "2026-09-08", "run", 20), c25k: { week: 5, outcome: "completed", longestRunMinutes: 25 } },
    { ...activity("ride", "2026-09-09", "ride", 30), c25k: { week: 5, outcome: "completed" } },
    { ...activity("bad-session", "2026-09-10", "run", 30), c25k: { week: 5, session: 4, outcome: "completed" } },
  ];
  const recap = weeklyRecap(data, now);
  assert.equal(recap.c25kSessions.length, 0);
  assert.equal(recap.longestRunMinutes, undefined);
  assert.equal(recap.activeMinutes, 110);
});

test("empty or invalid logs stay sparse; missing days never imply rest or feeling fine", () => {
  const data = emptyData();
  data.checkins = [{ id: "blank", day: startOfDay(at("2026-09-07")), note: " " }];
  data.intake = [{ id: "empty", day: startOfDay(at("2026-09-08")), proteinG: 0, waterFlOz: 0 }];
  data.effects = [{ id: "empty", ts: at("2026-09-09"), effects: [" "], severity: 1 }];
  data.activities = [activity("zero", "2026-09-10", "walk", 0)];
  const recap = weeklyRecap(data, now);
  assert.equal(recap.loggingDays, 0);
  assert.equal(recap.feelingFineDays, 0);
  assert.equal(recap.symptomDays, 0);
  assert.ok(recap.ratings.every((rating) => rating.average == null && rating.days === 0));
  assert.match(recap.narrative, /No records are saved/);
  assert.doesNotMatch(recap.narrative, /rest|quiet week|still moving|feeling fine|lost weight/i);
});

test("feeling fine needs explicit records and no contradictory symptoms on the same date", () => {
  const data = emptyData();
  data.effects = [
    { id: "fine1", ts: at("2026-09-07"), effects: ["Feeling fine"], severity: 1 },
    { id: "fine2", ts: at("2026-09-08"), effects: ["Feeling fine"], severity: 1 },
    { id: "rough", ts: at("2026-09-08", 18), effects: ["Nausea"], severity: 3 },
  ];
  const recap = weeklyRecap(data, now);
  assert.equal(recap.symptomDays, 2);
  assert.equal(recap.feelingFineDays, 1);
  assert.equal(recap.loggingDays, 2);
});

test("current-week and future entries do not leak into the completed recap", () => {
  const data = emptyData();
  data.activities = [activity("in", "2026-09-13", "run", 20), activity("current", "2026-09-14", "run", 30), activity("future", "2026-09-18", "run", 40)];
  data.weights = [{ id: "current-weight", ts: at("2026-09-14"), lbs: 190 }];
  data.wins = [{ id: "future-win", ts: at("2026-09-18"), text: "Future win" }];
  data.checkins = [{ id: "current-checkin", day: startOfDay(at("2026-09-14")), sleep: 4 }];
  const recap = weeklyRecap(data, now);
  assert.equal(recap.activities.length, 1);
  assert.equal(recap.activeMinutes, 20);
  assert.equal(recap.weightDays, 0);
  assert.equal(recap.checkinDays, 0);
  assert.equal(recap.win, undefined);
  assert.ok(recap.sources.every((source) => source.item.ts >= recap.startDay && source.item.ts < recap.endDay));
});

test("backfilled daily symptoms belong to their chosen week and remain source-linked", () => {
  const data = emptyData();
  const day = startOfDay(at("2026-09-08"));
  data.effects = [{ id: "backfill", ts: now, checkinDay: day, effects: ["Feeling fine"], severity: 1 }];
  const recap = weeklyRecap(data, now);
  assert.equal(recap.loggingDays, 1);
  assert.equal(recap.feelingFineDays, 1);
  assert.equal(recap.dailyDays[0], day);
  const source = recap.sources.find((entry) => entry.kind === "daily");
  assert.equal(source?.item.id, `daily-${day}`);
});

test("a non-scale win stays visible and source-linked without weigh-ins or weight loss", () => {
  const data = emptyData();
  data.wins = [{ id: "win", ts: at("2026-09-10"), text: "I showed up even though week 5 felt daunting" }];
  const recap = weeklyRecap(data, now);
  assert.equal(recap.win, data.wins[0]);
  assert.equal(recap.loggingDays, 1);
  assert.equal(recap.weightDays, 0);
  assert.match(recap.narrative, /non-scale win/);
  assert.equal(recap.sources.find((source) => source.kind === "win")?.item.id, "win");
});

test("source dates across log types are counted once, and explicit zero calories remain a record", () => {
  const data = emptyData();
  const day = startOfDay(at("2026-09-07"));
  data.weights = [{ id: "weight", ts: at("2026-09-07", 8), lbs: 200 }];
  data.shots = [{ id: "shot", ts: at("2026-09-07", 9), doseMg: 2.5, site: "ab-l" }];
  data.intake = [{ id: "zero-cal", day, proteinG: 0, waterFlOz: 0, kcal: 0 }];
  data.checkins = [{ id: "note", day, note: "A note about the day" }];
  const copy = structuredClone(data);
  const recap = weeklyRecap(data, now);
  assert.equal(recap.loggingDays, 1);
  assert.equal(recap.dailyDays.length, 1);
  assert.equal(recap.sources.length, 3);
  assert.deepEqual(data, copy);
});
