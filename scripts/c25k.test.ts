import test from "node:test";
import assert from "node:assert/strict";
import { emptyData } from "../src/lib/defaults";
import { c25kFocus, c25kSessions, c25kWeekSummary, currentC25kWeek, validC25kSession } from "../src/lib/c25k";
import type { ActivityEntry, C25kSession } from "../src/types";
import { achievements } from "../src/lib/achievements";
import { moments } from "../src/lib/moments";

const now = new Date(2026, 8, 14, 12).getTime();
const activity = (id: string, c25k?: C25kSession | null): ActivityEntry => ({ id, ts: now - 60_000, type: 'run', minutes: 30, c25k });
const tagged = (session?: number, outcome: C25kSession['outcome'] = 'completed'): C25kSession => ({ week: 5, session, outcome });

test('week five is confirmed context without inventing any completed sessions', () => {
  const data = emptyData();
  assert.equal(currentC25kWeek(data.settings), 5);
  assert.equal(c25kFocus(data.settings), '20-minute run');
  const summary = c25kWeekSummary(data, now);
  assert.equal(summary.week, 5);
  assert.equal(summary.sessions.length, 0);
  assert.equal(summary.completed.size, 0);
  assert.equal(summary.longestRunMinutes, undefined);
});

test('ordinary workouts never imply program progress or continuous running', () => {
  const data = emptyData();
  data.activities = [activity('ordinary')];
  assert.deepEqual(c25kSessions(data, now), []);
  data.activities.push(activity('tagged', tagged(1)));
  assert.equal(c25kWeekSummary(data, now).longestRunMinutes, undefined);
});

test('the chapter and default focus follow a logged week six day one without a separate settings change', () => {
  const data = emptyData();
  data.activities = [
    { ...activity('week-five', tagged(3)), ts: now - 86400000 },
    activity('week-six', { week: 6, session: 1, outcome: 'completed' }),
  ];
  const summary = c25kWeekSummary(data, now);
  assert.equal(summary.week, 6);
  assert.deepEqual(summary.sessions.map((entry) => entry.id), ['week-six']);
  assert.deepEqual([...summary.completed], [1]);
  assert.equal(currentC25kWeek(data.settings, data.activities, now), 6);
  assert.equal(c25kFocus(data.settings, data.activities, now), 'Your next session');
  assert.equal(c25kWeekSummary(data, now + 90 * 86400000).week, 6);
  assert.equal(data.settings.c25kWeek, undefined);
});

test('automatic place uses session dates, including repeats, rather than the highest week or insertion order', () => {
  const data = emptyData();
  data.activities = [
    activity('latest-repeat', { week: 6, session: 1, outcome: 'adapted' }),
    { ...activity('earlier-week-seven', { week: 7, session: 1, outcome: 'completed' }), ts: now - 86400000 },
    { ...activity('backfilled-week-five', tagged(3)), ts: now - 2 * 86400000 },
    { ...activity('ordinary'), ts: now },
  ];
  const summary = c25kWeekSummary(data, now);
  assert.equal(summary.week, 6);
  assert.deepEqual([...summary.attempted], [1]);
  assert.equal(summary.completed.size, 0);
});

test('manual place takes precedence until the user returns to following logged sessions', () => {
  const data = emptyData();
  data.settings.c25kWeek = 5;
  data.activities = [activity('week-six', { week: 6, session: 1, outcome: 'completed' })];
  assert.equal(c25kWeekSummary(data, now).week, 5);
  data.settings.c25kWeek = undefined;
  assert.equal(c25kWeekSummary(data, now).week, 6);
});

test('future, invalid, and removed annotations never choose the current week', () => {
  const data = emptyData();
  data.activities = [
    { ...activity('future', { week: 8, outcome: 'completed' }), ts: now + 1000 },
    activity('invalid', { week: 7, outcome: 'completed', longestRunMinutes: 100 }),
    activity('removed', { week: 6, outcome: 'completed' }),
    activity('removed', null),
  ];
  assert.equal(c25kWeekSummary(data, now).week, 5);
});

test('correcting or deleting the latest session recalculates the chapter', () => {
  const data = emptyData();
  data.activities = [
    { ...activity('earlier', tagged(3)), ts: now - 86400000 },
    activity('latest', { week: 7, session: 1, outcome: 'completed' }),
  ];
  assert.equal(c25kWeekSummary(data, now).week, 7);
  data.activities[1].c25k!.week = 6;
  assert.equal(c25kWeekSummary(data, now).week, 6);
  data.activities.pop();
  assert.equal(c25kWeekSummary(data, now).week, 5);
});

