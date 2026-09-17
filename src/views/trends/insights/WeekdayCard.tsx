import type { Unit } from "../../../types";
import type { WeekdayPattern } from "../../../lib/insights";
import InsightCard from "../../../components/InsightCard";
import { absWeight, signedWeight } from "../../../lib/format";

function headline(pattern: WeekdayPattern, unit: Unit): string {
  const { high, low } = pattern;
  if (high) {
    const pct = Math.round(high.aboveShare * 100);
    const relief = low ? ` ${low.label} is reliably your lightest.` : " It comes back off within a day or two.";
    return `${high.label} weigh-ins run about ${absWeight(high.avgResidual, unit)} above the week before them, ${pct}% of the time — that's water and a full day, not fat.${relief} Read the 7-day average, not ${high.label}.`;
  }
  if (low) return `${low.label} is reliably your lightest reading, about ${absWeight(low.avgResidual, unit)} under the week before — a nice morning, but the average is the honest one.`;
  return "No day of the week leans heavy or light for you — weigh in whenever suits you.";
}

/** Which weekday's weigh-in runs heavy or light against the trailing week. */
export default function WeekdayCard({ pattern, unit }: { pattern: WeekdayPattern; unit: Unit }) {
  const span = Math.max(0.5, ...pattern.buckets.map((b) => Math.abs(b.avgResidual)));
  return (
    <InsightCard
      emoji="📅"
      title="Weekday pattern"
      sub="Each weigh-in against the average of the seven days before it"
      tone={pattern.high ? "note" : "info"}
      bars={pattern.buckets.map((b) => ({
        label: b.label.slice(0, 3),
        pct: Math.max(0, b.avgResidual) / span,
        display: signedWeight(b.avgResidual, unit).replace(` ${unit}`, ""),
      }))}
      headline={headline(pattern, unit)}
    />
  );
}
