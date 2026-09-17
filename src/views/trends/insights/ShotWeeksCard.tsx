import type { Unit } from "../../../types";
import type { ShotWeeksInsight } from "../../../lib/insights";
import InsightCard from "../../../components/InsightCard";
import { fmtDay } from "../../../lib/dates";
import { absWeight, signedWeight } from "../../../lib/format";
import { toDisplayWeight } from "../../../lib/weight";

const fmtAvg = (lbs: number, unit: Unit) => toDisplayWeight(lbs, unit).toFixed(1);

function headline(insight: ShotWeeksInsight, unit: Unit): string {
  const { avgChangeLbs, kcalRising, kcalTrail, weeks } = insight;
  const counted = weeks.filter((w) => w.changeLbs != null).length;
  const pace = avgChangeLbs == null ? "Two averages in — the week-to-week story starts with the next shot."
    : avgChangeLbs <= -0.3 ? `Your weekly averages have dropped about ${absWeight(avgChangeLbs, unit)} per shot week across ${counted} ${counted === 1 ? "week" : "weeks"} — that's the number that matters, not any single morning.`
      : avgChangeLbs < 0.3 ? `Your weekly averages have held roughly level across ${counted} shot ${counted === 1 ? "week" : "weeks"} — flat stretches happen; the tape and your energy still count.`
        : `Your weekly averages have risen about ${absWeight(avgChangeLbs, unit)} per shot week lately — worth a look at the week's fuel, and a word with your provider if it continues.`;
  const fuel = kcalRising ? ` Calories have climbed two weeks running (${kcalTrail.join(" → ")} kcal a day). The scale is still yours; this is just the trend to watch.` : "";
  return pace + fuel;
}

/** One row per shot cycle: the cycle's average weight, its change, and the calories behind it. */
export default function ShotWeeksCard({ insight, unit }: { insight: ShotWeeksInsight; unit: Unit }) {
  const showKcal = insight.weeks.some((w) => w.avgKcal != null);
  return (
    <InsightCard
      emoji="🗓️"
      title="Your shot weeks"
      sub={`Average weigh-in for each cycle, shot day to shot day${showKcal ? " · calories on logged days" : ""}`}
      tone={insight.kcalRising || (insight.avgChangeLbs ?? 0) >= 0.3 ? "note" : "info"}
      headline={headline(insight, unit)}
    >
      <div className="mood-table">
        <div className={`mood-row ${showKcal ? "cols-4" : ""}`}>
          <span className="mood-head">Week</span>
          <span className="mood-head">avg {unit}</span>
          <span className="mood-head">change</span>
          {showKcal && <span className="mood-head">🔥 kcal</span>}
        </div>
        {insight.weeks.map((w) => (
          <div className={`mood-row ${showKcal ? "cols-4" : ""}`} key={w.cycle.id}>
            <span className="freq-name">Wk {w.index}<small className="muted"> · {fmtDay(w.cycle.shot.ts)}{w.cycle.current ? " · so far" : ""}</small></span>
            <span className="mood-val">{w.avgLbs != null ? fmtAvg(w.avgLbs, unit) : "—"}</span>
            <span className="mood-val">{w.changeLbs != null ? signedWeight(w.changeLbs, unit).replace(` ${unit}`, "") : "—"}</span>
            {showKcal && <span className="mood-val">{w.avgKcal ?? "—"}</span>}
          </div>
        ))}
      </div>
    </InsightCard>
  );
}
