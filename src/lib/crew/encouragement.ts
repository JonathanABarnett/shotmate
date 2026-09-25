import type { ActivityEntry, AppData } from "../../types";
import { momentsOf } from "../checkin";
import { c25kFocus, currentC25kWeek, validC25kSession } from "../c25k";
import { startOfDay } from "../dates";
import { CREW, type CrewId, type CrewMember } from "./cast";

export type EncouragementMode = "hype" | "gentle" | "progress";

export interface EncouragementEvidence {
  key: string;
  title: string;
  detail: string;
  sourceKind: "daily" | "activity" | "win" | "weight";
  sourceDay?: number;
  sourceId?: string;
}

export interface EncouragementReply {
  key: string;
  member: CrewMember;
  text: string;
  context?: string;
  evidence?: EncouragementEvidence;
}

const VOICE: Record<CrewId, Record<EncouragementMode, string[]>> = {
  dana: {
    hype: [
      "You get to want this and be nervous about it. I'm in your corner for both parts.",
      "I'm giving you full permission to be proud of taking yourself seriously. That's happening right now.",
      "There's a determined person in this story. Yes, you. I'm happy to be the one who says it out loud.",
    ],
    gentle: [
      "You don't have to make a brave face for me. We can take the pressure down a notch.",
      "Your worth isn't waiting on the outcome of a workout. You're allowed to be a whole person today.",
      "There's room for wanting something and finding it hard. Nothing about that makes you a disappointment.",
    ],
    progress: [
      "This is something you've actually put into your story. Give yourself a moment with it.",
      "That belongs to you. A nervous day doesn't reach backward and take it away.",
      "Here's a little evidence from your own life. I'm glad we get to look at it together.",
    ],
  },
  marcus: {
    hype: [
      "Please accept this highly professional motivational statement: I AM ROOTING FOR YOU. The capital letters were in the budget.",
      "You asked for backup. Excellent. I have enthusiasm, questionable jokes, and absolutely nowhere else to be.",
      "I'm on your side with the energy of someone holding a very embarrassing homemade sign. Your name has glitter on it.",
    ],
    gentle: [
      "The imaginary judges have been dismissed. Their clipboards were getting on my nerves anyway.",
      "No inspirational yelling. Just me, saving you a seat, being quietly on your side for once.",
      "You don't owe the group chat a heroic montage. An honest day will do very nicely.",
    ],
    progress: [
      "Actual receipts. My favorite kind of comeback to the brain's 'but have I done anything?' routine.",
      "Look at that. Please imagine me pointing at this with an unnecessarily large presentation pointer.",
      "This happened. It's in the log. The defense rests, looking extremely pleased with you.",
    ],
  },
  priya: {
    hype: [
      "You don't have to arrive fearless to deserve a cheer. Mine is already happening.",
      "I'm rooting for your version of this, with all the nerves and real-life decisions included.",
      "Wanting to get past an old sticking point takes something. I'm cheering for the person doing that work.",
    ],
    gentle: [
      "A repeat, a walk, or an adapted session can still belong in your story. There's no jury here.",
      "You get to choose what fits today. My support doesn't depend on a particular finish time.",
      "A goal is something you're working on, not a verdict about who you are. I'm here for the whole person.",
    ],
    progress: [
      "That's part of your own foundation. No comparison with somebody else's training highlight reel needed.",
      "Here is a real bit of the process. I love seeing it get its own moment.",
      "Your own record gets a proper sideline cheer. Those are the best kind.",
    ],
  },
  walt: {
    hype: ["I'm in your corner. That's settled.", "Wanting this matters. Glad you asked for some backup.", "Rooting for you. Loudly, by my standards."],
    gentle: ["No performance required here.", "One day at a time is plenty for this conversation.", "You can be nervous. I'll still be here."],
    progress: ["That's yours. Well done.", "A real entry. Worth remembering.", "There it is, in your own record. Good."],
  },
  lena: {
    hype: [
      "My official analysis is that you deserve a cheering section. Extremely robust finding.",
      "The spreadsheet has been closed. This is now a wholehearted rooting-for-you operation.",
      "Nerves are not a forecast. I'm declining to let them write your whole story in advance.",
    ],
    gentle: [
      "No score assigned to how confident you feel. Some columns simply don't belong in the sheet.",
      "A hard-looking next step doesn't invalidate the rest of your story. We can leave the outcome open.",
      "We can lower the volume without lowering how much I'm rooting for you.",
    ],
    progress: [
      "Evidence from your actual entries. I do enjoy when we can bring receipts to a confidence wobble.",
      "This is recorded history, available for rereading whenever memory gets overly critical.",
      "A fact with a person behind it. That person gets some credit today.",
    ],
  },
  theo: {
    hype: [
      "You asked for a little encouragement instead of sitting with the nerves alone. I love that move.",
      "I'm really rooting for you. Not in a polished motivational-speech way. In a slightly-too-enthusiastic friend way.",
      "You don't need a perfect confidence speech. I have enough excited waving for both of us right now.",
    ],
    gentle: [
      "Hey. You can tell us it's daunting. We don't need you to make it sound easy.",
      "I'm here for the uncertain version of you too. That version gets encouragement.",
      "We can just have a quiet minute on your side. Nothing to prove in this little corner.",
    ],
    progress: [
      "Wait, look at that. That's in your own notes. I think it deserves a little wave of appreciation.",
      "You did put something real on the page. I'm glad we're stopping to notice it.",
      "This is the kind of thing I forget to give myself credit for. So I'm helping you remember yours.",
    ],
  },
};

