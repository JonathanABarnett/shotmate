import type { Unit } from "../../types";
import { fmtLength, lengthUnit, toDisplayLength } from "../../lib/measures";
import type { TapeEstimate, TapeFit } from "../../lib/tapeTargets";

interface Props {
  fit: TapeFit;
  /** where this measure lands at the target weight — the far end of the track */
  atTarget?: TapeEstimate;
  /** where it lands at the weight being previewed — the marker */
  preview?: TapeEstimate;
  unit: Unit;
}

/** a track shorter than this has nowhere to go */
const MIN_TRAVEL_IN = 0.1;
const SHOWN_STEP = 0.05;

const diff = (inches: number, unit: Unit) => Math.abs(toDisplayLength(inches, unit)).toFixed(1);

function startCaption(fit: TapeFit, unit: Unit): string {
  const change = fit.currentIn - fit.startIn;
  const start = `${fmtLength(fit.startIn, unit)} start`;
  if (Math.abs(toDisplayLength(change, unit)) < SHOWN_STEP) return start;
  return `${start} · ${change < 0 ? "↓" : "↑"}${diff(change, unit)}`;
}

/** One measure: its first reading on the left, the target weight on the right, today filled in between. */
export default function TapeTrack({ fit, atTarget, preview, unit }: Props) {
  const lu = lengthUnit(unit);
  const now = fmtLength(fit.currentIn, unit);
  const from = Math.max(fit.startIn, fit.currentIn);
  const to = atTarget ? Math.min(atTarget.lowIn, fit.currentIn) : from;

  if (!atTarget || !preview || from - to < MIN_TRAVEL_IN) {
    return (
      <div className="tape-row">
        <div className="tape-row-head">
          <span className="tape-name">{fit.label}</span>
          <span className="tape-figures">
            {now}
            <small>{lu}</small>
          </span>
        </div>
        <div className="tape-row-foot">
          <span>{startCaption(fit, unit)}</span>
          <span>{atTarget ? "holding steady" : "no line to follow yet"}</span>
        </div>
      </div>
    );
  }

  const pct = (inches: number) => Math.max(0, Math.min(1, (from - inches) / (from - to))) * 100;
  const toGo = fit.currentIn - preview.inches;
  const landing = fmtLength(preview.inches, unit);

  return (
    <div className="tape-row">
      <div className="tape-row-head">
        <span className="tape-name">{fit.label}</span>
        <span className="tape-figures">
          {now} <span className="tape-arrow">→</span> ≈{landing}
          <small>{lu}</small>
        </span>
      </div>
      <div className="tape-track" role="img" aria-label={`${fit.label}: ${now} ${lu} now, about ${landing} ${lu} at the previewed weight`}>
        <div className="tape-track-fill" style={{ width: `${pct(fit.currentIn)}%` }} />
        <div className="tape-track-range" style={{ left: `${pct(preview.highIn)}%`, width: `${pct(preview.lowIn) - pct(preview.highIn)}%` }} />
        <div className="tape-track-mark" style={{ left: `${pct(preview.inches)}%` }} />
      </div>
      <div className="tape-row-foot">
        <span>{startCaption(fit, unit)}</span>
        <span>{toDisplayLength(toGo, unit) >= SHOWN_STEP ? `≈${diff(toGo, unit)} to go` : "about where you are"}</span>
      </div>
    </div>
  );
}
