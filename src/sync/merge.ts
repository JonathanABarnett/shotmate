import type { ActivityEntry, AppData, EffectEntry, Severity } from "../types";
import { validC25kSession } from "../lib/c25k";
import { FEELING_FINE } from "../lib/effects";

const unionById = <T extends { id: string }>(primary: T[], secondary: T[]): T[] => {
  const seen = new Set(primary.map((x) => x.id));
  return [...primary, ...secondary.filter((x) => !seen.has(x.id))];
};

const unionByDay = <T extends { day: number }>(primary: T[], secondary: T[]): T[] => {
  const seen = new Set(primary.map((x) => x.day));
  return [...primary, ...secondary.filter((x) => !seen.has(x.day))];
};

/** Older account copies may lack C25K notes; explicit annotations or removals stay authoritative. */
function mergeActivities(primary: ActivityEntry[], secondary: ActivityEntry[]): ActivityEntry[] {
  const localById = new Map(secondary.map((entry) => [entry.id, entry]));
  const accountEntries = primary.map((entry) => {
    if (entry.c25k !== undefined) return entry;
    const localSession = localById.get(entry.id)?.c25k;
    if (localSession === undefined) return entry;
    const candidate = { ...entry, c25k: localSession };
    // A changed activity type or shorter duration can make an older annotation incompatible.
    return localSession === null || validC25kSession(candidate) ? candidate : entry;
  });
  return unionById(accountEntries, secondary);
}

/** Daily summaries share a calendar-day identity; timed symptoms still share only an entry id. */
function mergeEffects(primary: EffectEntry[], secondary: EffectEntry[]): EffectEntry[] {
  const summaries = new Map<number, EffectEntry[]>();
  for (const entry of [...primary, ...secondary]) {
    if (entry.checkinDay == null) continue;
    const dayEntries = summaries.get(entry.checkinDay) ?? [];
    dayEntries.push(entry);
    summaries.set(entry.checkinDay, dayEntries);
  }

  const mergedSummaries = [...summaries.values()].map((entries): EffectEntry => {
    const tags = [...new Set(entries.flatMap((entry) => entry.effects).map((tag) => tag.trim()).filter(Boolean))];
    const symptoms = tags.filter((tag) => tag !== FEELING_FINE);
    const symptomEntries = entries.filter((entry) => entry.effects.some((tag) => tag.trim() && tag.trim() !== FEELING_FINE));
    const severity = symptomEntries.reduce<Severity>((highest, entry) => entry.severity > highest ? entry.severity : highest, 1);
    // Combined notes may already contain lines from an earlier merge. Keep repeated merges idempotent.
    const notes = [...new Set(entries.flatMap((entry) => entry.note?.split(/\r?\n/) ?? []).map((note) => note.trim()).filter(Boolean))];
    return {
      ...entries[0],
      effects: symptoms.length ? symptoms : tags,
      severity,
      note: notes.length ? notes.join("\n") : undefined,
    };
  });

  return [
    ...unionById(primary.filter((entry) => entry.checkinDay == null), secondary.filter((entry) => entry.checkinDay == null)),
    ...mergedSummaries,
  ];
}

/**
 * First time a device joins an account that already has a snapshot: keep every
 * entry from both sides (ids are unique), take the account's settings, and keep
 * this device's photos. Local sample data or an un-onboarded device contributes
 * nothing. Stamped "now" so the merged result is pushed back up.
 */
export function mergeSnapshots(remote: AppData, local: AppData): AppData {
  const contribute = local.onboarded && !local.sample;
  const pick = <T extends { id: string }>(r: T[], l: T[]) => (contribute ? unionById(r, l) : r);
  const pickDays = <T extends { day: number }>(r: T[], l: T[]) => (contribute ? unionByDay(r, l) : r);
  return {
    ...remote,
    onboarded: true,
    sample: false,
    shots: pick(remote.shots, local.shots),
    weights: pick(remote.weights, local.weights),
    effects: mergeEffects(remote.effects, contribute ? local.effects : []),
    measures: pick(remote.measures, local.measures),
    wins: pick(remote.wins, local.wins),
    pastFull: pick(remote.pastFull, local.pastFull),
    activities: contribute ? mergeActivities(remote.activities, local.activities) : remote.activities,
    vitals: pick(remote.vitals, local.vitals),
    intake: pickDays(remote.intake, local.intake),
    checkins: pickDays(remote.checkins, local.checkins),
    seenAchievements: [...new Set([...remote.seenAchievements, ...(contribute ? local.seenAchievements : [])])],
    photos: local.photos,
    updatedAt: Date.now(),
  };
}
