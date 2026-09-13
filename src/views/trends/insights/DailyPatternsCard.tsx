import type { AppData } from "../../../types";
import { dailyPatterns } from "../../../lib/dailyEncouragement";
import { fmtDay } from "../../../lib/dates";
import InsightCard from "../../../components/InsightCard";

export default function DailyPatternsCard({ data, now = Date.now() }: { data: AppData; now?: number }) {
  const { symptomFree, foodNoise } = dailyPatterns(data, now);
  if (!symptomFree && !foodNoise) return null;

  return (
    <InsightCard emoji="🌤️" title="From your daily log" sub="Small observations from the days you recorded">
      {symptomFree && (
        <div style={{ marginTop: 12 }}>
          <p style={{ margin: 0 }}>
            <strong>{symptomFree.days} of {symptomFree.loggedDays} logged days</strong> had only “Feeling fine” entries.
          </p>
          <p className="tiny muted" style={{ margin: "4px 0 0" }}>
            Past {symptomFree.windowDays} days, including today. Days without a symptom check-in stay unknown.
          </p>
        </div>
      )}
      {foodNoise && (
        <div style={{ marginTop: 12 }}>
          <p style={{ margin: 0 }}>
            <strong>Food noise: {foodNoise.previousMean.toFixed(1)} → {foodNoise.recentMean.toFixed(1)} / 5</strong>
          </p>
          <p className="tiny muted" style={{ margin: "4px 0 0" }}>
            Earlier: {foodNoise.previousDays} of {foodNoise.windowDays} days logged.
            {" "}Recent: {foodNoise.recentDays} of {foodNoise.windowDays} days logged.
            {" "}{fmtDay(foodNoise.previousStart)}–{fmtDay(foodNoise.recentEnd)}; today is still in progress.
          </p>
          <p className="tiny muted" style={{ margin: "4px 0 0" }}>
            Each day's average counts equally. Different logged days can affect the comparison.
          </p>
        </div>
      )}
    </InsightCard>
  );
}
