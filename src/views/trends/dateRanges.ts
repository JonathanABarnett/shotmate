import { DAY } from "../../lib/dates";
import type { RangeOption } from "./RangeChips";

export type DateRangeKey = "30" | "90" | "180" | "all";

/** The look-back chips every time-series card offers. */
export const DATE_RANGES: RangeOption<DateRangeKey>[] = [
  { key: "30", label: "1M" },
  { key: "90", label: "3M" },
  { key: "180", label: "6M" },
  { key: "all", label: "All" },
];

/** Days a range chip covers — null for "All". */
export function rangeDays(key: DateRangeKey): number | null {
  return key === "all" ? null : Number(key);
}

/** The entries inside a look-back window, counted from now. */
export function inRange<T extends { ts: number }>(items: T[], days: number | null, now = Date.now()): T[] {
  return days == null ? items : items.filter((item) => item.ts >= now - days * DAY);
}
