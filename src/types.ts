export type Unit = "lbs" | "kg";

export type SiteId = "ab-l" | "ab-r" | "th-l" | "th-r" | "arm-l" | "arm-r";

export interface Shot {
  id: string;
  ts: number; // epoch ms
  doseMg: number;
  site: SiteId;
  note?: string;
}

export interface WeightEntry {
  id: string;
  ts: number;
  lbs: number; // canonical — converted for display when unit is kg
  note?: string;
}

export type Severity = 1 | 2 | 3;

export interface EffectEntry {
  id: string;
  ts: number;
  effects: string[];
  severity: Severity;
  note?: string;
  /** A daily symptom summary, separate from individually timed symptom entries. */
  checkinDay?: number;
}

export type MeasureKey = "chest" | "waist" | "stomach" | "hips" | "arm" | "thigh";

export interface MeasurementEntry {
  id: string;
  ts: number;
  /** inches canonical — converted for display when unit is kg/cm */
  valuesIn: Partial<Record<MeasureKey, number>>;
  note?: string;
}

/** Where a photo's fixed-frame crops center, 0..1 per axis (like CSS object-position). */
export interface PhotoFocus {
  x: number;
  y: number;
}

/** Photo pixels live in IndexedDB under the same id — only metadata sits here. */
export interface PhotoEntry {
  id: string;
  ts: number;
  note?: string;
  focus?: PhotoFocus;
  /** crop zoom around the focal point (1 = plain cover crop) — for lining photos up between weeks */
  zoom?: number;
}

/** A non-scale victory. */
export interface WinEntry {
  id: string;
  ts: number;
  text: string;
}

/** Whether the "I'm full" signal showed up at a meal that ran long. */
export type FullSignal = "missed" | "ignored";

/** A meal that ran past full — logged only on the days it happens. */
export interface PastFullEntry {
  id: string;
  ts: number;
  signal?: FullSignal;
  /** what was going on — tags from PAST_FULL_REASONS */
  reasons: string[];
  note?: string;
}

/** A tape reading worth aiming at — "Medium shirts" at a 40.5″ chest. */
export interface TapeMarker {
  id: string;
  label: string;
  measure: MeasureKey;
  /** inches canonical, like every tape value */
  inches: number;
}

export type ActivityType = "run" | "walk" | "ride" | "strength" | "other";

/** C25K context is entered by the user, never inferred from workout duration. */
export interface C25kSession {
  week: number;
  session?: number;
  outcome: "completed" | "adapted";
  /** Longest continuous running interval, explicitly recorded. */
  longestRunMinutes?: number;
  felt?: Scale5;
  intervals?: string;
}

export interface ActivityEntry {
  id: string;
  ts: number;
  type: ActivityType;
  minutes: number;
  /** miles canonical — shown as km for kg users */
  distanceMi?: number;
  note?: string;
  /** set when the entry came from a MapMyRun CSV import */
  imported?: boolean;
  /** null records an explicit removal; undefined also supports older snapshots. */
  c25k?: C25kSession | null;
}

export type VitalKey = "systolic" | "diastolic" | "restingHr" | "a1c" | "fastingGlucose" | "ldl" | "hdl" | "triglycerides";

/** A labs/vitals check-in — fill in whichever values you have. */
export interface VitalsEntry {
  id: string;
  ts: number;
  values: Partial<Record<VitalKey, number>>;
  note?: string;
}

/** One day's running fuel totals (day = local start-of-day ms). */
export interface DailyIntake {
  id: string;
  day: number;
  proteinG: number;
  waterFlOz: number;
  /** the day's calorie total — typed in or imported from Lose It */
  kcal?: number;
}

export type Scale5 = 1 | 2 | 3 | 4 | 5;

export type CheckinSlot = "morning" | "afternoon" | "evening";

/** One hunger/energy reading — at most one per slot per day. */
export interface CheckinMoment {
  hunger?: Scale5;
  energy?: Scale5;
  foodNoise?: Scale5;
}

/** A day's check-ins (day = local start-of-day ms): sleep once, hunger/energy per time of day. */
export interface CheckinEntry {
  id: string;
  day: number;
  /** last night's sleep quality */
  sleep?: Scale5;
  note?: string;
  slots?: Partial<Record<CheckinSlot, CheckinMoment>>;
  /** pre-slot readings with no time of day — old entries only; read via momentsOf() */
  hunger?: Scale5;
  energy?: Scale5;
}

