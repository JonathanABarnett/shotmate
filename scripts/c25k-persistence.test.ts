import test from "node:test";
import assert from "node:assert/strict";
import type { ActivityEntry, AppData, C25kSession } from "../src/types";
import { emptyData } from "../src/lib/defaults";
import { buildEntries, entrySummary } from "../src/lib/entries";
import { activityDedupeKey } from "../src/lib/activity";
import { parseMmrCsv } from "../src/lib/mmrImport";
import { reducer } from "../src/store/reducer";
import { loadStoredData, saveStoredData } from "../src/store/persistence";
import { parseBackupFile } from "../src/store/backup";
import { mergeSnapshots } from "../src/sync/merge";

const ts = new Date(2026, 8, 13, 9).getTime();
const session: C25kSession = { week: 5, session: 3, outcome: "adapted", longestRunMinutes: 12, felt: 2, intervals: "12 run / 2 walk / 6 run" };
const activity = (patch: Partial<ActivityEntry> = {}): ActivityEntry => ({ id: "shared", ts, type: "run", minutes: 30, ...patch });
const snapshot = (activities: ActivityEntry[]): AppData => ({ ...emptyData(), onboarded: true, activities });

test("C25K notes and explicit removal survive localStorage save and reload", () => {
  const descriptors = new Map(["window", "localStorage"].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const storage = new Map<string, string>();
  Object.defineProperty(globalThis, "window", { configurable: true, value: { location: { search: "" } } });
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  } });
  try {
    const data = snapshot([activity({ c25k: session }), activity({ id: "removed", c25k: null }), activity({ id: "legacy" })]);
    saveStoredData(data);
    assert.deepEqual(loadStoredData().activities, data.activities);
  } finally {
    for (const [key, descriptor] of descriptors) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});

test("JSON backup restore preserves nested C25K fields and legacy activities", async () => {
  const data = snapshot([activity({ c25k: session }), activity({ id: "removed", c25k: null }), activity({ id: "legacy" })]);
  const restored = await parseBackupFile(new File([JSON.stringify(data)], "backup.json", { type: "application/json" }));
  assert.ok(restored);
  assert.deepEqual(restored.activities, data.activities);
});

test("activity upsert preserves a supplied annotation through ordinary edits and supports explicit removal", () => {
  const original = activity({ c25k: session, imported: true });
  const added = reducer(emptyData(), { type: "upsert", collection: "activities", item: original });
  const edited = reducer(added, { type: "upsert", collection: "activities", item: { ...original, note: "A later note", distanceMi: 2.1 } });
  assert.equal(edited.activities.length, 1);
  assert.deepEqual(edited.activities[0].c25k, session);
  assert.equal(edited.activities[0].imported, true);
  const removed = reducer(edited, { type: "upsert", collection: "activities", item: { ...edited.activities[0], c25k: null } });
  assert.equal(removed.activities[0].c25k, null);
  assert.deepEqual(added.activities[0], original);
});

test("legacy account copies inherit only compatible local C25K notes while account activity fields win", () => {
  const remote = activity({ note: "Account note", distanceMi: 3, minutes: 25, ts: ts + 1000 });
  const local = activity({ c25k: session, note: "Local note", distanceMi: 2 });
  const merged = mergeSnapshots(snapshot([remote]), snapshot([local]));
  assert.deepEqual(merged.activities, [{ ...remote, c25k: session }]);
  assert.equal(remote.c25k, undefined);
  assert.deepEqual(mergeSnapshots(merged, snapshot([local])).activities, merged.activities);
});

test("explicit account removals and annotations take precedence over local C25K fields", () => {
  const current: C25kSession = { week: 6, session: 1, outcome: "completed", longestRunMinutes: 15 };
  for (const accountC25k of [null, current]) {
    for (const localC25k of [null, session]) {
      const remote = activity({ c25k: accountC25k });
      assert.deepEqual(mergeSnapshots(snapshot([remote]), snapshot([activity({ c25k: localC25k })])).activities, [remote]);
    }
  }
});

test("a local removal flows into an undefined account annotation without reviving an old tag", () => {
  const merged = mergeSnapshots(snapshot([activity()]), snapshot([activity({ c25k: null })]));
  assert.equal(merged.activities[0].c25k, null);
  assert.equal(mergeSnapshots(merged, snapshot([activity({ c25k: session })])).activities[0].c25k, null);
});

test("local C25K fallback is rejected when account type, duration, or the annotation is incompatible", () => {
  for (const remote of [activity({ type: "ride" }), activity({ minutes: 10 }), activity({ minutes: 0 })]) {
    assert.deepEqual(mergeSnapshots(snapshot([remote]), snapshot([activity({ c25k: session })])).activities, [remote]);
  }
  const invalid = { ...session, week: 0 };
  assert.equal(mergeSnapshots(snapshot([activity()]), snapshot([activity({ c25k: invalid })])).activities[0].c25k, undefined);
});

test("local-only activities retain metadata while sample and un-onboarded snapshots contribute nothing", () => {
  const remote = snapshot([activity()]);
  const local = snapshot([activity({ c25k: session }), activity({ id: "local-only", c25k: session })]);
  assert.deepEqual(mergeSnapshots(remote, local).activities[1], local.activities[1]);
  for (const excluded of [{ ...local, sample: true }, { ...local, onboarded: false }]) {
    assert.deepEqual(mergeSnapshots(remote, excluded).activities, remote.activities);
  }
});

test("history exposes saved C25K context without calling the full workout a continuous run", () => {
  const data = snapshot([activity({ c25k: session, imported: true, distanceMi: 2, note: "Glad I returned" })]);
  const [entry] = buildEntries(data);
  const summary = entrySummary(entry, "lbs");
  assert.match(summary.title, /C25K week 5/);
  assert.match(summary.sub, /30 min/);
  assert.match(summary.sub, /session 3/);
  assert.match(summary.sub, /adapted/);
  assert.match(summary.sub, /longest run 12 min/);
  assert.match(summary.sub, /felt 2\/5/);
  assert.match(summary.sub, /12 run \/ 2 walk \/ 6 run/);
  assert.match(summary.sub, /from MapMyRun/);
  assert.match(summary.sub, /Glad I returned/);
  assert.doesNotMatch(summary.sub, /longest run 30|nonstop/);
});

test("untagged, removed, and incompatible activity annotations do not produce C25K history claims", () => {
  for (const item of [activity(), activity({ c25k: null }), activity({ c25k: session, type: "strength" }), activity({ c25k: session, minutes: 10 })]) {
    const summary = entrySummary({ kind: "activity", item }, "lbs");
    assert.doesNotMatch(`${summary.title} ${summary.sub}`, /C25K|session 3|adapted|longest run/);
  }
});

test("unchanged MapMyRun re-import identity leaves annotated entries in place and does not infer new tags", () => {
  const csv = "Workout Date,Activity Type,Workout Time (seconds),Distance (mi)\n2026-09-13T09:00:00,Run,1800,2";
  const parsed = parseMmrCsv(csv)!;
  assert.equal(parsed.entries.length, 1);
  assert.equal(parsed.entries[0].c25k, undefined);
  const tagged = { ...parsed.entries[0], c25k: session };
  assert.equal(activityDedupeKey(tagged), activityDedupeKey(parsed.entries[0]));
  const known = new Set([activityDedupeKey(tagged)]);
  const fresh = parsed.entries.filter((entry) => !known.has(activityDedupeKey(entry)));
  const next = reducer(snapshot([tagged]), { type: "addActivities", items: fresh });
  assert.deepEqual(next.activities, [tagged]);
});
