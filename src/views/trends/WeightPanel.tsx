import { useState } from "react";
import type { AppData } from "../../types";
import { bmi, latestWeight, sortedWeights, toDisplayWeight, weeklyRate } from "../../lib/weight";
import { useStore } from "../../store/StoreProvider";
import WeightChart from "../../components/charts/WeightChart";
import EmptyState from "../../components/EmptyState";
import ChartStats, { type ChartStat } from "../../components/ChartStats";
import RangeChips from "./RangeChips";
import { DATE_RANGES, inRange, rangeDays, type DateRangeKey } from "./dateRanges";

function buildStats(data: AppData, days: number | null): ChartStat[] {
  const { unit, heightIn } = data.settings;
  const sorted = sortedWeights(data.weights);
  const shown = inRange(sorted, days);
  if (shown.length < 2) return [];

  const change = shown.at(-1)!.lbs - shown[0].lbs;
  const stats: ChartStat[] = [
    {
      value: `${change <= 0 ? "" : "+"}${toDisplayWeight(change, unit).toFixed(1)} ${unit}`,
      label: "change in range",
    },
  ];
  const rate = weeklyRate(data.weights);
  if (rate != null) {
    stats.push({ value: `${rate <= 0 ? "" : "+"}${toDisplayWeight(rate, unit).toFixed(1)} ${unit}/wk`, label: "recent pace" });
  }
  const currentBmi = bmi(latestWeight(data.weights)!.lbs, heightIn);
  if (currentBmi != null) {
    stats.push({ value: currentBmi.toFixed(1), label: "BMI" });
  }
  return stats;
}

export default function WeightPanel({ data }: { data: AppData }) {
  const { dispatch } = useStore();
  const [range, setRange] = useState<DateRangeKey>("90");
  const days = rangeDays(range);
  const weights = inRange(data.weights, days);
  const toGoal = data.settings.weightChartGoal ?? false;

  return (
    <section className="card">
      <div className="card-title-row">
        <div>
          <h3 className="card-title">Weight</h3>
          <div className="card-sub">Dots are weigh-ins · soft line is the 7-day average · dashes are shots</div>
        </div>
        {data.settings.goalLbs != null && (
          <button
            className={`chip${toGoal ? " active" : ""}`}
            aria-pressed={toGoal}
            onClick={() => dispatch({ type: "updateSettings", patch: { weightChartGoal: !toGoal } })}
          >
            🎯 To goal
          </button>
        )}
      </div>
      <div className="spacer-8" />
      <RangeChips options={DATE_RANGES} value={range} onChange={setRange} />
      {weights.length >= 2 ? (
        <>
          <WeightChart weights={weights} unit={data.settings.unit} goalLbs={data.settings.goalLbs} includeGoal={toGoal} shots={data.shots} />
          <ChartStats stats={buildStats(data, days)} />
        </>
      ) : (
        <EmptyState
          emoji="⚖️"
          title="Not much here yet"
          sub="Log a couple of weigh-ins and your trend will bloom into a chart."
        />
      )}
    </section>
  );
}
