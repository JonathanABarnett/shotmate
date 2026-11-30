import type { AppData, MeasureKey, Settings, TapeMarker, Unit, WeightEntry } from "../types";
import { DAY } from "./dates";
import { mean } from "./insights/shared";
import { trendWeightLbs } from "./insights/noiseTrend";
import { MEASURES, measureSeries } from "./measures";
import { fromDisplayWeight, lbsAtBmi, toDisplayWeight } from "./weight";

/** Top of the healthy BMI range — the stand-in target until a goal weight is set. */
export const HEALTHY_BMI_MAX = 24.9;

/** a tape reading is paired with the weigh-ins this close to it */
const PAIR_WINDOW_DAYS = 3.5;
const MIN_PAIRS = 4;
/** the scale has to travel this far before a tape-per-pound slope means anything */
const MIN_SPAN_LBS = 8;
/** a tape reads to about a quarter inch — a fit can't claim to be tighter than that */
const MIN_RESIDUAL_IN = 0.25;
/** half-width of the likely range, in standard errors */
const RANGE_SE = 1.5;

export interface TapeTarget {
  lbs: number;
  source: "goal" | "healthyBmi";
}

/** The weight the tape is projected to: the goal, or the top of the healthy BMI range without one. */
export function tapeTarget(settings: Settings): TapeTarget | undefined {
  if (settings.goalLbs != null) return { lbs: settings.goalLbs, source: "goal" };
  const lbs = lbsAtBmi(HEALTHY_BMI_MAX, settings.heightIn);
  return lbs != null ? { lbs, source: "healthyBmi" } : undefined;
}

/** One measure's straight line against the scale. */
interface TapeLine {
  /** inches per pound — positive while the tape shrinks with the scale */
  slope: number;
  meanLbs: number;
  meanIn: number;
  pairs: number;
  /** how far the paired weights spread around their mean: Σ(lbs − mean)² */
  spread: number;
  /** typical miss of a reading from the line, in inches */
  residualIn: number;
}

export interface TapeFit {
  key: MeasureKey;
  label: string;
  startIn: number;
  currentIn: number;
  /** undefined until enough check-ins have moved with the scale to draw a line */
  line?: TapeLine;
}

interface Pair {
  lbs: number;
  inches: number;
}

/** The scale's reading around a moment: the mean of the weigh-ins within a few days of it. */
function weightAround(weights: WeightEntry[], ts: number): number | undefined {
  return mean(weights.filter((w) => Math.abs(w.ts - ts) <= PAIR_WINDOW_DAYS * DAY).map((w) => w.lbs));
}

function fitLine(pairs: Pair[]): TapeLine | undefined {
  if (pairs.length < MIN_PAIRS) return undefined;
  const weights = pairs.map((p) => p.lbs);
  if (Math.max(...weights) - Math.min(...weights) < MIN_SPAN_LBS) return undefined;

  const meanLbs = mean(weights)!;
  const meanIn = mean(pairs.map((p) => p.inches))!;
  let spread = 0;
  let cross = 0;
  for (const p of pairs) {
    spread += (p.lbs - meanLbs) ** 2;
    cross += (p.lbs - meanLbs) * (p.inches - meanIn);
  }
  const slope = cross / spread;
  if (!(slope > 0)) return undefined;

  const misses = pairs.reduce((sum, p) => sum + (p.inches - meanIn - slope * (p.lbs - meanLbs)) ** 2, 0);
  const residualIn = Math.max(MIN_RESIDUAL_IN, Math.sqrt(misses / (pairs.length - 2)));
  return { slope, meanLbs, meanIn, pairs: pairs.length, spread, residualIn };
}

/** Every measure on record, with its line against the scale once the data can carry one. */
export function tapeFits(data: AppData): TapeFit[] {
  return MEASURES.flatMap(({ key, label }) => {
    const series = measureSeries(data.measures, key);
    if (series.length === 0) return [];
    const pairs = series.flatMap((p): Pair[] => {
      const lbs = weightAround(data.weights, p.ts);
      return lbs == null ? [] : [{ lbs, inches: p.inches }];
    });
    return [{ key, label, startIn: series[0].inches, currentIn: series.at(-1)!.inches, line: fitLine(pairs) }];
  });
}

export interface TapeEstimate {
  inches: number;
  /** the likely range around the estimate — wider the further it reaches past the data */
  lowIn: number;
  highIn: number;
  /** waist and stomach carried on as one line (see poolTorso) */
  pooled?: boolean;
}

interface Point {
  inches: number;
  /** standard error of the line at this weight */
  se: number;
  pooled?: boolean;
}

type ByMeasure<T> = Partial<Record<MeasureKey, T>>;

function pointAt(line: TapeLine, lbs: number): Point {
  const dx = lbs - line.meanLbs;
  return { inches: line.meanIn + line.slope * dx, se: line.residualIn * Math.sqrt(1 / line.pairs + dx ** 2 / line.spread) };
}

/**
 * Waist is the narrowest point, so navel girth can't end up under it. A belly shrinks faster than
 * the waist, so the two lines cross; past that they carry on as one, each weighted by how sure it is.
 * Skipped when the user's own tape already reads stomach under waist.
 */
