import test from "node:test";
import assert from "node:assert/strict";
import { emptyData } from "../src/lib/defaults";
import { weekdayPattern } from "../src/lib/insights/weekdayPattern";

const at = (day: string, hour = 7) => new Date(`${day}T${String(hour).padStart(2, "0")}:00:00`).getTime();
const shift = (day: string, days: number) => { const d = new Date(`${day}T12:00:00`); d.setDate(d.getDate() + days); return d; };
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function daily(days: number, bump: (weekday: number) => number) {
  const data = emptyData();
  for (let d = 0; d < days; d++) {
    const date = shift("2026-08-21", d);
    data.weights.push({ id: `w${d}`, ts: at(iso(date)), lbs: 222 - 0.35 * d + bump(date.getDay()) });
  }
  return data;
}
const now = at("2026-09-17", 15);

test("a weekday that always reads heavy is called out even while the trend falls", () => {
  const pattern = weekdayPattern(daily(28, (wd) => (wd === 6 ? 2 : 0)), now)!;
  assert.ok(pattern);
  assert.equal(pattern.high?.weekday, 6);
  assert.equal(pattern.high?.label, "Saturday");
  assert.ok(pattern.high!.avgResidual > 1.5);
  assert.equal(pattern.high!.aboveShare, 1);
  assert.equal(pattern.low, undefined, "the other six days share the spike in their trailing week, so none reads light");
});

test("noise-free daily loss shows no heavy or light day", () => {
  const pattern = weekdayPattern(daily(28, () => 0), now)!;
  assert.ok(pattern);
  assert.equal(pattern.high, undefined);
  assert.equal(pattern.low, undefined);
});

test("fewer than about a month of weigh-ins stays locked", () => {
  assert.equal(weekdayPattern(daily(16, () => 0), now), undefined);
});