function programContext(data: AppData, mode: Exclude<EncouragementMode, "progress">, now: number): { key: string; label?: string; leads: string[]; evidence?: EncouragementEvidence } {
  const settings = data.settings;
  if (settings.crewC25k === false) return { key: "general", leads: ["", "", ""] };
  const status = settings.c25kStatus ?? "active";
  if (status === "paused") return {
    key: "paused", label: "C25K · Paused",
    leads: mode === "hype"
      ? ["C25K is paused. Your cheering section is still very much here.", "A pause doesn't put you beyond the reach of a good pep talk.", "There's no restart requirement attached to this encouragement."]
      : ["You've put C25K on pause. We can meet you right where you are.", "No need to plan a restart during this little check-in.", "Your pause gets room here. Encouragement doesn't have to be a nudge to do more."],
  };
  if (status === "complete") return {
    key: "complete", label: "C25K · Marked complete",
    leads: mode === "hype"
      ? ["You've marked C25K complete. That deserves a proper moment!", "C25K is marked complete in your plan. Please allow your cheering section to react.", "Your plan says C25K complete. We can enjoy that without immediately inventing the next goal."]
      : ["You've marked C25K complete. There's room to simply take that in.", "A completed chapter doesn't need an immediate sequel.", "C25K is marked complete. You can decide what comes next in your own time."],
  };
  const week = currentC25kWeek(settings, data.activities, now);
  const focus = c25kFocus(settings, data.activities, now);
  const label = `C25K · Week ${week}${focus ? ` · ${focus}` : ""}`;
  const defaultFocus = !settings.c25kFocus?.trim() || /^20[- ]minute run$/i.test(settings.c25kFocus.trim());
  const reached = week === 5 && defaultFocus ? uniqueActivities(data, now).find((entry) => (validC25kSession(entry)?.longestRunMinutes ?? 0) >= 20) : undefined;
  if (reached) {
    const evidence = encouragementEvidence(data, now).find((record) => record.key.startsWith("continuous:"));
    return {
      key: `week5-recorded:${evidence!.key}`, label: "C25K · Week 5 · Continuous-run milestone recorded", evidence,
      leads: mode === "hype"
        ? ["You've explicitly recorded at least 20 minutes of continuous running. That once-daunting line has some real history behind it now!", "A continuous run of at least 20 minutes is in your actual record. This calls for a proper moment of appreciation.", "You have recorded the continuous-running time that once looked so daunting. Your own log gets to back you up here."]
        : ["At least 20 minutes of continuous running is already in your record. You don't have to prove it again for it to count.", "That continuous-run milestone is saved. It can be something to appreciate without becoming a new expectation for every outing.", "Your own notes hold a continuous run of at least 20 minutes. There's room to simply take that in."],
    };
  }
  if (week === 5) return {
    key: `week5:${focus}`, label,
    leads: mode === "hype"
      ? [`Week 5. Your current focus is “${focus}.” You can want this and have feelings about it.`, `Finding “${focus}” daunting doesn't cancel the fact that you've reached week 5.`, "Week 5 has been a sticking point before. This chapter still gets to be written one decision at a time."]
      : [`Your week 5 focus, “${focus},” can feel daunting. You don't have to convince yourself it's easy.`, "Being back at a familiar week 5 hurdle can bring a lot up. There's room for those nerves here.", "Week 5 doesn't require perfect confidence. You get to decide what today's session looks like."],
  };
  return {
    key: `week${week}:${focus}`, label,
    leads: mode === "hype"
      ? [`You're at week ${week}${focus ? `, with “${focus}” in focus` : " in your plan"}. Your cheering section is here.`, `Week ${week} gets a little backup from the crew.`, `This is your week ${week} chapter. You get to bring your real self to it.`]
      : [`You're at week ${week}${focus ? `, focusing on “${focus}”` : ""}. We can take the pressure down.`, `Week ${week} doesn't need you to pretend you feel a particular way.`, `Your week ${week} plan can have room for how today actually feels.`],
  };
}

