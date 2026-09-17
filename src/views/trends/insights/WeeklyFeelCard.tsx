import type { WeeklyFeel } from "../../../lib/insights";
import InsightCard from "../../../components/InsightCard";
import { fmtDay } from "../../../lib/dates";

function headline(feel: WeeklyFeel): string {
  const bits: string[] = [];
  if (feel.energyDrift) bits.push(`Energy has drifted from ${feel.energyDrift.from.toFixed(1)} to ${feel.energyDrift.to.toFixed(1)} across these weeks — a deficit plus training will do that. An easier day or an earlier night is a fair trade.`);
  if (feel.symptomsUp) bits.push(`${feel.symptomsUp.latest} side-effect entries this cycle against about ${feel.symptomsUp.priorAvg.toFixed(1)} a week before — if the next cycle looks the same, it's worth a mention to your pharmacy or provider.`);
  return bits.length ? bits.join(" ") : "Hunger, energy, and side effects are holding a steady shape from week to week — the dose and your routine are getting along.";
}

/** Hunger, energy, and symptom counts for each shot cycle, so a drift shows before it's a slump. */
export default function WeeklyFeelCard({ feel }: { feel: WeeklyFeel }) {
  return (
    <InsightCard
      emoji="🧭"
      title="How you felt, week by week"
      sub="Averages of your check-ins per shot cycle (1 = none / drained, 5 = ravenous / great)"
      tone={feel.energyDrift || feel.symptomsUp ? "note" : "info"}
      headline={headline(feel)}
    >
      <div className="mood-table">
        <div className="mood-row cols-4">
          <span className="mood-head">Week</span>
          <span className="mood-head">🍽️ hunger</span>
          <span className="mood-head">⚡ energy</span>
          <span className="mood-head">🤢 entries</span>
        </div>
        {feel.weeks.map((w) => (
          <div className="mood-row cols-4" key={w.cycle.id}>
            <span className="freq-name">Wk {w.index}<small className="muted"> · {fmtDay(w.cycle.shot.ts)}{w.cycle.current ? " · so far" : ""}</small></span>
            <span className="mood-val">{w.hunger != null ? w.hunger.toFixed(1) : "—"}</span>
            <span className="mood-val">{w.energy != null ? w.energy.toFixed(1) : "—"}</span>
            <span className="mood-val">{w.symptomEntries}</span>
          </div>
        ))}
      </div>
    </InsightCard>
  );
}