function poolTorso(points: ByMeasure<Point>, fits: TapeFit[]): void {
  const { waist, stomach } = points;
  if (!waist || !stomach || stomach.inches >= waist.inches) return;
  const current = (key: MeasureKey) => fits.find((f) => f.key === key)!.currentIn;
  if (current("stomach") < current("waist")) return;

  const waistWeight = 1 / waist.se ** 2;
  const stomachWeight = 1 / stomach.se ** 2;
  const total = waistWeight + stomachWeight;
  const pooled: Point = {
    inches: (waist.inches * waistWeight + stomach.inches * stomachWeight) / total,
    se: Math.sqrt(1 / total),
    pooled: true,
  };
  points.waist = pooled;
  points.stomach = pooled;
}

/** Where each fitted measure lands at a weight — the user's own tape-per-pound, carried along the scale. */
export function projectTape(fits: TapeFit[], lbs: number): ByMeasure<TapeEstimate> {
  const points: ByMeasure<Point> = {};
  for (const fit of fits) {
    if (fit.line) points[fit.key] = pointAt(fit.line, lbs);
  }
  poolTorso(points, fits);

  const estimates: ByMeasure<TapeEstimate> = {};
  for (const fit of fits) {
    const p = points[fit.key];
    if (p) estimates[fit.key] = { inches: p.inches, lowIn: p.inches - RANGE_SE * p.se, highIn: p.inches + RANGE_SE * p.se, pooled: p.pooled };
  }
  return estimates;
}

export interface TapeOutlook {
  target: TapeTarget;
  /** today's weight on the 7-day trend */
  currentLbs: number;
  fits: TapeFit[];
}

/** Everything the tape-vs-target views need — undefined until there's a target, a weight, and a tape reading. */
export function tapeOutlook(data: AppData, now = Date.now()): TapeOutlook | undefined {
  const target = tapeTarget(data.settings);
  const currentLbs = trendWeightLbs(data, now);
  const fits = tapeFits(data);
  if (!target || currentLbs == null || fits.length === 0) return undefined;
  return { target, currentLbs, fits };
}

/** Whole-unit weights from today's trend down to the target — the stops of the preview slider. */
export function previewStops(currentLbs: number, targetLbs: number, unit: Unit): number[] {
  const target = toDisplayWeight(targetLbs, unit);
  const stops: number[] = [];
  for (let shown = Math.round(toDisplayWeight(currentLbs, unit)); shown > target + 1e-9; shown--) {
    stops.push(fromDisplayWeight(shown, unit));
  }
  return [...stops, targetLbs];
}

/** The weight where a measure's projection first reaches a tape reading, scanning down from today to the target weight. */
export function crossingLbs(outlook: TapeOutlook, key: MeasureKey, inches: number): number | undefined {
  for (let lbs = Math.floor(outlook.currentLbs); lbs >= outlook.target.lbs; lbs--) {
    const estimate = projectTape(outlook.fits, lbs)[key];
    if (!estimate) return undefined;
    if (estimate.inches <= inches) return lbs;
  }
  return undefined;
}

export interface MarkerOutlook {
  marker: TapeMarker;
  /** the latest reading is at or under the marker */
  reached: boolean;
  /** inches still to lose — zero once reached */
  toGoIn: number;
  /** the weight where the projection gets there — undefined when reached, unprojected, or past the target weight */
  atLbs?: number;
}

/** Each personal marker on a measured tape, nearest first: reached yet, how far, and the weight that gets there. */
export function markerOutlooks(outlook: TapeOutlook, markers: TapeMarker[]): MarkerOutlook[] {
  return markers
    .flatMap((marker): MarkerOutlook[] => {
      const fit = outlook.fits.find((f) => f.key === marker.measure);
      if (!fit) return [];
      const toGoIn = Math.max(0, fit.currentIn - marker.inches);
      const reached = toGoIn === 0;
      return [{ marker, reached, toGoIn, atLbs: reached ? undefined : crossingLbs(outlook, marker.measure, marker.inches) }];
    })
    .sort((a, b) => b.marker.inches - a.marker.inches);
}

export interface WaistMarker {
  /** the tape it's read on: navel level when that's tracked, the waist otherwise */
  key: MeasureKey;
  label: string;
  limitIn: number;
  currentIn: number;
  /** the weight where the projection first slips under the line — undefined when it's met or out of reach */
  crossesAtLbs?: number;
}

/** Waist under half your height — the one tape number with a health guideline behind it. */
export function waistMarker(outlook: TapeOutlook, heightIn: number | undefined): WaistMarker | undefined {
  if (!heightIn || heightIn <= 0) return undefined;
  const fit = outlook.fits.find((f) => f.key === "stomach") ?? outlook.fits.find((f) => f.key === "waist");
  if (!fit) return undefined;

  const limitIn = heightIn / 2;
  const marker: WaistMarker = { key: fit.key, label: fit.label, limitIn, currentIn: fit.currentIn };
  return fit.currentIn <= limitIn ? marker : { ...marker, crossesAtLbs: crossingLbs(outlook, fit.key, limitIn) };
}
