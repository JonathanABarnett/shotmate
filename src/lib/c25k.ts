import type { ActivityEntry, AppData, C25kSession, Settings } from "../types";

export const MAX_C25K_WEEK = 20;

/** A manual choice wins; otherwise follow the latest dated C25K log, never elapsed time. */
export function currentC25kWeek(settings: Pick<Settings, "c25kWeek">, activities: ActivityEntry[] = [], now = Date.now()): number {
  if (Number.isInteger(settings.c25kWeek) && settings.c25kWeek! >= 1 && settings.c25kWeek! <= MAX_C25K_WEEK) return settings.c25kWeek!;
  return c25kSessions({ activities }, now)[0]?.c25k!.week ?? 5;
}

export function c25kFocus(settings: Pick<Settings, "c25kWeek" | "c25kFocus" | "c25kStatus">, activities: ActivityEntry[] = [], now = Date.now()): string {
  if (settings.c25kFocus?.trim()) return settings.c25kFocus.trim();
  return currentC25kWeek(settings, activities, now) === 5 && (settings.c25kStatus ?? "active") === "active" ? "20-minute run" : "Your next session";
}

/** Validate only the user's session notes; ordinary run duration is not a continuous-running claim. */
export function validC25kSession(activity: Pick<ActivityEntry, "type" | "minutes" | "c25k">): C25kSession | undefined {
  const session = activity.c25k;
  if (!session || !["run", "walk"].includes(activity.type) || !Number.isFinite(activity.minutes) || activity.minutes <= 0) return undefined;
  if (!Number.isInteger(session.week) || session.week < 1 || session.week > MAX_C25K_WEEK || !["completed", "adapted"].includes(session.outcome)) return undefined;
  if (session.session != null && (!Number.isInteger(session.session) || session.session < 1 || session.session > 3)) return undefined;
  if (session.longestRunMinutes != null && (!Number.isFinite(session.longestRunMinutes) || session.longestRunMinutes < 0 || session.longestRunMinutes > activity.minutes)) return undefined;
  if (session.felt != null && (!Number.isInteger(session.felt) || session.felt < 1 || session.felt > 5)) return undefined;
  if (session.intervals != null && typeof session.intervals !== "string") return undefined;
  return session;
}

/** Distinct saved activities, never an inferred program schedule. Future records wait for their date. */
export function c25kSessions(data: Pick<AppData, "activities">, now = Date.now()): ActivityEntry[] {
  const unique = new Map(data.activities.map((activity) => [activity.id, activity]));
  return [...unique.values()].filter((activity) => Number.isFinite(activity.ts) && activity.ts <= now && validC25kSession(activity))
    .sort((a, b) => b.ts - a.ts || a.id.localeCompare(b.id));
}

export function c25kWeekSummary(data: Pick<AppData, "activities" | "settings">, now = Date.now()) {
  const week = currentC25kWeek(data.settings, data.activities, now);
  const sessions = c25kSessions(data, now).filter((activity) => activity.c25k!.week === week);
  const completed = new Set(sessions.filter((activity) => activity.c25k!.outcome === "completed").map((activity) => activity.c25k!.session).filter((session): session is number => session != null));
  const attempted = new Set(sessions.map((activity) => activity.c25k!.session).filter((session): session is number => session != null));
  const intervals = c25kSessions(data, now).flatMap((activity) => activity.c25k!.longestRunMinutes != null ? [activity.c25k!.longestRunMinutes!] : []);
  return { week, sessions, completed, attempted, longestRunMinutes: intervals.length ? Math.max(...intervals) : undefined };
}