const dateLabel = (day: number) => new Date(day).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
const validScale = (value: unknown): boolean => typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 5;
const validDate = (value: number, now: number) => Number.isFinite(value) && value <= now;
const numberLabel = (value: number) => Number(value.toFixed(2)).toLocaleString();
const uniqueActivities = (data: AppData, now: number): ActivityEntry[] => [...new Map(data.activities.map((entry) => [entry.id, entry])).values()]
  .filter((entry) => validDate(entry.ts, now) && Number.isFinite(entry.minutes) && entry.minutes > 0 && ["run", "walk"].includes(entry.type))
  .sort((a, b) => b.ts - a.ts || a.id.localeCompare(b.id));

/** Only explicit, inspectable records become progress. Empty and future records are excluded. */
export function encouragementEvidence(data: AppData, now = Date.now()): EncouragementEvidence[] {
  const evidence: EncouragementEvidence[] = [];
  const activities = uniqueActivities(data, now);
  const continuous = activities.filter((entry) => {
    const minutes = validC25kSession(entry)?.longestRunMinutes;
    return typeof minutes === "number" && Number.isFinite(minutes) && minutes > 0 && minutes <= entry.minutes;
  }).sort((a, b) => b.c25k!.longestRunMinutes! - a.c25k!.longestRunMinutes! || b.ts - a.ts || a.id.localeCompare(b.id))[0];
  if (continuous) evidence.push({
    key: `continuous:${continuous.id}:${continuous.c25k!.longestRunMinutes}`,
    title: `${numberLabel(continuous.c25k!.longestRunMinutes!)} minutes of continuous running recorded`,
    detail: `Your longest explicitly recorded running interval, saved with the activity on ${dateLabel(continuous.ts)}. The full workout lasted ${numberLabel(continuous.minutes)} minutes.`,
    sourceKind: "activity", sourceId: continuous.id,
  });
  const today = startOfDay(now);
  const dates = new Set<number>();
  const addDay = (day: number) => { if (Number.isFinite(day) && startOfDay(day) <= today) dates.add(startOfDay(day)); };
  for (const entry of data.checkins) {
    if (validScale(entry.sleep) || !!entry.note?.trim() || momentsOf(entry).some((moment) => validScale(moment.hunger) || validScale(moment.energy) || validScale(moment.foodNoise))) addDay(entry.day);
  }
  for (const entry of data.intake) {
    if ((entry.kcal != null && Number.isFinite(entry.kcal) && entry.kcal >= 0) || (Number.isFinite(entry.proteinG) && entry.proteinG > 0) || (Number.isFinite(entry.waterFlOz) && entry.waterFlOz > 0)) addDay(entry.day);
  }
  for (const entry of data.effects) {
    if (entry.checkinDay != null && entry.effects.some((effect) => effect.trim())) addDay(entry.checkinDay);
  }
  const sortedDates = [...dates].sort((a, b) => a - b);
  if (sortedDates.length) evidence.push({
    key: `daily:${sortedDates.length}:${sortedDates.at(-1)}`,
    title: `${sortedDates.length} distinct ${sortedDates.length === 1 ? "day" : "days"} of daily logs`,
    detail: `${dateLabel(sortedDates[0])}–${dateLabel(sortedDates.at(-1)!)}. Each recorded local date counts once, including days with only fuel or a daily symptom summary.`,
    sourceKind: "daily", sourceDay: sortedDates.at(-1),
  });
  const weights = [...new Map(data.weights.map((entry) => [entry.id, entry])).values()]
    .filter((entry) => validDate(entry.ts, now) && Number.isFinite(entry.lbs) && entry.lbs > 0)
    .sort((a, b) => b.ts - a.ts || a.id.localeCompare(b.id));
  const weightDays = new Set(weights.map((entry) => startOfDay(entry.ts)));
  if (weights.length) evidence.push({
    key: `weights:${weightDays.size}:${weights[0].id}`,
    title: `${weightDays.size} distinct ${weightDays.size === 1 ? "day" : "days"} with weigh-ins`,
    detail: `${dateLabel(weights.at(-1)!.ts)}–${dateLabel(weights[0].ts)}. Each local date with a saved weigh-in counts once.`,
    sourceKind: "weight", sourceId: weights[0].id,
  });
  if (activities.length) {
    const runs = activities.filter((entry) => entry.type === "run").length;
    const walks = activities.length - runs;
    const counts = [runs ? `${runs} ${runs === 1 ? "run" : "runs"}` : "", walks ? `${walks} ${walks === 1 ? "walk" : "walks"}` : ""].filter(Boolean).join(" and ");
    evidence.push({
      key: `moves:${activities.length}:${activities[0].id}`,
      title: `${counts} recorded`,
      detail: `${numberLabel(activities.reduce((sum, entry) => sum + entry.minutes, 0))} total workout minutes across these saved activities. Workout time can include walking and breaks; it is not a continuous-running record.`,
      sourceKind: "activity", sourceId: activities[0].id,
    });
    const sessions = activities.filter((entry) => validC25kSession(entry));
    if (data.settings.crewC25k !== false && sessions.length) {
      const completed = sessions.filter((entry) => entry.c25k!.outcome === "completed").length;
      const adapted = sessions.length - completed;
      evidence.push({
        key: `c25k:${sessions.length}:${sessions[0].id}`,
        title: `${sessions.length} C25K ${sessions.length === 1 ? "session" : "sessions"} recorded`,
        detail: `${[completed ? `${completed} as planned` : "", adapted ? `${adapted} adapted` : ""].filter(Boolean).join(" and ")}. Counted from the session details you explicitly saved.`,
        sourceKind: "activity", sourceId: sessions[0].id,
      });
    }
  }
  const wins = [...new Map(data.wins.map((entry) => [entry.id, entry])).values()]
    .filter((entry) => validDate(entry.ts, now) && entry.text.trim()).sort((a, b) => b.ts - a.ts || a.id.localeCompare(b.id));
  if (wins[0]) evidence.push({
    key: `win:${wins[0].id}:${wins[0].text}`, title: wins[0].text.trim(),
    detail: `A win in your own words, saved ${dateLabel(wins[0].ts)}.`, sourceKind: "win", sourceId: wins[0].id,
  });
  return evidence;
}

