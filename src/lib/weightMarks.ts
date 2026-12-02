/** The marks on the weight-loss road worth a reward — one table for celebrations, badges, and the outlook. */

/** Pounds lost, every five, each with its own emoji. */
export const LBS_MARKS: [lbs: number, emoji: string][] = [
  [5, "✨"],
  [10, "⚖️"],
  [15, "🎈"],
  [20, "💪"],
  [25, "🎯"],
  [30, "🌟"],
  [35, "🚀"],
  [40, "🏔️"],
  [45, "🎖️"],
  [50, "🏆"],
  [55, "🔥"],
  [60, "👑"],
  [65, "🎸"],
  [70, "🦅"],
  [75, "💎"],
  [80, "🌋"],
  [85, "🛰️"],
  [90, "🌠"],
  [95, "🪐"],
  [100, "🦄"],
];

export interface PctMark {
  pct: number;
  emoji: string;
  /** the number spelled out, for the badge title */
  word: string;
  /** why this share of starting weight matters */
  note: string;
}

export const PCT_MARKS: PctMark[] = [
  { pct: 5, emoji: "🌱", word: "Five", note: "The marker clinicians call clinically meaningful — your health is already responding." },
  { pct: 10, emoji: "🌿", word: "Ten", note: "Double digits — this is where blood pressure, sleep, and joints really feel it." },
  { pct: 15, emoji: "🌳", word: "Fifteen", note: "Rarefied air — you've built something lasting." },
  { pct: 20, emoji: "🏅", word: "Twenty", note: "Twenty percent — the territory clinical trials save for their biggest headlines." },
  { pct: 25, emoji: "🌲", word: "Twenty-five", note: "A quarter of where you started — past the average result in the biggest medication trials." },
  { pct: 30, emoji: "🗻", word: "Thirty", note: "Thirty percent — a range that used to belong mostly to surgery." },
];
