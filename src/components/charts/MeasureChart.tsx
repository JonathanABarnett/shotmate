import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AreaFillDef, CHART, ChartTip, CROSSHAIR, gridProps, niceTicks, paddedDomain, referenceLabel, timeAxisProps, tsTicks, valueAxisProps } from "./chrome";
import type { SparkPoint } from "./Sparkline";

/** a tape moves in fractions of an inch — keep the axis close to the readings */
const MIN_PAD = 0.5;

export interface MeasureTarget {
  value: number;
  label: string;
}

interface Props {
  /** chronological tape readings, already in display units */
  points: SparkPoint[];
  unitLabel: string;
  /** where this measure is projected to land — drawn as the dashed line */
  target?: MeasureTarget;
  /** stretch the y-axis down to the target line; off = fit to the readings */
  includeTarget?: boolean;
  height?: number;
}

/** One body measurement over time, with the line it's headed for. */
export default function MeasureChart({ points, unitLabel, target, includeTarget = true, height = 220 }: Props) {
  if (points.length === 0) return null;

  const domain = paddedDomain(points.map((p) => p.value), includeTarget ? target?.value : undefined, MIN_PAD);
  const targetVisible = target != null && target.value >= domain[0] && target.value <= domain[1];
  const ticks = tsTicks(points[0].ts, points[points.length - 1].ts);

  return (
    <div className="chart-box">
      <ResponsiveContainer width="100%" height={height}>
        <AreaChart data={points} margin={{ top: 10, right: 10, bottom: 0, left: 0 }}>
          <AreaFillDef id="measure-fill" color={CHART.body} />
          <CartesianGrid {...gridProps} />
          <XAxis {...timeAxisProps(ticks)} />
          <YAxis
            {...valueAxisProps(40)}
            domain={domain}
            ticks={niceTicks(domain[0], domain[1])}
            tickFormatter={(v: number) => `${Math.round(v)}`}
          />
          {targetVisible && (
            <ReferenceLine
              y={target.value}
              stroke={CHART.reference}
              strokeDasharray="6 5"
              strokeWidth={1.5}
              label={referenceLabel(target.label, "insideBottomRight")}
            />
          )}
          <Tooltip content={<ChartTip color={CHART.body} unitLabel={unitLabel} dateOnly />} cursor={CROSSHAIR} isAnimationActive={false} />
          <Area
            type="monotone"
            dataKey="value"
            stroke={CHART.body}
            strokeWidth={2}
            strokeLinecap="round"
            fill="url(#measure-fill)"
            dot={{ r: 3, fill: CHART.body, stroke: CHART.surface, strokeWidth: 2 }}
            activeDot={{ r: 5, fill: CHART.body, stroke: CHART.surface, strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