/** Favorite voices come first in each round; muted voices never enter a request deck. */
export function buildEncouragementPool(data: AppData, mode: EncouragementMode, now = Date.now()): EncouragementReply[] {
  const members = CREW.filter((member) => !data.settings.crewMutedIds?.includes(member.id))
    .sort((a, b) => Number(data.settings.crewFavoriteIds?.includes(b.id) ?? false) - Number(data.settings.crewFavoriteIds?.includes(a.id) ?? false));
  if (mode === "progress") {
    const evidence = encouragementEvidence(data, now);
    // The next request changes the fact as well as the voice while unused facts remain.
    if (evidence.length) return members.flatMap((_, round) => evidence.map((record, index) => {
      const member = members[(round + index) % members.length];
      return {
        key: `progress:${record.key}:${member.id}`, member,
        text: VOICE[member.id].progress[(round + index) % VOICE[member.id].progress.length], evidence: record,
      };
    }));
    return members.map((member) => ({
      key: `progress:empty:${member.id}`, member,
      text: VOICE[member.id].gentle[0],
      context: "No daily logs, weigh-ins, run/walk sessions, or saved wins are available for this recap yet. You can still ask for a little encouragement.",
    }));
  }
  const context = programContext(data, mode, now);
  return [0, 1, 2].flatMap((index) => members.map((member) => ({
    key: `${mode}:${context.key}:${member.id}:${index}`, member,
    text: [context.leads[index], VOICE[member.id][mode][index]].filter(Boolean).join(" "),
    context: context.label, evidence: context.evidence,
  })));
}

/** A request consumes one unused card. Once exhausted, a new round avoids an immediate repeat. */
export function takeEncouragement(pool: EncouragementReply[], seenKeys: string[], lastKey?: string): { reply?: EncouragementReply; seenKeys: string[] } {
  if (!pool.length) return { seenKeys: [] };
  const availableKeys = new Set(pool.map((reply) => reply.key));
  let seen = seenKeys.filter((key) => availableKeys.has(key));
  let unseen = pool.filter((reply) => !seen.includes(reply.key));
  if (!unseen.length) { seen = []; unseen = pool; }
  const reply = unseen.find((candidate) => candidate.key !== lastKey) ?? unseen[0];
  return { reply, seenKeys: [...seen, reply.key] };
}
