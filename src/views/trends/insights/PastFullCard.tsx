import type { Unit } from "../../../types";
import type { PastFullPattern } from "../../../lib/insights";
import { toDisplayWeight } from "../../../lib/weight";
import InsightCard, { type InsightBar } from "../../../components/InsightCard";
import type { ChartStat } from "../../../components/ChartStats";

/** share of entries after 5 pm before the card calls them evening meals */
const EVENING_SHARE = 0.7;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const signed = (lbs: number, unit: Unit) => `${lbs < 0 ? "−" : "+"}${Math.abs(toDisplayWeight(lbs, unit)).toFixed(1)}`;

function whenInCycle(offsetDays: number): string {
  return offsetDays === 0 ? "on shot day" : `${plural(offsetDays, "day")} after your shot`;
}

function headline(p: PastFullPattern): string | undefined {
  if (!p.ready) return `${p.needed} more ${p.needed === 1 ? "entry" : "entries"} and the pattern starts to show.`;
  if (p.peak) {
    const placed = p.byCycleDay.reduce((sum, b) => sum + b.count, 0);
    const tail = p.peakIsLate ? " That's the tail of the dose, when it has the least hold." : "";
    return `Most land ${whenInCycle(p.peak.offsetDays)} — ${p.peak.count} of ${placed}.${tail}`;
  }
  const { missed, ignored } = p.signals;
  if (missed >= 2 && missed > ignored) {
    return "More often than not the full signal never showed up. That's the medication's lane more than willpower's — worth raising with your prescriber if it keeps up.";
  }
  if (ignored >= 2 && ignored > missed) return "Most times you felt full and kept going — the reasons below are where to look.";
  if (p.evenings / p.total >= EVENING_SHARE) return "Nearly all of these are evening meals.";
  return undefined;
}

function buildStats(p: PastFullPattern, unit: Unit): ChartStat[] {
  if (!p.ready) return [];
  const rated = p.signals.missed + p.signals.ignored;
  return [
    { value: `${p.evenings} of ${p.total}`, label: "after 5 pm" },
    ...(rated > 0 ? [{ value: `${p.signals.missed} of ${rated}`, label: "never felt full" }] : []),
    ...(p.nextMorning
      ? [{ value: `${signed(p.nextMorning.afterLbs, unit)} ${unit}`, label: `next morning · usually ${signed(p.nextMorning.usualLbs, unit)}` }]
      : []),
  ];
}

function buildBars(p: PastFullPattern): InsightBar[] | undefined {
  if (!p.ready) return undefined;
  const most = Math.max(...p.byCycleDay.map((b) => b.count), 1);
  return p.byCycleDay.map((b) => ({ label: b.label, pct: b.count / most, display: `${b.count}` }));
}

/** The meals that ran long, laid over the shot week. */
export default function PastFullCard({ pattern, unit }: { pattern: PastFullPattern; unit: Unit }) {
  const bumped = pattern.nextMorning != null && pattern.nextMorning.afterLbs > pattern.nextMorning.usualLbs;
  return (
    <InsightCard
      emoji="🍽️"
      title="When meals run past full"
      sub={`${pattern.total} logged · ${pattern.recent} in the last 4 weeks`}
      bars={buildBars(pattern)}
      stats={buildStats(pattern, unit)}
      headline={headline(pattern)}
      tone="note"
    >
      {pattern.ready && pattern.topReasons.length > 0 && (
        <p className="tiny muted insight-footnote">
          What was going on: {pattern.topReasons.map((r) => `${r.reason.toLowerCase()} (${r.count})`).join(", ")}.
        </p>
      )}
      <p className="tiny muted insight-footnote">
        Logged only when it happens, so a quiet stretch can also mean nothing was logged.
        {bumped && " A next-morning bump is mostly food and water still in transit."}
      </p>
    </InsightCard>
  );
}