/** Combined history row; the underlying daily records remain in their own collections. */
export interface DailyLogEntry {
  id: string;
  ts: number;
  day: number;
  checkin?: CheckinEntry;
  intake?: DailyIntake;
  effect?: EffectEntry;
}

export type ThemePref = "auto" | "light" | "dark";
export type CrewStyle = "quiet" | "balanced" | "lively";

/** Optional Home cards the user can hide in Settings → Appearance. */
export type HomeCardKey = "checkin" | "cycle" | "intake" | "goal" | "photos" | "crew" | "c25k" | "recap";

export type BodyType = "neutral" | "slim" | "broad" | "curvy";

export interface Settings {
  name: string;
  medKey: string;
  customMedName?: string;
  customHalfLifeH?: number;
  scheduleDays: number;
  plannedDoseMg: number;
  unit: Unit;
  goalLbs?: number;
  startLbs?: number;
  heightIn?: number;
  /** vial concentration for compounded meds — enables the draw calculator */
  vialMgPerMl?: number;
  /** mg on hand when the user last recorded their supply */
  supplyMg?: number;
  /** when supplyMg was recorded; shots after this count against it */
  supplySetTs?: number;
  /** what the recorded supply cost, for per-week / per-mg figures */
  supplyCostUsd?: number;
  /** days before running out that you want to reorder by */
  reorderLeadDays?: number;
  theme?: ThemePref;
  /** silhouette used by the body snapshot and the injection-site picker */
  bodyType?: BodyType;
  /** show the site picker as you look down at yourself (your left on the left) */
  siteMapMirror?: boolean;
  /** Home cards the user chose to hide */
  hiddenHomeCards?: HomeCardKey[];
  crewStyle?: CrewStyle;
  crewMutedIds?: string[];
  crewFavoriteIds?: string[];
  /** Personal context for the fictional cast; this does not change medical records. */
  crewStartLabel?: string;
  crewC25k?: boolean;
  /** Optional manual week override; otherwise follow the latest recorded C25K session. */
  c25kWeek?: number;
  c25kStatus?: "active" | "paused" | "complete";
  c25kFocus?: string;
  proteinGoalG?: number;
  waterGoalFlOz?: number;
  /** daily calorie budget, e.g. from Lose It — display only */
  calorieBudgetKcal?: number;
  /** slim the fuel card to just calories — for folks not tracking protein/water right now */
  calorieOnlyFuel?: boolean;
  /** weight chart y-axis anchored to the goal line (default: fit to the data, so progress is visible) */
  weightChartGoal?: boolean;
  /** personal tape targets drawn on the tape projection */
  tapeMarkers?: TapeMarker[];
  /** the date the forecast card projects to — an event worth aiming at */
  forecastDate?: number;
  /** the vial's beyond-use date from the pharmacy label — not reliable past it, whatever's left */
  vialBudTs?: number;
}

export interface AppData {
  v: 1;
  onboarded: boolean;
  sample?: boolean;
  settings: Settings;
  shots: Shot[];
  weights: WeightEntry[];
  effects: EffectEntry[];
  measures: MeasurementEntry[];
  photos: PhotoEntry[];
  wins: WinEntry[];
  pastFull: PastFullEntry[];
  intake: DailyIntake[];
  activities: ActivityEntry[];
  checkins: CheckinEntry[];
  vitals: VitalsEntry[];
  /** achievement keys already celebrated, so unlock toasts fire once */
  seenAchievements: string[];
  /** last local change, ms — drives last-write-wins sync */
  updatedAt?: number;
}

export type Entry =
  | { kind: "daily"; item: DailyLogEntry }
  | { kind: "shot"; item: Shot }
  | { kind: "weight"; item: WeightEntry }
  | { kind: "effect"; item: EffectEntry }
  | { kind: "measure"; item: MeasurementEntry }
  | { kind: "photo"; item: PhotoEntry }
  | { kind: "win"; item: WinEntry }
  | { kind: "pastFull"; item: PastFullEntry }
  | { kind: "activity"; item: ActivityEntry }
  | { kind: "vitals"; item: VitalsEntry };
