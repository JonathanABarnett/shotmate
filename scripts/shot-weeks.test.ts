import test from "node:test";
import assert from "node:assert/strict";
import { emptyData } from "../src/lib/defaults";
import { startOfDay } from "../src/lib/dates";
import { shotWeeks } from "../src/lib/insights/shotWeeks";
import { weeklyFeel } from "../src/lib/insights/weeklyFeel";
import { hungerEnergyByCycleDay } from "../src/lib/insights/creep";
import type { AppData } from "../src/types";

const at = (day: string, hour = 12) => new Date(`${day}T${String(hour).padStart(2, "0")}:00:00`).getTime();
const shift = (day: string, days: number) => { const d = new Date(`${day}T12:00:00`); d.setDate(d.getDate() + days); return d; };
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Four weekly Thursday-evening shots from Aug 20; weight falls 0.4/day; calories climb each week; hunger climbs late-cycle. */
function fixture(): AppData {
  const data = emptyData();
  const first = "2026-08-20";
  for (let i = 0; i < 4; i++) data.shots.push({ id: `s${i}`, ts: shift(first, 7 * i).getTime() + 9 * 3_600_000, doseMg: 2.5, site: "ab-l" });
  for (let d = 1; d <= 27; d++) {
    const day = iso(shift(first, d));
    const week = Math.floor(d / 7);
    const offset = d % 7;
    data.weights.push({ id: `w${d}`, ts: at(day, 7), lbs: 222 - 0.4 * d });
    data.intake.push({ id: `i${d}`, day: startOfDay(at(day)), proteinG: 0, waterFlOz: 0, kcal: 1500 + 200 * week + (offset === 6 ? 400 : 0) });
    data.checkins.push({ id: `c${d}`, day: startOfDay(at(day)), slots: { morning: { hunger: offset >= 5 ? 4 : 2, energy: (4 - week) as 1 | 2 | 3 | 4 } } });
    if (week === 3 && offset % 2 === 1) data.effects.push({ id: `e${d}`, ts: at(day, 18), effects: ["Nausea"], severity: 2 });
  }
  return data;
}
const now = at("2026-09-17", 15);

test("shot weeks average each cycle's weigh-ins and report the week-to-week change", () => {
  const insight = shotWeeks(fixture(), now)!;
  assert.ok(insight);
  assert.equal(insight.weeks.length, 4);
  assert.equal(insight.weeks[0].index, 1);
  assert.equal(insight.weeks[0].changeLbs, undefined);
  assert.ok(Math.abs(insight.weeks[1].changeLbs! + 2.6) < 0.01, `weekly change ${insight.weeks[1].changeLbs}`);
  assert.ok(insight.avgChangeLbs! < -2.6 && insight.avgChangeLbs! > -2.8, `avg change ${insight.avgChangeLbs}`);
  assert.ok(insight.weeks.at(-1)!.cycle.current);
});

test("shot weeks flag calories rising two weeks running and skip today's partial total", () => {
  const data = fixture();
  data.intake.push({ id: "today", day: startOfDay(now), proteinG: 0, waterFlOz: 0, kcal: 200 });
  const insight = shotWeeks(data, now)!;
  assert.equal(insight.kcalRising, true);
  assert.deepEqual(insight.kcalTrail.length, 3);
  assert.ok(insight.weeks.at(-1)!.avgKcal! > 1500, "today's 200 kcal must not drag the current week down");
  const flat = fixture();
  flat.intake.forEach((d) => { d.kcal = 1800; });
  assert.equal(shotWeeks(flat, now)!.kcalRising, false);
});

test("shot weeks need two cycles with enough weigh-ins", () => {
  const data = fixture();
  data.shots = data.shots.slice(0, 1);
  assert.equal(shotWeeks(data, now), undefined);
  const sparse = fixture();
  sparse.weights = sparse.weights.filter((w) => w.ts < at("2026-08-28", 0));
  assert.equal(shotWeeks(sparse, now), undefined);
});

test("weekly feel tracks energy drift and a jump in symptom entries", () => {
  const feel = weeklyFeel(fixture(), now)!;
  assert.ok(feel);
  assert.equal(feel.weeks.length, 4);
  assert.ok(feel.energyDrift, "energy fell a point per week");
  assert.ok(feel.energyDrift!.from > feel.energyDrift!.to);
  assert.ok(feel.symptomsUp, "week 4 has three nausea entries against none before");
  assert.equal(feel.symptomsUp!.latest, 3);
  assert.equal(feel.symptomsUp!.priorAvg, 0);
});

test("cycle-day table gains a calorie column and names the pre-shot peak", () => {
  const creep = hungerEnergyByCycleDay(fixture(), now)!;
  assert.ok(creep);
  const peak = creep.buckets.reduce((a, b) => ((b.kcal ?? 0) > (a.kcal ?? 0) ? b : a));
  assert.equal(peak.offsetDays, 6);
  assert.match(creep.fuelNote!, /highest 6 days after/);
  assert.match(creep.fuelNote!, /thinnest/);
  assert.equal(creep.rising, true);
});