test('repeats and adapted sessions remain recorded without duplicate completion credit', () => {
  const data = emptyData();
  data.activities = [activity('first', tagged(1)), activity('repeat', tagged(1)), activity('adapted', tagged(2, 'adapted')), activity('unspecified', tagged())];
  const summary = c25kWeekSummary(data, now);
  assert.equal(summary.sessions.length, 4);
  assert.deepEqual([...summary.completed], [1]);
  assert.deepEqual([...summary.attempted].sort(), [1, 2]);
  data.activities.push(activity('second', tagged(2)));
  assert.deepEqual([...c25kWeekSummary(data, now).completed].sort(), [1, 2]);
});

test('program place is independent of dates, repeated sessions and pauses', () => {
  const data = emptyData();
  data.settings.c25kWeek = 6;
  data.settings.c25kStatus = 'paused';
  data.activities = [activity('old-week', tagged(3))];
  assert.equal(c25kWeekSummary(data, now).week, 6);
  assert.equal(c25kWeekSummary(data, now + 90 * 86400000).week, 6);
  assert.equal(c25kWeekSummary(data, now).sessions.length, 0);
  assert.equal(data.activities.length, 1);
  assert.equal(c25kFocus(data.settings), 'Your next session');
});

test('focus follows explicit edits and does not keep the week-five hurdle after advancing', () => {
  assert.equal(c25kFocus({ c25kWeek: 6 }), 'Your next session');
  assert.equal(c25kFocus({ c25kWeek: 5, c25kStatus: 'paused' }), 'Your next session');
  assert.equal(c25kFocus({ c25kWeek: 5, c25kStatus: 'complete' }), 'Your next session');
  assert.equal(c25kFocus({ c25kWeek: 6, c25kFocus: '  My next park run  ' }), 'My next park run');
});

test('longest continuous interval uses only explicitly recorded valid evidence', () => {
  const data = emptyData();
  data.activities = [activity('first', { ...tagged(1), longestRunMinutes: 8 }), activity('second', { ...tagged(2), longestRunMinutes: 12 }), { ...activity('ordinary'), minutes: 60 }];
  assert.equal(c25kWeekSummary(data, now).longestRunMinutes, 12);
});

test('duplicate ids, explicit removals and future records cannot inflate the chapter', () => {
  const data = emptyData();
  data.activities = [activity('same', tagged(1)), activity('same', tagged(1)), { ...activity('future', tagged(3)), ts: now + 1000 }];
  assert.equal(c25kSessions(data, now).length, 1);
  data.activities.push(activity('same', null));
  assert.deepEqual(c25kSessions(data, now), []);
});

test('invalid or incompatible session metadata cannot create progress claims', () => {
  const invalid = [
    { ...tagged(), week: 0 }, { ...tagged(), week: 21 }, { ...tagged(), week: 5.5 },
    { ...tagged(), session: 0 }, { ...tagged(), session: 4 },
    { ...tagged(), longestRunMinutes: 31 }, { ...tagged(), longestRunMinutes: -1 },
    { ...tagged(), longestRunMinutes: NaN }, { ...tagged(), felt: 6 },
  ];
  for (const value of invalid) assert.equal(validC25kSession(activity('invalid', value as C25kSession)), undefined);
  assert.equal(validC25kSession({ ...activity('ride', tagged()), type: 'ride' }), undefined);
  assert.equal(validC25kSession({ ...activity('zero', tagged()), minutes: 0 }), undefined);
  assert.ok(validC25kSession(activity('walk-interval', { ...tagged(), longestRunMinutes: 0 })));
});

test('legacy and invalid week settings fall back to confirmed context', () => {
  for (const value of [undefined, 0, 21, NaN, 2.5]) assert.equal(currentC25kWeek({ c25kWeek: value }), 5);
  assert.equal(currentC25kWeek({ c25kWeek: 1 }), 1);
  assert.equal(currentC25kWeek({ c25kWeek: 9 }), 9);
});

test('continuous-running celebrations need explicit intervals and use the actual earning time', () => {
  const data = emptyData();
  data.activities = [activity('ordinary'), activity('shorter', { ...tagged(3, 'adapted'), longestRunMinutes: 12 })];
  let badges = achievements(data, now);
  assert.equal(badges.find((badge) => badge.key === 'c25k-run-10')?.earned, true);
  assert.equal(badges.find((badge) => badge.key === 'c25k-run-20')?.earned, false);
  const breakthrough = { ...activity('breakthrough', { ...tagged(3), longestRunMinutes: 20 }), ts: now };
  data.activities.push(breakthrough);
  badges = achievements(data, now);
  assert.equal(badges.find((badge) => badge.key === 'c25k-run-20')?.earned, true);
  assert.equal(moments(data, now + 60_000).find((moment) => moment.key === 'badge:c25k-run-20')?.ts, now);
  assert.equal(achievements(data, now - 1).find((badge) => badge.key === 'c25k-run-20')?.earned, false);
});
