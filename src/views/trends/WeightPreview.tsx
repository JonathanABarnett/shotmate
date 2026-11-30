import type { CSSProperties } from "react";
import type { Unit } from "../../types";
import { fmtDay } from "../../lib/dates";
import { bmi, fmtWeight } from "../../lib/weight";

interface Props {
  /** weights the slider steps through, today's first and the target last */
  stops: number[];
  index: number;
  onChange: (index: number) => void;
  unit: Unit;
  heightIn?: number;
  targetName: string;
  /** when the trend reaches the previewed weight, if it's falling */
  etaTs?: number;
}

/** The weight being previewed — its BMI and rough date — and the slider that walks it from today to the target. */
export default function WeightPreview({ stops, index, onChange, unit, heightIn, targetName, etaTs }: Props) {
  const last = stops.length - 1;
  const weight = fmtWeight(stops[index], unit);
  const bmiValue = bmi(stops[index], heightIn);
  const facts = [...(bmiValue != null ? [`BMI ${bmiValue.toFixed(1)}`] : []), ...(etaTs != null ? [`around ${fmtDay(etaTs)}`] : [])];

  return (
    <div className="tape-preview">
      <div className="tape-preview-readout">
        <strong>{weight}</strong>
        {facts.map((fact) => (
          <span key={fact}>{fact}</span>
        ))}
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
            aria-valuetext={[weight, ...facts].join(", ")}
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
