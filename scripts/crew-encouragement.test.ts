import test from "node:test";
import assert from "node:assert/strict";
import { emptyData } from "../src/lib/defaults";
import { CREW } from "../src/lib/crew/cast";
import { buildEncouragementPool, encouragementEvidence, takeEncouragement } from "../src/lib/crew/encouragement";
import { startOfDay } from "../src/lib/dates";

const at = (day: number, hour = 12) => new Date(2026, 8, day, hour).getTime();
const now = at(13, 23);
const allText = (data: ReturnType<typeof emptyData>) => ["hype", "gentle"].flatMap((mode) =>
  buildEncouragementPool(data, mode as "hype" | "gentle", now).map((reply) => `${reply.context} ${reply.text}`)).join(" ");

test("default encouragement addresses the confirmed week5 hurdle without claiming completion", () => {
  const data = emptyData();
  const text = allText(data);
  assert.match(text, /[Ww]eek 5/);
  assert.match(text, /20-minute run/);
  assert.match(text, /sticking point before/);
  assert.doesNotMatch(text, /you will finish|you'll finish|guaranteed|push through|20 minutes completed/i);
  assert.ok(buildEncouragementPool(data, "hype", now).every((reply) => !reply.evidence));
});

test("advanced, paused, completed and disabled program contexts never retain the week5 hurdle", () => {
  const data = emptyData();
  data.settings.c25kWeek = 6;
  assert.match(allText(data), /[Ww]eek 6/);
  assert.doesNotMatch(allText(data), /[Ww]eek 5|20-minute run|sticking point before/);
  data.settings.c25kWeek = 16;
  assert.match(allText(data), /[Ww]eek 16/);
  data.settings.c25kWeek = 5;
  for (const status of ["paused", "complete"] as const) {
    data.settings.c25kStatus = status;
    assert.doesNotMatch(allText(data), /[Ww]eek 5|20-minute run|sticking point before/);
    assert.match(allText(data), status === "paused" ? /pause/i : /complete/i);
  }
  data.settings.crewC25k = false;
  assert.doesNotMatch(allText(data), /C25K|[Ww]eek 5|20-minute run/);
});

test("encouragement follows the latest C25K session when there is no manual week override", () => {
  const data = emptyData();
  data.activities = [
    { id: 'week-five', ts: at(10), type: 'run', minutes: 30, c25k: { week: 5, session: 3, outcome: 'completed' } },
    { id: 'week-six', ts: at(13), type: 'run', minutes: 30, c25k: { week: 6, session: 1, outcome: 'completed' } },
  ];
  assert.match(allText(data), /[Ww]eek 6/);
  assert.doesNotMatch(allText(data), /[Ww]eek 5|20-minute run|sticking point before/);
});

test("a custom program focus replaces the default hurdle copy", () => {
  const data = emptyData();
  data.settings.c25kFocus = "three comfortable intervals";
  assert.match(allText(data), /three comfortable intervals/);
  assert.doesNotMatch(allText(data), /20-minute run/);
});

test("request decks use every available response before repeating and avoid a boundary repeat", () => {
  const pool = buildEncouragementPool(emptyData(), "hype", now);
  assert.ok(pool.length >= 12);
  const used: string[] = [];
  let seenKeys: string[] = [];
  let lastKey: string | undefined;
  for (let i = 0; i < pool.length; i++) {
    const next = takeEncouragement(pool, seenKeys, lastKey);
    assert.ok(next.reply);
    assert.ok(!used.includes(next.reply.key));
    used.push(next.reply.key);
    seenKeys = next.seenKeys;
    lastKey = next.reply.key;
  }
  assert.equal(new Set(used).size, pool.length);
  const nextRound = takeEncouragement(pool, seenKeys, lastKey);
  assert.notEqual(nextRound.reply!.key, lastKey);
  assert.equal(nextRound.seenKeys.length, 1);
});

test("favorites lead requests, muted voices stay excluded, and all-muted has no invented speaker", () => {
  const data = emptyData();
  data.settings.crewFavoriteIds = ["priya"];
  assert.equal(takeEncouragement(buildEncouragementPool(data, "hype", now), []).reply!.member.id, "priya");
  data.settings.crewMutedIds = ["priya", "dana"];
  assert.ok(buildEncouragementPool(data, "hype", now).every((reply) => !["priya", "dana"].includes(reply.member.id)));
  data.settings.crewMutedIds = CREW.map((member) => member.id);
  for (const mode of ["hype", "gentle", "progress"] as const) assert.deepEqual(buildEncouragementPool(data, mode, now), []);
  assert.deepEqual(takeEncouragement([], ["old-key"]), { seenKeys: [] });
});

test("workout duration never becomes continuous running, while a valid explicit interval has its own source", () => {
  const data = emptyData();
  data.activities = [
    { id: "legacy-long", ts: at(10), type: "run", minutes: 35 },
    { id: "explicit", ts: at(11), type: "walk", minutes: 25, c25k: { week: 5, outcome: "adapted", longestRunMinutes: 8 } },
    { id: "impossible", ts: at(12), type: "run", minutes: 10, c25k: { week: 5, outcome: "completed", longestRunMinutes: 20 } },
    { id: "future", ts: at(14), type: "run", minutes: 40, c25k: { week: 5, outcome: "completed", longestRunMinutes: 30 } },
  ];
  const evidence = encouragementEvidence(data, now);
  const continuous = evidence.find((entry) => entry.key.startsWith("continuous:"));
  assert.equal(continuous?.sourceId, "explicit");
  assert.match(continuous!.title, /^8 minutes/);
  assert.equal(continuous!.sourceKind, "activity");
  const sessions = evidence.find((entry) => entry.key.startsWith("c25k:"));
  assert.match(sessions!.title, /^1 C25K session/);
  data.activities = [data.activities[0]];
  assert.ok(encouragementEvidence(data, now).every((entry) => !entry.key.startsWith("continuous:")));
});

test("daily progress counts unique meaningful local dates across sources and skips future or empty rows", () => {
  const data = emptyData();
  data.checkins = [
    { id: "a", day: startOfDay(at(10)), slots: { morning: { energy: 3 } } },
    { id: "b", day: startOfDay(at(10)), note: "Same day" },
    { id: "blank", day: startOfDay(at(11)), note: " " },
    { id: "future", day: startOfDay(at(14)), sleep: 4 },
  ];
  data.intake = [
    { id: "same-day", day: startOfDay(at(10)), kcal: 1700, proteinG: 80, waterFlOz: 64 },
    { id: "fuel-only", day: startOfDay(at(12)), kcal: 0, proteinG: 0, waterFlOz: 0 },
    { id: "empty-fuel", day: startOfDay(at(11)), proteinG: 0, waterFlOz: 0 },
  ];
  data.effects = [{ id: "same-day-feeling", ts: at(12), checkinDay: startOfDay(at(12)), effects: ["Feeling fine"], severity: 1 }];
  const daily = encouragementEvidence(data, now).find((entry) => entry.sourceKind === "daily");
  assert.match(daily!.title, /^2 distinct days/);
  assert.equal(daily!.sourceDay, startOfDay(at(12)));
});

test("progress deduplicates sessions, preserves adapted outcomes and links real saved wins", () => {
  const data = emptyData();
  const activity = { id: "one", ts: at(11), type: "run" as const, minutes: 20, c25k: { week: 5, outcome: "adapted" as const } };
  data.activities = [activity, activity, { id: "two", ts: at(12), type: "walk", minutes: 15 }];
  data.wins = [{ id: "win", ts: at(10), text: "Kept my promise to myself" }, { id: "future-win", ts: at(14), text: "Future" }];
  const evidence = encouragementEvidence(data, now);
  assert.match(evidence.find((entry) => entry.key.startsWith("moves:"))!.title, /^1 run and 1 walk/);
  assert.match(evidence.find((entry) => entry.key.startsWith("moves:"))!.detail, /^35 total/);
  assert.match(evidence.find((entry) => entry.key.startsWith("c25k:"))!.detail, /^1 adapted/);
  assert.doesNotMatch(evidence.find((entry) => entry.key.startsWith("c25k:"))!.detail, /0 as planned|completed/);
  assert.equal(evidence.find((entry) => entry.sourceKind === "win")!.sourceId, "win");
  data.settings.crewC25k = false;
  assert.ok(encouragementEvidence(data, now).every((entry) => !/C25K/.test(entry.title)));
});

test("an empty progress request stays supportive without awarding an achievement", () => {
  const data = emptyData();
  const pool = buildEncouragementPool(data, "progress", now);
  assert.ok(pool.length);
  assert.ok(pool.every((reply) => !reply.evidence && /No daily logs/.test(reply.context!)));
  assert.doesNotMatch(pool.map((reply) => reply.text).join(" "), /record|completed|longest|minutes|earned/i);
});

test("weigh-ins alone support progress from distinct valid dates and retain their source", () => {
  const data = emptyData();
  data.weights = [
    { id: "first", ts: at(10, 7), lbs: 210 }, { id: "second", ts: at(10, 12), lbs: 211 },
    { id: "latest", ts: at(12), lbs: 212 }, { id: "invalid", ts: at(11), lbs: 0 },
    { id: "nan", ts: at(11), lbs: NaN }, { id: "future", ts: at(14), lbs: 200 },
  ];
  const pool = buildEncouragementPool(data, "progress", now);
  assert.ok(pool.every((reply) => reply.evidence?.sourceKind === "weight"));
  assert.match(pool[0].evidence!.title, /^2 distinct days with weigh-ins/);
  assert.equal(pool[0].evidence!.sourceId, "latest");
  assert.doesNotMatch(pool.map((reply) => `${reply.text} ${reply.context} ${reply.evidence?.detail}`).join(" "), /lost|loss|No daily logs|consecutive/);
});

test("an explicit20-minute interval updates week5 encouragement without assuming an ordinary workout did so", () => {
  const data = emptyData();
  data.activities = [{ id: "ordinary", ts: at(10), type: "run", minutes: 35 }];
  assert.doesNotMatch(allText(data), /explicitly recorded at least 20|milestone recorded/i);
  data.activities.push({ id: "achieved", ts: at(12), type: "run", minutes: 30, c25k: { week: 5, outcome: "completed", longestRunMinutes: 20 } });
  assert.match(allText(data), /explicitly recorded at least 20/);
  assert.doesNotMatch(allText(data), /sticking point before|with that .* ahead|familiar week 5 hurdle/);
  assert.ok(buildEncouragementPool(data, "hype", now).every((reply) => reply.evidence?.sourceId === "achieved"));
  data.settings.c25kFocus = "three comfortable intervals";
  assert.match(allText(data), /“three comfortable intervals”/);
  assert.doesNotMatch(allText(data), /20-minute run|at least 20/);
  data.settings.c25kStatus = "paused";
  assert.doesNotMatch(allText(data), /at least 20|[Ww]eek 5/);
});
