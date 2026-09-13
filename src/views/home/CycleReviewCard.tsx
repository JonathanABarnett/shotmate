import type { AppData } from "../../types";
import { fmtDay } from "../../lib/dates";
import { cycleReview } from "../../lib/insights";
import { signedWeight } from "../../lib/format";

interface RowProps {
  label: string;
  value: string;
  delta?: string;
  deltaClass?: string;
}

function ReviewRow({ label, value, delta, deltaClass }: RowProps) {
  return (
    <div className="review-row">
      <span className="review-label">{label}</span>
      <span className="review-value">{value}</span>
      <span className={`review-delta ${deltaClass ?? ""}`}>{delta ?? ""}</span>
    </div>
  );
}

const vsPrev = (prev: number | undefined, unit = "") => (prev == null ? undefined : `prior: ${prev}${unit}`);

/** The "how's it going?" digest: this shot cycle next to the previous one. */
export default function CycleReviewCard({ data }: { data: AppData }) {
  const review = cycleReview(data);
  if (!review) return null;
  const unit = data.settings.unit;
  const { weightChangeLbs: w, prevWeightChangeLbs: pw } = review;

  return (
    <section className="card">
      <div className="card-title-row">
        <div>
          <h3 className="card-title">This cycle · day {review.daysIn + 1}</h3>
          <div className="card-sub">{review.doseMg} mg · shot on {fmtDay(review.cycleStart)}</div>
        </div>
      </div>
      <p className="field-hint">{review.previousCycleStart != null
        ? `First ${review.comparedDays} ${review.comparedDays === 1 ? "day" : "days"} of each cycle · compared with ${fmtDay(review.previousCycleStart)} at ${review.doseMg} mg.${review.comparedDays === review.daysIn + 1 ? " Today is still in progress." : ""}`
        : "Your recorded days so far. A previous cycle at this dose will appear here when available."}</p>
      <div className="spacer-8" />
      <ReviewRow
        label="Weight"
        value={w != null ? signedWeight(w, unit) : "—"}
        delta={pw != null ? `prior: ${signedWeight(pw, unit)}` : undefined}
      />
      <ReviewRow
        label="Active minutes"
        value={`${review.activeMinutes} min`}
        delta={vsPrev(review.prevActiveMinutes, " min")}
        deltaClass={review.prevActiveMinutes != null && review.activeMinutes > review.prevActiveMinutes ? "delta-down" : ""}
      />
      <ReviewRow
        label="Protein goal"
        value={review.proteinDaysTracked > 0 ? `${review.proteinDaysHit}/${review.proteinDaysTracked} days` : "—"}
      />
      <ReviewRow
        label="Symptom days"
        value={review.effectCount != null ? `${review.effectCount}/${review.effectTrackedDays} logged` : "—"}
        delta={review.prevEffectCount != null ? `prior: ${review.prevEffectCount}/${review.prevEffectTrackedDays} logged` : undefined}
      />
      <ReviewRow label="Wins" value={`${review.winCount} 🎉`} />
      <p className="field-hint">Unlogged symptoms stay unknown. Weight compares recorded baselines and end days; see Trends → Shot cycles for details.</p>
    </section>
  );
}
