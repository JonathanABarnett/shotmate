import test from "node:test";
import assert from "node:assert/strict";
import { achievements } from "../src/lib/achievements";
import { DAY } from "../src/lib/dates";
import { emptyData } from "../src/lib/defaults";
import { weightReply } from "../src/lib/logReplies";
import { crossedMilestone, MILESTONE_KEYS, milestoneStops } from "../src/lib/milestones";
import { scaleSighting } from "../src/lib/sightings";
import type { AppData } from "../src/types";

const NOW = new Date("2026-12-02T12:00:00").getTime();

/** Weigh-ins on consecutive days ending at NOW, oldest first, from a 222 lb start. */
function journey(recentLbs: number[]): AppData {
  const data = emptyData();
  data.onboarded = true;
  data.settings.startLbs = 222;
  data.weights = recentLbs.map((lbs, i) => ({ id: `w${i}`, ts: NOW - (recentLbs.length - 1 - i) * DAY, lbs }));
  return data;
}

/** The week that prompted this: 26 lbs down on the scale, 24.1 on the 7-day average. */
const scaleAhead = () => journey([199, 197.4, 197.6, 199, 197.4, 198.6, 196]);

test("every five pounds to 100 and every five percent to 30 is a milestone stop", () => {
  const keys = new Set(milestoneStops(scaleAhead()).map((stop) => stop.key));
  for (let lbs = 5; lbs <= 100; lbs += 5) assert.ok(keys.has(`lbs-${lbs}`), `missing lbs-${lbs}`);
  for (let pct = 5; pct <= 30; pct += 5) assert.ok(keys.has(`pct-${pct}`), `missing pct-${pct}`);
  assert.ok([...keys].every((key) => MILESTONE_KEYS.has(key)));
});

test("a reading past a mark is rewarded as a sighting while the average still trails", () => {
  const data = scaleAhead();
  data.seenAchievements = ["lbs-5", "lbs-10", "pct-5", "lbs-15", "lbs-20", "pct-10"];
  assert.equal(crossedMilestone(data, NOW), undefined);
  const sighting = scaleSighting(data, NOW)!;
  assert.equal(sighting.title, "25 lbs down on the scale!");
  assert.equal(sighting.entryId, "w6");
  assert.deepEqual(sighting.keys, ["sight:lbs-25"]);
  assert.match(sighting.sub, /^196 lbs today — .*average is 0\.9 lbs behind/);
});

test("a sighting is shown once, and never for sample or pre-onboarding data", () => {
  const data = scaleAhead();
  data.seenAchievements = [...scaleSighting(data, NOW)!.keys];
  assert.equal(scaleSighting(data, NOW), undefined);
  assert.equal(scaleSighting({ ...scaleAhead(), sample: true }, NOW), undefined);
  assert.equal(scaleSighting({ ...scaleAhead(), onboarded: false }, NOW), undefined);
});

test("once the average crosses, the official celebration replaces the sighting", () => {
  const data = journey([197.4, 197, 196.8, 196.6, 196.4, 196.2, 196]);
  data.seenAchievements = ["lbs-5", "lbs-10", "pct-5", "lbs-15", "lbs-20", "pct-10"];
  assert.equal(crossedMilestone(data, NOW)?.key, "lbs-25");
  assert.equal(scaleSighting(data, NOW), undefined);
});

test("only the first reading past a mark counts, and only while it is fresh", () => {
  const repeat = scaleAhead();
  repeat.weights.unshift({ id: "old-dip", ts: NOW - 30 * DAY, lbs: 196.5 });
  assert.equal(scaleSighting(repeat, NOW), undefined);
  // a dip eight days back that the following week never confirmed is old news
  assert.equal(scaleSighting(journey([196, 199, 199, 199, 199, 199, 199, 199, 199]), NOW), undefined);
});

test("one reading that clears two marks shows the furthest and settles both", () => {
  const data = journey([199, 197.4, 197.6, 199, 197.4, 198.6, 193]);
  data.settings.goalLbs = 165;
  const sighting = scaleSighting(data, NOW)!;
  assert.equal(sighting.title, "Halfway there on the scale!");
  assert.deepEqual(sighting.keys, ["sight:lbs-25", "sight:goal-half"]);
});

test("the weigh-in toast names the mark the reading just touched", () => {
  const data = scaleAhead();
  const entry = data.weights.pop()!;
  entry.ts = Date.now();
  data.weights.forEach((w, i) => (w.ts = entry.ts - (6 - i) * DAY));
  assert.equal(weightReply(data, entry), "🎯 25 lbs down on the scale! First time you've seen it.");
  assert.match(weightReply(data, { ...entry, lbs: 197.2 }), /^New low/);
});

test("the badge wall carries every rung earned plus only the next one", () => {
  const keys = achievements(scaleAhead(), NOW).filter((a) => /^(lbs|pct)-/.test(a.key));
  assert.deepEqual(keys.filter((a) => a.earned).map((a) => a.key), ["pct-5", "pct-10", "lbs-5", "lbs-10", "lbs-15", "lbs-20"]);
  assert.deepEqual(keys.filter((a) => !a.earned).map((a) => a.key), ["pct-15", "lbs-25"]);
});
