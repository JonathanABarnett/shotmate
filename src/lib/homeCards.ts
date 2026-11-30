import type { AppData, HomeCardKey } from "../types";
import { validC25kSession } from "./c25k";
import { DAY } from "./dates";

export interface HomeCardInfo {
  key: HomeCardKey;
  label: string;
}

/** The optional Home cards, in the order Settings lists them. */
export const HOME_CARDS: HomeCardInfo[] = [
  { key: "checkin", label: "Daily check-in" },
  { key: "cycle", label: "This cycle" },
  { key: "intake", label: "Today's fuel" },
  { key: "goal", label: "Goal & milestones" },
  { key: "photos", label: "Progress photos" },
  { key: "crew", label: "Your crew" },
  { key: "c25k", label: "Your C25K chapter" },
  { key: "recap", label: "Weekly recap" },
];

export function homeCardLabel(key: HomeCardKey): string {
  return HOME_CARDS.find((card) => card.key === key)!.label;
}

/** A logging card this long without an entry has stopped earning its spot. */
const IDLE_DAYS = 21;
/** …but only while the app itself is still in use — coming back from a break isn't a reason to strip Home */
const ACTIVE_DAYS = 7;

const latest = (stamps: number[]): number | undefined => (stamps.length > 0 ? Math.max(...stamps) : undefined);

/** When each logging card was last fed. Cards that only display what's logged elsewhere can't go idle. */
function lastFed(data: AppData): Partial<Record<HomeCardKey, number>> {
  return {
    checkin: latest(data.checkins.map((c) => c.day)),
    intake: latest(data.intake.map((i) => i.day)),
    c25k: latest(data.activities.filter((a) => validC25kSession(a)).map((a) => a.ts)),
  };
}

function onHome(data: AppData, key: HomeCardKey): boolean {
  if ((data.settings.hiddenHomeCards ?? []).includes(key)) return false;
  return key !== "c25k" || data.settings.crewC25k !== false;
}

/** Logging cards still on Home that nothing has fed for three weeks — never-used ones count from the first entry. */
export function idleHomeCards(data: AppData, now = Date.now()): HomeCardKey[] {
  if (!data.onboarded || data.sample) return [];
  const core = [...data.shots, ...data.weights].map((entry) => entry.ts);
  const firstUse = core.length > 0 ? Math.min(...core) : undefined;
  if (firstUse == null || !core.some((ts) => ts >= now - ACTIVE_DAYS * DAY && ts <= now)) return [];

  const fed = lastFed(data);
  return (Object.keys(fed) as HomeCardKey[]).filter((key) => onHome(data, key) && now - (fed[key] ?? firstUse) >= IDLE_DAYS * DAY);
}
