import { useId, useState } from "react";
import type { AppData } from "../../types";
import { addCycleDays, compareCycles, defaultComparisonId, shotCycles } from "../../lib/cycleComparison";
import type { CycleComparison, CycleMetric, ShotCycle } from "../../lib/cycleComparison";
import { fmtDay } from "../../lib/dates";
import { signedWeight } from "../../lib/format";
import EmptyState from "../../components/EmptyState";

const METRICS: { key: CycleMetric; label: string; summary: string; scale: string }[] = [
  { key: "hunger", label: "Hunger", summary: "Average hunger", scale: "1 = not hungry · 5 = ravenous" },
  { key: "energy", label: "Energy", summary: "Average energy", scale: "1 = drained · 5 = great" },
  { key: "foodNoise", label: "Food noise", summary: "Average food noise", scale: "1 = quiet · 5 = hard to tune out" },
  { key: "sleep", label: "Sleep", summary: "Average sleep quality", scale: "1 = rough night · 5 = great" },
  { key: "symptoms", label: "Symptoms", summary: "Average symptom severity", scale: "0 = feeling fine · 1 = mild · 2 = moderate · 3 = rough" },
  { key: "weight", label: "Weight", summary: "Weight change", scale: "Change from a comparable recorded baseline" },
];

const cycleLabel = (cycle: ShotCycle) => `${cycle.current ? "Current · " : ""}${new Date(cycle.shot.ts).toLocaleDateString(undefined, {
  month: "short", day: "numeric", year: "numeric",
})} · ${cycle.shot.doseMg} mg`;

function observation(result: CycleComparison, metric: CycleMetric): string {
  const summary = result.summaries[metric];
  if (!result.comparison) return "Each recorded day adds detail to your shot-cycle story. Choose a second cycle to compare the same days since each shot.";
  if (metric === "weight") {
    if (result.weightBaselineOffset == null) return "No comparable baseline yet. This view needs a weight on the same relative day in both cycles, from shot day back through the previous 7 days.";
    if (result.weightEndOffset == null) return "A shared baseline is available. Weight change will appear when both cycles have a later weigh-in on the same day since the shot.";
    return `Both changes cover the same relative dates, ending on day ${result.weightEndOffset + 1}. Individual weigh-ins can fluctuate; this is a record of these two cycles.`;
  }
  if (summary.pairedDays < 3 || summary.pairedDifference == null) {
    return `${summary.pairedDays} ${summary.pairedDays === 1 ? "day has" : "days have"} ${METRICS.find((item) => item.key === metric)!.label.toLowerCase()} logs in both cycles. A comparison note appears after 3 shared days; all available logs are shown below.`;
  }
  const magnitude = Math.abs(summary.pairedDifference);
  const direction = summary.pairedDifference > 0 ? "higher" : "lower";
  const label = METRICS.find((item) => item.key === metric)!.label.toLowerCase();
  return `On the ${summary.pairedDays} days logged in both cycles, ${label}${metric === "symptoms" ? " severity" : ""} averaged ${magnitude < 0.05 ? "about the same" : `${magnitude.toFixed(1)} points ${direction}`} in the selected cycle. This describes your logs; it does not explain what caused the difference.`;
}

