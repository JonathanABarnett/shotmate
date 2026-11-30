import type { Unit } from "../../types";
import { fmtLength, lengthUnit, toDisplayLength } from "../../lib/measures";
import type { TapeEstimate, TapeFit } from "../../lib/tapeTargets";

/** A personal marker as the track shows it. */
export interface TrackMarker {
  id: string;
  label: string;
  inches: number;
  reached: boolean;
  /** the weight and date it lands, or what's left */
  detail: string;
}

interface Props {
  fit: TapeFit;
  /** where this measure lands at the target weight — the far end of the track */
  atTarget?: TapeEstimate;
  /** where it lands at the weight being previewed — the marker */
  preview?: TapeEstimate;
  unit: Unit;
  markers: TrackMarker[];
  onEditMarker: (id: string) => void;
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
export default function TapeTrack({ fit, atTarget, preview, unit, markers, onEditMarker }: Props) {
  const lu = lengthUnit(unit);
  const now = fmtLength(fit.currentIn, unit);
  const from = Math.max(fit.startIn, fit.currentIn);
  const to = atTarget ? Math.min(atTarget.lowIn, fit.currentIn) : from;
  const landing = atTarget && preview && from - to >= MIN_TRAVEL_IN ? preview : undefined;
  const pct = (inches: number) => Math.max(0, Math.min(1, (from - inches) / (from - to))) * 100;
  const toGo = landing ? fit.currentIn - landing.inches : 0;
  const ahead = markers.filter((m) => !m.reached && m.inches > to && m.inches < from);

  return (
    <div className="tape-row">
      <div className="tape-row-head">
        <span className="tape-name">{fit.label}</span>
        <span className="tape-figures">
          {now}
          {landing && (
            <>
              {" "}
              <span className="tape-arrow">→</span> ≈{fmtLength(landing.inches, unit)}
            </>
          )}
          <small>{lu}</small>
        </span>
      </div>
      {landing && (
        <div
          className="tape-track"
          role="img"
          aria-label={`${fit.label}: ${now} ${lu} now, about ${fmtLength(landing.inches, unit)} ${lu} at the previewed weight`}
        >
          <div className="tape-track-fill" style={{ width: `${pct(fit.currentIn)}%` }} />
          <div className="tape-track-range" style={{ left: `${pct(landing.highIn)}%`, width: `${pct(landing.lowIn) - pct(landing.highIn)}%` }} />
          {ahead.map((m) => (
            <div key={m.id} className="tape-track-tick" style={{ left: `${pct(m.inches)}%` }} />
          ))}
          <div className="tape-track-mark" style={{ left: `${pct(landing.inches)}%` }} />
        </div>
      )}
      <div className="tape-row-foot">
        <span>{startCaption(fit, unit)}</span>
        <span>
          {landing
            ? toDisplayLength(toGo, unit) >= SHOWN_STEP
              ? `≈${diff(toGo, unit)} to go`
              : "about where you are"
            : atTarget
              ? "holding steady"
              : "no line to follow yet"}
        </span>
      </div>
      {markers.map((m) => (
        <button key={m.id} className={`tape-marker${m.reached ? " reached" : ""}`} onClick={() => onEditMarker(m.id)}>
          <span>
            {m.reached ? "✓" : "◆"} {m.label} · {fmtLength(m.inches, unit)} {lu}
          </span>
          <span>{m.detail}</span>
        </button>
      ))}
    </div>
  );
}
