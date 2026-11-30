import test from "node:test";
import assert from "node:assert/strict";
import type { ActivityEntry, AppData } from "../src/types";
import { emptyData } from "../src/lib/defaults";
import { idleHomeCards } from "../src/lib/homeCards";
import { topNudge } from "../src/lib/nudges";

const DAY = 86_400_000;
const NOW = new Date("2026-11-30T12:00:00").getTime();
const daysAgo = (days: number) => NOW - days * DAY;
const dayStart = (days: number) => new Date(daysAgo(days)).setHours(0, 0, 0, 0);

/** Someone who has weighed in every morning for `days` days and logs nothing else. */
function weighingDaily(days = 60, lastDaysAgo = 0): AppData {
  const data = emptyData();
  data.onboarded = true;
  for (let d = days; d >= lastDaysAgo; d--) data.weights.push({ id: `w${d}`, ts: daysAgo(d), lbs: 200 });
  return data;
}

const run = (days: number, c25k?: ActivityEntry["c25k"]): ActivityEntry => ({ id: `a${days}`, ts: daysAgo(days), type: "run", minutes: 30, c25k });

test("logging cards nobody has ever fed go idle three weeks after the first entry", () => {
  assert.deepEqual(idleHomeCards(weighingDaily(), NOW), ["checkin", "intake", "c25k"]);
  assert.deepEqual(idleHomeCards(weighingDaily(10), NOW), [], "a new user gets three weeks first");
});

test("a card fed in the last three weeks stays", () => {
  const data = weighingDaily();
  data.checkins.push({ id: "c", day: dayStart(5), sleep: 4 });
  data.intake.push({ id: "i", day: dayStart(22), proteinG: 0, waterFlOz: 0, kcal: 1800 });
  data.activities.push(run(10, { week: 9, outcome: "completed" }));
  assert.deepEqual(idleHomeCards(data, NOW), ["intake"]);
});

test("an ordinary run doesn't feed the C25K card", () => {
  const data = weighingDaily();
  data.activities.push(run(2));
  assert.ok(idleHomeCards(data, NOW).includes("c25k"));
});

test("cards already off Home aren't offered", () => {
  const data = weighingDaily();
  data.settings.hiddenHomeCards = ["checkin"];
  data.settings.crewC25k = false;
  assert.deepEqual(idleHomeCards(data, NOW), ["intake"]);
});

test("nothing is offered to someone returning from a break, on sample data, or before onboarding", () => {
  assert.deepEqual(idleHomeCards(weighingDaily(60, 10), NOW), []);
  assert.deepEqual(idleHomeCards({ ...weighingDaily(), sample: true }, NOW), []);
  assert.deepEqual(idleHomeCards({ ...weighingDaily(), onboarded: false }, NOW), []);
});

test("the nudge names the idle cards and outranks the weekly tape reminder", () => {
  const data = weighingDaily();
  data.measures.push({ id: "m", ts: daysAgo(9), valuesIn: { chest: 43 } });
  const nudge = topNudge(data, false, NOW)!;
  assert.equal(nudge.key, "idle");
  assert.equal(nudge.text, "Daily check-in, Today's fuel and Your C25K chapter have sat idle on Home for weeks. Tuck them away?");

  data.settings.hiddenHomeCards = ["checkin", "c25k"];
  assert.equal(topNudge(data, false, NOW)!.text, "Today's fuel has sat idle on Home for weeks. Tuck it away?");

  data.settings.hiddenHomeCards = ["checkin", "c25k", "intake"];
  assert.equal(topNudge(data, false, NOW)!.key, "tape");
});
