import type { AppData, Settings } from "../../types";
import { HOUR, daysBetween, startOfDay } from "../dates";
import { moments, type Moment, type MomentKind } from "../moments";
import { CREW, crewById, type CrewMember } from "./cast";
import { crewEvents, type CrewEvent } from "./events";
import { FRESH_VOICES, ONGOING_POSTS } from "./freshVoices";
import { POSTS } from "./posts";
import { hashString, mulberry32, pickSome } from "./random";
import { TAPE_VOICES, VOICES } from "./voices";

export interface CrewReaction { member: CrewMember; emoji: string }
export interface CrewComment {
  key: string;
  ts: number;
  member: CrewMember;
  text: string;
  about?: string;
  detail?: string;
  sourceDay?: number;
  sourceKind?: CrewEvent["sourceKind"];
  sourceId?: string;
  gentle?: boolean;
  /** Used only to choose which replies fit the daily limit. */
  priority?: number;
}

type Preferences = Pick<Settings, "crewStyle" | "crewMutedIds" | "crewFavoriteIds" | "crewStartLabel" | "crewC25k">;
const REACT_COUNT: Record<MomentKind, [number, number]> = { milestone: [3, 5], tape: [3, 5], badge: [1, 3], record: [1, 3], win: [2, 4] };
const COMMENT_CHANCE: Record<MomentKind, number> = { milestone: 1, tape: 1, badge: 0.55, record: 0.7, win: 0.9 };
const MAX_COMMENTS: Record<MomentKind, number> = { milestone: 2, tape: 2, badge: 1, record: 1, win: 2 };
const DAILY_LIMIT = { quiet: 1, balanced: 3, lively: 5 };

export const crewStartLabel = (settings: Preferences) => settings.crewStartLabel?.trim() || "August 21";
export const crewDoesC25k = (settings: Preferences) => settings.crewC25k !== false;
const activeMembers = (settings: Preferences) => CREW.filter((member) => !settings.crewMutedIds?.includes(member.id));

function chooseMembers(key: string, count: number, settings: Preferences, gentle = false): CrewMember[] {
  const rng = mulberry32(hashString(key));
  const active = activeMembers(settings);
  const calm = active.filter((member) => ["dana", "walt", "lena"].includes(member.id));
  const pool = gentle && calm.length ? calm : active;
  const favorite = pickSome(rng, pool.filter((member) => settings.crewFavoriteIds?.includes(member.id)), 1);
  return [...favorite, ...pickSome(rng, pool.filter((member) => !favorite.includes(member)), count)].slice(0, count);
}

function fill(line: string, title: string, detail: string | undefined, settings: Preferences): string {
  return line.replaceAll("{title}", title).replaceAll("{detail}", detail ?? "")
    .replaceAll("{n}", title.match(/\d+(\.\d+)?/)?.[0] ?? "")
    .replaceAll("{start}", crewStartLabel(settings));
}

/** Reactions remain deterministic and respect the same cast choices as Home. */
export function crewReactions(moment: Moment, settings: Preferences = {}): CrewReaction[] {
  const rng = mulberry32(hashString(`react:${moment.key}`));
  const [lo, hi] = REACT_COUNT[moment.kind];
  const count = settings.crewStyle === "quiet" ? 1 : lo + Math.floor(rng() * (hi - lo + 1));
  return chooseMembers(`react-members:${moment.key}`, count, settings).map((member) => ({
    member, emoji: member.reacts[Math.floor(rng() * member.reacts.length)],
  }));
}

/** Delayed replies are fixed to the recorded moment, not the time the feed is rendered. */
export function crewComments(moment: Moment, settings: Preferences = {}): CrewComment[] {
  const rng = mulberry32(hashString(`comment:${moment.key}`));
  if (rng() > COMMENT_CHANCE[moment.kind]) return [];
  const count = settings.crewStyle === "quiet" ? 1 : 1 + Math.floor(rng() * MAX_COMMENTS[moment.kind]);
  return chooseMembers(`comment-members:${moment.key}`, count, settings).map((member, i) => {
    const all = moment.kind === "tape" ? TAPE_VOICES[member.id] : VOICES[member.id][moment.kind];
    const eligible = crewDoesC25k(settings) ? all : all.filter((line) => !/C25K/i.test(line));
    const lines = eligible.length ? eligible : ["{title} — glad you recorded this."];
    const text = fill(lines[Math.floor(rng() * lines.length)], moment.title, moment.detail, settings);
    return {
      key: `${moment.key}:${member.id}`, ts: moment.ts + (1 + rng() * 8 + i) * HOUR,
      member, text, about: moment.title, detail: moment.detail,
      sourceKind: moment.kind === "win" ? "win" : moment.kind === "record" ? "activity" : "insights",
      sourceId: moment.kind === "win" || moment.kind === "record" ? moment.key.slice(moment.key.indexOf(":") + 1) : undefined,
      priority: 1,
    };
  });
}

