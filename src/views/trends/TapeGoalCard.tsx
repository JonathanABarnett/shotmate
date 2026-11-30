import { useState } from "react";
import type { AppData, TapeMarker, Unit } from "../../types";
import { fmtDay } from "../../lib/dates";
import { etaForWeight } from "../../lib/forecast";
import { fmtLength, lengthUnit, toDisplayLength } from "../../lib/measures";
import {
  HEALTHY_BMI_MAX,
  markerOutlooks,
  previewStops,
  projectTape,
  tapeOutlook,
  tapeTarget,
  waistMarker,
  type MarkerOutlook,
  type TapeOutlook,
  type WaistMarker,
} from "../../lib/tapeTargets";
import { fmtWeight } from "../../lib/weight";
import TapeTrack, { type TrackMarker } from "./TapeTrack";
import WeightPreview from "./WeightPreview";

const NEEDS_TARGET = "Set a goal weight or your height in Settings and each measurement gets a place to land.";
const NEEDS_HISTORY = "A few more tape check-ins alongside your weigh-ins and each measurement gets a line to follow.";

function waistNote(marker: WaistMarker, unit: Unit): string {
  const lu = lengthUnit(unit);
  const line = `${fmtLength(marker.limitIn, unit)} ${lu}`;
  const tape = marker.label.toLowerCase();
  const guideline = "the one tape number with a health guideline behind it";
  if (marker.currentIn <= marker.limitIn) return `Your ${tape} is under half your height (${line}) — ${guideline}.`;
  const crossing = marker.crossesAtLbs != null ? ` and is on course to cross it near ${fmtWeight(marker.crossesAtLbs, unit)}` : "";
  return `Half your height is ${line} — ${guideline}. Your ${tape} reads ${fmtLength(marker.currentIn, unit)} ${lu} today${crossing}.`;
}

/** A personal marker's right-hand text: the weight and date it lands, or what's left. */
function markerDetail(m: MarkerOutlook, data: AppData, outlook: TapeOutlook): string {
  const unit = data.settings.unit;
  if (m.reached) return "there";
  if (m.atLbs != null) {
    const eta = etaForWeight(data, m.atLbs);
    return `≈${fmtWeight(m.atLbs, unit)}${eta != null ? ` · ${fmtDay(eta)}` : ""}`;
  }
  const toGo = `${toDisplayLength(m.toGoIn, unit).toFixed(1)} ${lengthUnit(unit)} to go`;
  const projected = outlook.fits.some((fit) => fit.key === m.marker.measure && fit.line);
  return projected ? `${toGo} · past ${fmtWeight(outlook.target.lbs, unit)}` : toGo;
}

interface ProjectionProps {
  data: AppData;
  outlook: TapeOutlook;
  onEditMarker: (marker?: TapeMarker) => void;
}

function TapeProjection({ data, outlook, onEditMarker }: ProjectionProps) {
  const { unit, heightIn, tapeMarkers = [] } = data.settings;
  const stops = previewStops(outlook.currentLbs, outlook.target.lbs, unit);
  const [picked, setPicked] = useState<number>();
  const index = Math.min(picked ?? stops.length - 1, stops.length - 1);

  const atTarget = projectTape(outlook.fits, outlook.target.lbs);
  const preview = projectTape(outlook.fits, stops[index]);
  const etaTs = index > 0 ? etaForWeight(data, stops[index]) : undefined;
  const waist = waistMarker(outlook, heightIn);
  const pooled = Object.values(preview).some((estimate) => estimate.pooled);
  const markers = markerOutlooks(outlook, tapeMarkers);
  const trackMarkers = (key: string): TrackMarker[] =>
    markers.filter((m) => m.marker.measure === key).map((m) => ({ ...m.marker, reached: m.reached, detail: markerDetail(m, data, outlook) }));
  const dated = etaTs != null || markers.some((m) => m.atLbs != null && etaForWeight(data, m.atLbs) != null);

  return (
    <>
      <WeightPreview
        stops={stops}
        index={index}
        onChange={setPicked}
        unit={unit}
        heightIn={heightIn}
        targetName={outlook.target.source === "goal" ? "Goal" : `BMI ${HEALTHY_BMI_MAX}`}
        etaTs={etaTs}
      />
      {outlook.fits.map((fit) => (
        <TapeTrack
          key={fit.key}
          fit={fit}
          atTarget={atTarget[fit.key]}
          preview={preview[fit.key]}
          unit={unit}
          markers={trackMarkers(fit.key)}
          onEditMarker={(id) => onEditMarker(tapeMarkers.find((marker) => marker.id === id))}
        />
      ))}
      {waist && <p className="field-hint tape-note">{waistNote(waist, unit)}</p>}
      <p className="field-hint tape-note">
        Straight lines from your own tape check-ins, so read these as ballparks — the shaded zone is the likely range.
        {pooled && " Waist and stomach share one line here: a belly shrinks faster, but it can't end up smaller than the waist."}
        {dated && " Dates use the slower of your recent and overall pace."}
      </p>
    </>
  );
}

interface Props {
  data: AppData;
  /** open the marker sheet — with a marker to edit it, without to add one */
  onEditMarker: (marker?: TapeMarker) => void;
}

/** Where the tape is today against where it lands at a lower weight — drag to preview any stop on the way. */
export default function TapeGoalCard({ data, onEditMarker }: Props) {
  if (data.measures.length === 0) return null;
  const outlook = tapeOutlook(data);
  const ready = outlook?.fits.some((fit) => fit.line);

  return (
    <section className="card">
      <div className="card-title-row">
        <div>
          <h3 className="card-title">Tape at a lower BMI</h3>
          <div className="card-sub">Where each measurement lands as the scale drops — from your own check-ins</div>
        </div>
        {ready && (
          <button className="chip" onClick={() => onEditMarker()}>
            ＋ Marker
          </button>
        )}
      </div>
      {outlook && ready ? (
        <TapeProjection data={data} outlook={outlook} onEditMarker={onEditMarker} />
      ) : (
        <p className="field-hint">{tapeTarget(data.settings) ? NEEDS_HISTORY : NEEDS_TARGET}</p>
      )}
    </section>
  );
}
