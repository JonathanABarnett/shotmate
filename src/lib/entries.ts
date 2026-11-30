import type { AppData, DailyLogEntry, Entry, Unit } from "../types";
import { activityTypeInfo, fmtDistance } from "./activity";
import { validC25kSession } from "./c25k";
import { dayEnergy, dayFoodNoise, dayHunger } from "./checkin";
import { fmtDayFull, startOfDay } from "./dates";
import { isFeelingFine, severityMeta } from "./effects";
import { fmtLength, lengthUnit, MEASURES } from "./measures";
import { pastFullDetails } from "./pastFull";
import { siteLabel } from "./sites";
import { vitalsSummaryParts } from "./vitals";
import { fmtWeight } from "./weight";

/** All entries across collections, newest first. */
export function buildEntries(data: AppData): Entry[] {
  const entries: Entry[] = [
    ...data.shots.map((item): Entry => ({ kind: "shot", item })),
    ...data.weights.map((item): Entry => ({ kind: "weight", item })),
    ...data.effects.filter((item) => item.checkinDay == null).map((item): Entry => ({ kind: "effect", item })),
    ...data.measures.map((item): Entry => ({ kind: "measure", item })),
    ...data.photos.map((item): Entry => ({ kind: "photo", item })),
    ...data.wins.map((item): Entry => ({ kind: "win", item })),
    ...data.pastFull.map((item): Entry => ({ kind: "pastFull", item })),
    ...data.activities.map((item): Entry => ({ kind: "activity", item })),
    ...data.vitals.map((item): Entry => ({ kind: "vitals", item })),
    ...dailyEntries(data).map((item): Entry => ({ kind: "daily", item })),
  ];
  return entries.sort((a, b) => b.item.ts - a.item.ts);
}

function dailyEntries(data: AppData): DailyLogEntry[] {
  const days = new Set([
    ...data.checkins.map((c) => c.day),
    ...data.intake.map((i) => i.day),
    ...data.effects.flatMap((e) => e.checkinDay != null ? [e.checkinDay] : []),
  ]);
  return [...days].map((day) => ({
    id: `daily-${day}`, ts: day, day,
    checkin: data.checkins.find((c) => c.day === day),
    intake: data.intake.find((i) => i.day === day),
    effect: data.effects.find((e) => e.checkinDay === day),
  }));
}

export interface EntrySummary {
  title: string;
  sub: string;
}

export function entrySummary(entry: Entry, unit: Unit): EntrySummary {
  switch (entry.kind) {
    case "daily": {
      const { checkin, intake, effect } = entry.item;
      const ratings = checkin ? [
        ["Hunger", dayHunger(checkin)], ["Energy", dayEnergy(checkin)],
        ["Food noise", dayFoodNoise(checkin)], ["Sleep", checkin.sleep],
      ] as const : [];
      const details = [
        ...ratings.flatMap(([label, value]) => value != null ? [`${label} ${Number(value.toFixed(1))}/5`] : []),
        ...(effect ? [effect.effects.join(", ")] : []),
        ...(intake?.kcal != null ? [`${intake.kcal} kcal`] : []),
        ...(intake && intake.proteinG > 0 ? [`${intake.proteinG} g protein`] : []),
        ...(intake && intake.waterFlOz > 0 ? [`${intake.waterFlOz} fl oz water`] : []),
        ...(checkin?.note ? [checkin.note] : []),
      ];
      return { title: "Daily log", sub: details.join(" · ") || "Tap to edit your day" };
    }
    case "shot": {
      const { doseMg, site, note } = entry.item;
      return { title: `Shot · ${doseMg} mg`, sub: note ? `${siteLabel(site)} — ${note}` : siteLabel(site) };
    }
    case "weight": {
      const { lbs, note } = entry.item;
      return { title: fmtWeight(lbs, unit), sub: note || "Weigh-in" };
    }
    case "effect": {
      const { effects, severity, note } = entry.item;
      const sev = severityMeta(severity);
      const state = isFeelingFine(entry.item) ? "No symptoms 😊" : `${sev.label} ${sev.emoji}`;
      return { title: effects.join(", "), sub: note ? `${state} — ${note}` : state };
    }
    case "measure": {
      const { valuesIn, note } = entry.item;
      const parts = MEASURES.filter((m) => valuesIn[m.key] != null).map(
        (m) => `${m.label} ${fmtLength(valuesIn[m.key]!, unit)}`
      );
      return {
        title: `${parts.slice(0, 3).join(" · ")}${parts.length > 3 ? ` +${parts.length - 3}` : ""} ${lengthUnit(unit)}`,
        sub: note || "Tape-measure check-in",
      };
    }
    case "photo":
      return { title: "Progress photo", sub: entry.item.note || "Tap to view or edit" };
    case "win":
      return { title: entry.item.text, sub: "Non-scale victory 🎉" };
    case "pastFull":
      return { title: "Ate past full", sub: pastFullDetails(entry.item) || "One meal, noted" };
    case "activity": {
      const { type, minutes, distanceMi, note, imported } = entry.item;
      const info = activityTypeInfo(type);
      const c25k = validC25kSession(entry.item);
      const details = [
        `${minutes} min`,
        ...(distanceMi != null ? [fmtDistance(distanceMi, unit)] : []),
        ...(c25k?.session != null ? [`session ${c25k.session}`] : []),
        ...(c25k ? [c25k.outcome === "completed" ? "as planned" : "adapted"] : []),
        ...(c25k?.longestRunMinutes != null ? [`longest run ${c25k.longestRunMinutes} min`] : []),
        ...(c25k?.felt != null ? [`felt ${c25k.felt}/5`] : []),
        ...(typeof c25k?.intervals === "string" && c25k.intervals.trim() ? [c25k.intervals.trim()] : []),
        ...(imported ? ["from MapMyRun"] : []),
      ].join(" · ");
      return { title: `${info.label} ${info.emoji}${c25k ? ` · C25K week ${c25k.week}` : ""}`, sub: note ? `${details} — ${note}` : details };
    }
    case "vitals": {
      const parts = vitalsSummaryParts(entry.item.values);
      const title = parts.length > 0 ? `${parts.slice(0, 3).join(" · ")}${parts.length > 3 ? ` +${parts.length - 3}` : ""}` : "Labs & vitals";
      return { title, sub: entry.item.note || "Labs & vitals check-in" };
    }
  }
}

export interface DayGroup {
  day: number;
  label: string;
  entries: Entry[];
}

export function groupEntriesByDay(entries: Entry[]): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const entry of entries) {
    const day = startOfDay(entry.item.ts);
    const last = groups.at(-1);
    if (last && last.day === day) last.entries.push(entry);
    else groups.push({ day, label: fmtDayFull(day), entries: [entry] });
  }
  return groups;
}