function eventComment(event: CrewEvent, settings: Preferences): CrewComment | undefined {
  const [member] = chooseMembers(`daily-member:${event.key}`, 1, settings, event.gentle);
  if (!member) return undefined;
  const all = FRESH_VOICES[member.id][event.kind];
  const eligible = crewDoesC25k(settings) ? all : all.filter((line) => !/C25K/i.test(line));
  const lines = eligible.length ? eligible : ["{title} — glad you recorded this."];
  const rng = mulberry32(hashString(`daily-text:${event.key}:${member.id}`));
  const text = fill(lines[Math.floor(rng() * lines.length)], event.title, event.detail, settings);
  return {
    key: `crew:${event.key}:${member.id}`, ts: event.ts + (0.25 + rng() * 1.75) * HOUR,
    member, text, about: event.title, detail: event.detail, sourceDay: event.sourceDay,
    sourceId: event.sourceId, sourceKind: event.sourceKind, gentle: event.gentle,
    priority: event.kind === "rough" ? 4 : event.kind === "return" ? 3 : 2,
  };
}

function firstLog(data: AppData): number | undefined {
  const stamped = [...data.shots, ...data.weights, ...data.effects, ...data.activities, ...data.wins, ...data.measures, ...data.vitals, ...data.photos];
  const first = Math.min(...stamped.map((entry) => entry.ts), ...[...data.checkins, ...data.intake].map((entry) => entry.day));
  return Number.isFinite(first) ? startOfDay(first) : undefined;
}

function postTime(first: number, day: number, hour: number): number {
  const date = new Date(first);
  date.setDate(date.getDate() + day);
  date.setHours(hour, 0, 0, 0);
  return date.getTime();
}

/** Original story plus a rotating ongoing cast: no six-month cutoff. */
export function crewPosts(data: AppData, now = Date.now()): CrewComment[] {
  const first = firstLog(data);
  if (first == null || first > now) return [];
  const settings = data.settings;
  const original: CrewComment[] = POSTS.map((post) => ({
    key: `post:${post.week}-${post.day}-${post.member}`, ts: postTime(first, post.week * 7 + post.day, post.hour),
    member: crewById(post.member), text: fill(post.text, "", undefined, settings),
  }));
  const currentWeek = Math.floor(daysBetween(first, now) / 7);
  const ongoing: CrewComment[] = [];
  // Only the recent story is needed for the feed; keys and copy are fixed to journey week.
  for (let week = Math.max(0, currentWeek - 8); week <= currentWeek; week++) {
    for (let slot = 0; slot < 2; slot++) {
      const member = CREW[(week * 2 + slot) % CREW.length];
      const lines = ONGOING_POSTS[member.id];
      const variant = (Math.floor(week / 3) + hashString(member.id)) % lines.length;
      ongoing.push({
        key: `ongoing:${week}:${slot}:${member.id}`, ts: postTime(first, week * 7 + (slot ? 5 : 1), slot ? 18 : 12),
        member, text: fill(lines[variant], "", undefined, settings),
      });
    }
  }
  return [...original, ...ongoing].filter((post) => post.ts <= now &&
    !settings.crewMutedIds?.includes(post.member.id) && (crewDoesC25k(settings) || !/C25K/i.test(post.text)));
}

/** Event-aware, bounded, repeat-filtered feed. Empty days never imply anything about health. */
export function crewFeed(data: AppData, now = Date.now()): CrewComment[] {
  const settings = data.settings;
  if (activeMembers(settings).length === 0) return [];
  const events = crewEvents(data, now).filter((event) => crewDoesC25k(settings) || event.kind !== "c25k");
  const roughDays = new Set(events.filter((event) => event.kind === "rough").map((event) => startOfDay(event.ts)));
  const comments = moments(data, now).flatMap((moment) => crewComments(moment, settings));
  const fresh = events.flatMap((event) => { const comment = eventComment(event, settings); return comment ? [comment] : []; });
  const posts = crewPosts(data, now).filter((post) => !roughDays.has(startOfDay(post.ts)));
  const candidates = [...fresh, ...comments, ...posts].filter((comment) => comment.ts <= now)
    .sort((a, b) => startOfDay(b.ts) - startOfDay(a.ts) || (b.priority ?? 0) - (a.priority ?? 0) || b.ts - a.ts || a.key.localeCompare(b.key));
  const limit = DAILY_LIMIT[settings.crewStyle ?? "balanced"];
  const counts = new Map<number, number>();
  const seenLines = new Set<string>();
  const seenKeys = new Set<string>();
  return candidates.filter((comment) => {
    const day = startOfDay(comment.ts);
    const repeated = `${comment.member.id}:${comment.text}`;
    if (seenKeys.has(comment.key) || seenLines.has(repeated) || (counts.get(day) ?? 0) >= limit) return false;
    seenKeys.add(comment.key);
    seenLines.add(repeated);
    counts.set(day, (counts.get(day) ?? 0) + 1);
    return true;
  }).sort((a, b) => b.ts - a.ts || a.key.localeCompare(b.key));
}
