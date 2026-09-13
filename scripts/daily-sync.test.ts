import test from "node:test";
import assert from "node:assert/strict";
import type { AppData, EffectEntry, Severity } from "../src/types";
import { emptyData } from "../src/lib/defaults";
import { buildEntries } from "../src/lib/entries";
import { reducer } from "../src/store/reducer";
import { mergeSnapshots } from "../src/sync/merge";

const day = new Date(2025, 2, 9).getTime();
const nextDay = new Date(2025, 2, 10).getTime();
const summary = (id: string, effects: string[], severity: Severity = 1, note?: string): EffectEntry =>
  ({ id, ts: day, checkinDay: day, effects, severity, note });
const snapshot = (effects: EffectEntry[]): AppData => ({ ...emptyData(), onboarded: true, effects });

test("conflicting cross-device summaries preserve symptoms in one editable daily row", () => {
  const remote = snapshot([summary("remote", ["Feeling fine"], 3)]);
  const local = snapshot([summary("local", ["Nausea"], 2)]);
  const merged = mergeSnapshots(remote, local);
  assert.equal(merged.effects.length, 1);
  assert.deepEqual(merged.effects[0].effects, ["Nausea"]);
  assert.equal(merged.effects[0].severity, 2); // A symptom-free rating cannot raise symptom severity.
  assert.equal(merged.effects[0].id, "remote");
  assert.equal(merged.effects[0].checkinDay, day);
  assert.equal(merged.effects[0].ts, remote.effects[0].ts);
  const entries = buildEntries(merged);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].kind, "daily");
  const afterEdit = reducer(merged, {
    type: "saveDailyLog", checkin: { id: "checkin", day, note: "A note added later" }, effect: merged.effects[0],
  });
  assert.deepEqual(afterEdit.effects[0].effects, ["Nausea"]);
  assert.deepEqual(remote.effects[0].effects, ["Feeling fine"]); // Inputs were not mutated.
});

test("same-id daily copies merge distinct symptoms and keep maximum symptom severity", () => {
  const remote = snapshot([summary("shared", ["Nausea", "Fatigue"], 1)]);
  const local = snapshot([summary("shared", ["Feeling fine", "Fatigue", "Headache"], 3)]);
  const merged = mergeSnapshots(remote, local);
  assert.equal(merged.effects.length, 1);
  assert.deepEqual(merged.effects[0].effects, ["Nausea", "Fatigue", "Headache"]);
  assert.equal(merged.effects[0].severity, 3);
  assert.equal(merged.effects[0].id, "shared");
});

test("duplicate summaries and duplicate note lines remain stable across repeated merges", () => {
  const remote = snapshot([summary("remote", ["Nausea"], 2, "  After lunch  \n Rest helped ")]);
  const local = snapshot([summary("local", ["Nausea"], 1, "Rest helped\r\n \nEvening was quiet")]);
  const first = mergeSnapshots(remote, local);
  assert.equal(first.effects[0].note, "After lunch\nRest helped\nEvening was quiet");
  const second = mergeSnapshots(first, local);
  assert.deepEqual(second.effects, first.effects);
  const sameCopy = mergeSnapshots(remote, remote);
  assert.equal(sameCopy.effects.length, 1);
  assert.equal(sameCopy.effects[0].note, "After lunch\nRest helped");
});

test("symptom-free summaries stay explicit and notes with no text stay absent", () => {
  const merged = mergeSnapshots(
    snapshot([summary("remote", ["Feeling fine"], 1, " ")]),
    snapshot([summary("local", ["Feeling fine"], 1, "\n")]),
  );
  assert.deepEqual(merged.effects[0].effects, ["Feeling fine"]);
  assert.equal(merged.effects[0].note, undefined);
});

test("different days keep separate summaries and a local-only day keeps its identity", () => {
  const remote = snapshot([summary("remote", ["Feeling fine"])]);
  const local = snapshot([{ ...summary("local", ["Fatigue"], 2), checkinDay: nextDay, ts: nextDay }]);
  const merged = mergeSnapshots(remote, local);
  assert.equal(merged.effects.length, 2);
  assert.equal(merged.effects.find((entry) => entry.checkinDay === nextDay)?.id, "local");
  assert.deepEqual(merged.effects.find((entry) => entry.checkinDay === day)?.effects, ["Feeling fine"]);
});

test("timed symptoms keep the existing union-by-id policy independently of daily summaries", () => {
  const timedRemote: EffectEntry = { id: "timed-shared", ts: day + 1000, effects: ["Headache"], severity: 1 };
  const timedLocal: EffectEntry = { id: "timed-local", ts: day + 2000, effects: ["Nausea"], severity: 2 };
  const remote = snapshot([timedRemote, summary("summary-remote", ["Feeling fine"])]);
  const local = snapshot([
    { ...timedRemote, effects: ["Fatigue"], severity: 3 }, timedLocal, summary("summary-local", ["Feeling fine"]),
  ]);
  const merged = mergeSnapshots(remote, local);
  const timed = merged.effects.filter((entry) => entry.checkinDay == null);
  assert.deepEqual(timed, [timedRemote, timedLocal]);
  assert.equal(merged.effects.filter((entry) => entry.checkinDay != null).length, 1);
});

test("sample and un-onboarded local data cannot contribute symptoms or notes", () => {
  const remote = snapshot([summary("remote", ["Feeling fine"], 1, "Real note")]);
  const local = snapshot([summary("local", ["Nausea"], 3, "Sample note")]);
  for (const excluded of [{ ...local, sample: true }, { ...local, onboarded: false }]) {
    const merged = mergeSnapshots(remote, excluded);
    assert.deepEqual(merged.effects[0].effects, ["Feeling fine"]);
    assert.equal(merged.effects[0].note, "Real note");
    assert.equal(merged.effects[0].severity, 1);
  }
});

test("daily check-ins and intake retain their existing account-wins policy", () => {
  const remote = snapshot([summary("remote", ["Nausea"], 1)]);
  remote.checkins = [{ id: "remote-checkin", day, sleep: 4 }];
  remote.intake = [{ id: "remote-intake", day, proteinG: 80, waterFlOz: 60 }];
  const local = snapshot([summary("local", ["Fatigue"], 2)]);
  local.checkins = [{ id: "local-checkin", day, sleep: 2 }];
  local.intake = [{ id: "local-intake", day, proteinG: 90, waterFlOz: 70 }];
  const merged = mergeSnapshots(remote, local);
  assert.deepEqual(merged.checkins, remote.checkins);
  assert.deepEqual(merged.intake, remote.intake);
  assert.deepEqual(merged.effects[0].effects, ["Nausea", "Fatigue"]);
});
