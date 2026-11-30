import { useState } from "react";
import type { AppData, MeasureKey, Unit } from "../../types";
import { fmtDay } from "../../lib/dates";
import { fmtLength, lengthUnit, MEASURES, measureSeries, toDisplayLength, type MeasureInfo } from "../../lib/measures";
import { HEALTHY_BMI_MAX, projectTape, tapeOutlook, type TapeOutlook } from "../../lib/tapeTargets";
import MeasureChart, { type MeasureTarget } from "../../components/charts/MeasureChart";
import ChipGroup from "../../components/form/ChipGroup";
import EmptyState from "../../components/EmptyState";
import ChartStats, { type ChartStat } from "../../components/ChartStats";
import RangeChips from "./RangeChips";
import { DATE_RANGES, inRange, rangeDays, type DateRangeKey } from "./dateRanges";

type Series = { ts: number; inches: number }[];

/** The dashed line: where this measure is projected to land at the target weight. */
function targetLine(outlook: TapeOutlook | undefined, key: MeasureKey, unit: Unit): MeasureTarget | undefined {
  if (!outlook) return undefined;
  const estimate = projectTape(outlook.fits, outlook.target.lbs)[key];
  if (!estimate) return undefined;
  const name = outlook.target.source === "goal" ? "At goal" : `At BMI ${HEALTHY_BMI_MAX}`;
  return { value: toDisplayLength(estimate.inches, unit), label: `${name} ≈${fmtLength(estimate.inches, unit)}` };
}

function buildStats(shown: Series, all: Series, target: MeasureTarget | undefined, unit: Unit): ChartStat[] {
  const lu = lengthUnit(unit);
  const latest = all[all.length - 1];
  const stats: ChartStat[] = [];
  if (shown.length >= 2) {
    const change = toDisplayLength(shown[shown.length - 1].inches - shown[0].inches, unit);
    stats.push({ value: `${change <= 0 ? "" : "+"}${change.toFixed(1)} ${lu}`, label: "change in range" });
  }
  const toGo = target ? toDisplayLength(latest.inches, unit) - target.value : 0;
  // three figures fit a phone row: the distance to the line takes the check-in count's seat
  stats.push(toGo >= 0.05 ? { value: `≈${toGo.toFixed(1)} ${lu}`, label: "to the line" } : { value: `${all.length}`, label: "check-ins" });
  stats.push({ value: fmtDay(latest.ts), label: "last measured" });
  return stats;
}

/** One measurement at a time, charted like the scale: pick it, pick a range, see the line it's headed for. */
function MeasureTrend({ data, tracked }: { data: AppData; tracked: MeasureInfo[] }) {
  const unit = data.settings.unit;
  const [picked, setPicked] = useState<MeasureKey>();
  const [range, setRange] = useState<DateRangeKey>("all");
  const [toTarget, setToTarget] = useState(true);

  const key = tracked.some((m) => m.key === picked) ? picked! : tracked[0].key;
  const series = measureSeries(data.measures, key);
  const shown = inRange(series, rangeDays(range));
  const outlook = tapeOutlook(data);
  const target = targetLine(outlook, key, unit);

  return (
    <>
      <div className="card-title-row">
        <div>
          <h3 className="card-title">Body measurements</h3>
          <div className="card-sub">
            Dots are tape check-ins · {target ? "dashes are where it's headed" : lengthUnit(unit) === "in" ? "inches" : "centimeters"}
          </div>
        </div>
        {target && (
          <button className={`chip${toTarget ? " active" : ""}`} aria-pressed={toTarget} onClick={() => setToTarget(!toTarget)}>
            🎯 {outlook?.target.source === "goal" ? "To goal" : "To target"}
          </button>
        )}
      </div>
      <div className="spacer-8" />
      {tracked.length > 1 && (
        <ChipGroup options={tracked} selected={[key]} onToggle={(k) => setPicked(k as MeasureKey)} className="measure-chips" />
      )}
      <RangeChips options={DATE_RANGES} value={range} onChange={setRange} />
      {shown.length >= 2 ? (
        <MeasureChart
          points={shown.map((p) => ({ ts: p.ts, value: toDisplayLength(p.inches, unit) }))}
          unitLabel={lengthUnit(unit)}
          target={target}
          includeTarget={toTarget}
        />
      ) : (
        <p className="field-hint">
          {series.length >= 2 ? "Not enough check-ins in this range — widen it to see the trend." : "One check-in so far — the trend starts with the next one."}
        </p>
      )}
      <ChartStats stats={buildStats(shown, series, target, unit)} />
    </>
  );
}

export default function BodyPanel({ data }: { data: AppData }) {
  const tracked = MEASURES.filter((m) => measureSeries(data.measures, m.key).length > 0);

  return (
    <section className="card">
      {tracked.length > 0 ? (
        <MeasureTrend data={data} tracked={tracked} />
      ) : (
        <>
          <div className="card-title-row">
            <h3 className="card-title">Body measurements</h3>
          </div>
          <EmptyState
            emoji="📏"
            title="Grab a tape measure"
            sub="Chest and waist often change before the scale does. Log a check-in from the + button."
          />
        </>
      )}
    </section>
  );
}