export default function CyclePanel({ data }: { data: AppData }) {
  const controlId = useId();
  const [selectedId, setSelectedId] = useState<string>();
  const [comparisonOverride, setComparisonOverride] = useState<string>();
  const [metric, setMetric] = useState<CycleMetric>("hunger");
  const [showAllDays, setShowAllDays] = useState(false);
  const now = Date.now();
  const cycles = shotCycles(data.shots, now);
  const selected = cycles.find((cycle) => cycle.id === selectedId && cycle.dayCount > 0) ?? cycles.at(-1);
  const defaultId = selected ? defaultComparisonId(cycles, selected.id) : undefined;
  const comparisonId = comparisonOverride === "" ? undefined
    : cycles.some((cycle) => cycle.id === comparisonOverride && cycle.id !== selected?.id && cycle.dayCount > 0)
      ? comparisonOverride : defaultId;
  const result = selected ? compareCycles(data, selected.id, comparisonId, now) : undefined;

  if (!result) return (
    <section className="card">
      <h3 className="card-title">Your shot cycles</h3>
      <EmptyState emoji="🗓️" title="A little context for each shot" sub="Log a shot and a daily check-in to see how hunger, energy, symptoms, and more change across your cycle." />
    </section>
  );

  const meta = METRICS.find((item) => item.key === metric)!;
  const summary = result.summaries[metric];
  const valueText = (value?: number) => value == null ? "—" : metric === "weight" ? signedWeight(value, data.settings.unit) : value.toFixed(1);
  const rows = showAllDays ? result.selectedDays : result.selectedDays.slice(0, 14);
  const selectedBaseline = result.weightBaselineOffset != null ? fmtDay(addCycleDays(result.selected.startDay, result.weightBaselineOffset)) : undefined;
  const comparisonBaseline = result.weightBaselineOffset != null && result.comparison
    ? fmtDay(addCycleDays(result.comparison.startDay, result.weightBaselineOffset)) : undefined;

  return (
    <section className="card cycle-panel">
      <div>
        <h3 className="card-title">Your shot cycles</h3>
        <p className="card-sub">How have you been feeling at the same point after each shot?</p>
      </div>
      <div className="cycle-selectors">
        <label htmlFor={`${controlId}-selected`}>
          <span>Selected cycle</span>
          <select id={`${controlId}-selected`} value={result.selected.id} onChange={(event) => {
            setSelectedId(event.target.value);
            setComparisonOverride(undefined);
            setShowAllDays(false);
          }}>
            {[...cycles].reverse().map((cycle) => <option key={cycle.id} value={cycle.id} disabled={cycle.dayCount === 0}>{cycleLabel(cycle)}</option>)}
          </select>
        </label>
        <label htmlFor={`${controlId}-comparison`}>
          <span>Compare with</span>
          <select id={`${controlId}-comparison`} value={result.comparison?.id ?? ""} onChange={(event) => {
            setComparisonOverride(event.target.value);
            setShowAllDays(false);
          }}>
            <option value="">No comparison</option>
            {[...cycles].reverse().filter((cycle) => cycle.id !== result.selected.id && cycle.dayCount > 0).map((cycle) => (
              <option key={cycle.id} value={cycle.id}>{cycleLabel(cycle)}{cycle.id === defaultId ? " · previous at this dose" : ""}</option>
            ))}
          </select>
        </label>
      </div>
      <p className="cycle-method">
        {result.comparison
          ? `Comparing the first ${result.matchedDays} calendar ${result.matchedDays === 1 ? "day" : "days"} of both cycles. The shorter elapsed cycle sets the limit.`
          : defaultId ? `Showing ${result.matchedDays} calendar days in this cycle.`
            : cycles.filter((cycle) => cycle.dayCount > 0).length > 1 ? "No earlier cycle at this dose yet. You can choose another recorded dose above."
              : `Showing ${result.matchedDays} calendar ${result.matchedDays === 1 ? "day" : "days"}. A second cycle will unlock comparisons.`}
        {(result.selected.current && result.matchedDays === result.selected.dayCount) || (result.comparison?.current && result.matchedDays === result.comparison.dayCount) ? " Today is still in progress." : ""}
      </p>
      <div className="cycle-metric-buttons" role="group" aria-label="Cycle metric">
        {METRICS.map((item) => (
          <button key={item.key} type="button" aria-pressed={metric === item.key} className={`cycle-metric${metric === item.key ? " active" : ""}`} onClick={() => setMetric(item.key)}>
            {item.label}
          </button>
        ))}
      </div>
      <div className="cycle-results" aria-live="polite" aria-atomic="true">
        <h4 className="cycle-result-title">{meta.summary}</h4>
        <div className="cycle-summary-grid">
          <div className="cycle-summary">
            <span className="cycle-summary-label">Selected · {result.selected.shot.doseMg} mg</span>
            <strong>{valueText(summary.selected)}</strong>
            <span>{summary.selectedDays}/{result.matchedDays} days recorded</span>
            {metric === "weight" && selectedBaseline && <span>Baseline: {selectedBaseline}</span>}
          </div>
          {result.comparison && <div className="cycle-summary cycle-summary-compare">
            <span className="cycle-summary-label">Comparison · {result.comparison.shot.doseMg} mg</span>
            <strong>{valueText(summary.comparison)}</strong>
            <span>{summary.comparisonDays}/{result.matchedDays} days recorded</span>
            {metric === "weight" && comparisonBaseline && <span>Baseline: {comparisonBaseline}</span>}
          </div>}
        </div>
        <p className="cycle-scale">{meta.scale}</p>
        <p className="cycle-observation">{observation(result, metric)}</p>
      </div>
      <table className="cycle-days">
        <caption>{meta.label} by day since shot</caption>
        <thead><tr><th scope="col">Cycle day</th><th scope="col">Selected<br /><span>{fmtDay(result.selected.startDay)}</span></th>
          {result.comparison && <th scope="col">Comparison<br /><span>{fmtDay(result.comparison.startDay)}</span></th>}
        </tr></thead>
        <tbody>{rows.map((day, index) => (
          <tr key={day.offset}>
            <th scope="row">Day {day.offset + 1}{day.offset === 0 && <span className="cycle-shot-day">Shot day</span>}</th>
            <td>{valueText(day[metric])}</td>
            {result.comparison && <td>{valueText(result.comparisonDays[index]?.[metric])}</td>}
          </tr>
        ))}</tbody>
      </table>
      {result.matchedDays > 14 && <button type="button" className="cycle-show-days" aria-expanded={showAllDays} onClick={() => setShowAllDays(!showAllDays)}>
        {showAllDays ? "Show first 14 days" : `Show all ${result.matchedDays} days`}
      </button>}
      <p className="cycle-method">— means no {metric === "weight" ? "comparable weight change" : "record"}. {metric === "symptoms"
        ? "Each day uses the highest logged severity, including daily summaries and individual symptom entries. Feeling fine is 0; an unlogged day stays unknown."
        : metric === "weight" ? "Daily changes appear only on actual weigh-in days. Summary changes use a shared measured end day."
          : "Averages use each cycle’s recorded days. Comparison notes use only days recorded in both cycles."}</p>
      <p className="cycle-method">A new shot starts a new calendar cycle; if two shots share a date, that date belongs to the later shot. Defaults match the recorded mg dose. Medication changes aren’t identified in historical shots. Choose cycles from the same medication when comparing doses.</p>
    </section>
  );
}
