import { useState, type CSSProperties } from "react";
import type { AppData, Unit } from "../../types";
import { fmtLength, lengthUnit } from "../../lib/measures";
import { HEALTHY_BMI_MAX, previewStops, projectTape, tapeOutlook, tapeTarget, waistMarker, type TapeOutlook, type WaistMarker } from "../../lib/tapeTargets";
import { bmi, fmtWeight } from "../../lib/weight";
import TapeTrack from "./TapeTrack";

const NEEDS_TARGET = "Set a goal weight or your height in Settings and each measurement gets a place to land.";
const NEEDS_HISTORY = "A few more tape check-ins alongside your weigh-ins and each measurement gets a line to follow.";

interface PreviewProps {
  /** weights the slider steps through, today's first and the target last */
  stops: number[];
  index: number;
  onChange: (index: number) => void;
  unit: Unit;
  heightIn?: number;
  targetName: string;
}

/** The weight being previewed, its BMI, and the slider that walks it from today to the target. */
function WeightPreview({ stops, index, onChange, unit, heightIn, targetName }: PreviewProps) {
  const last = stops.length - 1;
  const weight = fmtWeight(stops[index], unit);
  const bmiValue = bmi(stops[index], heightIn);
  const bmiText = bmiValue != null ? `BMI ${bmiValue.toFixed(1)}` : undefined;

  return (
    <div className="tape-preview">
      <div className="tape-preview-readout">
        <strong>{weight}</strong>
        {bmiText && <span>{bmiText}</span>}
        {index === last && <span className="pill-note violet">{targetName}</span>}
      </div>
      {last > 0 && (
        <>
          <input
            type="range"
            className="meter-slider violet"
            min={0}
            max={last}
            step={1}
            value={index}
            aria-label="Preview weight"
            aria-valuetext={bmiText ? `${weight}, ${bmiText}` : weight}
            style={{ "--pct": `${(index / last) * 100}%` } as CSSProperties}
            onChange={(e) => onChange(Number(e.target.value))}
          />
          <div className="row-between tape-preview-ends">
            <span>Now · {fmtWeight(stops[0], unit)}</span>
            <span>
              {targetName} · {fmtWeight(stops[last], unit)}
            </span>
          </div>
        </>
      )}
    </div>
  );
}

function markerNote(marker: WaistMarker, unit: Unit): string {
  const line = `${fmtLength(marker.limitIn, unit)} ${lengthUnit(unit)}`;
  const tape = marker.label.toLowerCase();
  const guideline = "the one tape number with a health guideline behind it";
  if (marker.currentIn <= marker.limitIn) return `Your ${tape} is under half your height (${line}) — ${guideline}.`;
  const crossing = marker.crossesAtLbs != null ? ` and is on course to cross it near ${fmtWeight(marker.crossesAtLbs, unit)}` : "";
  return `Half your height is ${line} — ${guideline}. Your ${tape} reads ${fmtLength(marker.currentIn, unit)} ${lengthUnit(unit)} today${crossing}.`;
}

function TapeProjection({ data, outlook }: { data: AppData; outlook: TapeOutlook }) {
  const { unit, heightIn } = data.settings;
  const stops = previewStops(outlook.currentLbs, outlook.target.lbs, unit);
  const [picked, setPicked] = useState<number>();
  const index = Math.min(picked ?? stops.length - 1, stops.length - 1);

  const atTarget = projectTape(outlook.fits, outlook.target.lbs);
  const preview = projectTape(outlook.fits, stops[index]);
  const marker = waistMarker(outlook, heightIn);
  const pooled = Object.values(preview).some((estimate) => estimate.pooled);

  return (
    <>
      <WeightPreview
        stops={stops}
        index={index}
        onChange={setPicked}
        unit={unit}
        heightIn={heightIn}
        targetName={outlook.target.source === "goal" ? "Goal" : `BMI ${HEALTHY_BMI_MAX}`}
      />
      {outlook.fits.map((fit) => (
        <TapeTrack key={fit.key} fit={fit} atTarget={atTarget[fit.key]} preview={preview[fit.key]} unit={unit} />
      ))}
      {marker && <p className="field-hint tape-note">{markerNote(marker, unit)}</p>}
      <p className="field-hint tape-note">
        Straight lines from your own tape check-ins, so read these as ballparks — the shaded zone is the likely range.
        {pooled && " Waist and stomach share one line here: a belly shrinks faster, but it can't end up smaller than the waist."}
      </p>
    </>
  );
}

/** Where the tape is today against where it lands at a lower weight — drag to preview any stop on the way. */
export default function TapeGoalCard({ data }: { data: AppData }) {
  if (data.measures.length === 0) return null;
  const outlook = tapeOutlook(data);

  return (
    <section className="card">
      <div className="card-title-row">
        <div>
          <h3 className="card-title">Tape at a lower BMI</h3>
          <div className="card-sub">Where each measurement lands as the scale drops — from your own check-ins</div>
        </div>
      </div>
      {outlook?.fits.some((fit) => fit.line) ? (
        <TapeProjection data={data} outlook={outlook} />
      ) : (
        <p className="field-hint">{tapeTarget(data.settings) ? NEEDS_HISTORY : NEEDS_TARGET}</p>
      )}
    </section>
  );
}
