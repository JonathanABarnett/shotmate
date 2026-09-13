import test from "node:test";
import assert from "node:assert/strict";
import { emptyData } from "../src/lib/defaults";
import { crewComments, crewDoesC25k, crewFeed, crewPosts, crewReactions, crewStartLabel } from "../src/lib/crew/index";
import { CREW } from "../src/lib/crew/cast";
import { startOfDay } from "../src/lib/dates";
import type { Moment } from "../src/lib/moments";

const at = (day: number, hour = 12) => new Date(2026, 8, day, hour).getTime();
const now = at(13, 23);
function fixture() {
  const data = emptyData();
  data.onboarded = true;
  data.shots = [{ id: "s", ts: new Date(2026, 7, 21, 9).getTime(), doseMg: 2.5, site: "ab-l" }];
  for (let d = 1; d <= 13; d++) {
    data.checkins.push({ id: `c${d}`, day: startOfDay(at(d)), sleep: 4, slots: { morning: { hunger: 3, energy: 4, foodNoise: 3 } } });
    data.activities.push({ id: `a${d}`, ts: at(d, 10), type: "run", minutes: 20 + d });
  }
  return data;
}

test("personal context retains August21 and C25K and supports explicit overrides", () => {
  assert.equal(crewStartLabel({}), "August 21");
  assert.equal(crewDoesC25k({}), true);
  assert.equal(crewStartLabel({ crewStartLabel: "June 3" }), "June 3");
  assert.equal(crewDoesC25k({ crewC25k: false }), false);
});

test("identical logs and time generate identical comments without placeholders", () => {
  const data = fixture();
  const feed = crewFeed(data, now);
  assert.deepEqual(crewFeed(data, now), feed);
  assert.ok(feed.length > 0);
  assert.ok(feed.every((comment) => comment.ts <= now && !/\{(?:title|detail|start|n)\}/.test(comment.text)));
  assert.equal(new Set(feed.map((comment) => comment.key)).size, feed.length);
  assert.equal(new Set(feed.map((comment) => `${comment.member.id}:${comment.text}`)).size, feed.length);
});

test("quiet, balanced and lively feeds enforce their daily caps", () => {
  for (const [style, limit] of [["quiet", 1], ["balanced", 3], ["lively", 5]] as const) {
    const data = fixture(); data.settings.crewStyle = style;
    const counts = new Map<number, number>();
    for (const comment of crewFeed(data, now)) counts.set(startOfDay(comment.ts), (counts.get(startOfDay(comment.ts)) ?? 0) + 1);
    assert.ok([...counts.values()].every((count) => count <= limit));
  }
});

test("muted members disappear from feed, reactions, comments and standalone posts", () => {
  const data = fixture(); data.settings.crewMutedIds = ["dana", "marcus"];
  assert.ok(crewFeed(data, now).every((comment) => !data.settings.crewMutedIds!.includes(comment.member.id)));
  assert.ok(crewPosts(data, now).every((comment) => !data.settings.crewMutedIds!.includes(comment.member.id)));
  const m: Moment = {key:"milestone:test",ts:at(1),kind:"milestone",emoji:"",title:"10 lbs"};
  assert.ok(crewReactions(m,data.settings).every((r) => !data.settings.crewMutedIds!.includes(r.member.id)));
  assert.ok(crewComments(m,data.settings).every((r) => !data.settings.crewMutedIds!.includes(r.member.id)));
  data.settings.crewMutedIds = CREW.map((member) => member.id);
  assert.deepEqual(crewFeed(data,now),[]);
  assert.deepEqual(crewReactions(m,data.settings),[]);
  assert.deepEqual(crewComments(m,data.settings),[]);
});

test("favorites are preferred without reviving a muted character", () => {
  const data = fixture(); data.settings.crewFavoriteIds = ["marcus"];
  const m: Moment = {key:"milestone:favorite",ts:at(1),kind:"milestone",emoji:"",title:"10 lbs"};
  assert.equal(crewComments(m,data.settings)[0].member.id,"marcus");
  data.settings.crewMutedIds = ["marcus"];
  assert.ok(crewComments(m,data.settings).every((comment) => comment.member.id !== "marcus"));
});

test("ongoing fictional updates continue past24weeks with stable dates and new copy", () => {
  const data = fixture(); data.shots[0].ts = new Date(2025,0,1,9).getTime();
  const posts = crewPosts(data,now).filter((post) => post.key.startsWith("ongoing:"));
  assert.ok(posts.length >= 10);
  assert.ok(posts.some((post) => now - post.ts < 7*86400000));
  const later = new Map(crewPosts(data,now+86400000).map((post)=>[post.key,post]));
  for(const post of posts) if(later.has(post.key)) assert.deepEqual(later.get(post.key),post);
  assert.ok(new Set(posts.map((post)=>post.text)).size > 10);
});

test("rough-day support survives the quiet cap and suppresses standalone chatter", () => {
  const data = fixture(); data.settings.crewStyle = "quiet";
  data.checkins.at(-1)!.sleep = 1;
  data.activities.at(-1)!.ts = at(13,21);
  const today = crewFeed(data,now).filter((comment)=>startOfDay(comment.ts)===startOfDay(now));
  assert.equal(today.length,1);
  assert.match(today[0].key,/crew:rough:/);
  assert.equal(today[0].gentle,true);
});

test("C25K references can be disabled without removing ordinary activity recognition", () => {
  const data = fixture(); data.settings.crewC25k = false;
  const feed = crewFeed(data,now);
  assert.ok(feed.every((comment)=>!comment.key.includes("crew:c25k:")&&!/C25K/i.test(comment.text)));
  assert.ok(feed.some((comment)=>comment.sourceKind==="activity"));
});

test("daily, activity and callback comments retain the records they refer to", () => {
  const data = fixture();
  data.wins = [{id:"win-old",ts:new Date(2026,7,16,10).getTime(),text:"Finished a walk without stopping"}];
  const feed = crewFeed(data,now);
  assert.ok(feed.some((comment)=>comment.sourceKind==="daily"&&comment.sourceDay!=null));
  assert.ok(feed.some((comment)=>comment.sourceKind==="activity"&&data.activities.some((a)=>a.id===comment.sourceId)));
  assert.ok(feed.some((comment)=>comment.key.includes("callback")&&comment.sourceId==="win-old"));
});

test("C25K-disabled return messages also respect the toggle when only Priya is available", () => {
  const data = fixture();
  data.settings.crewC25k = false;
  data.settings.crewMutedIds = CREW.filter((member)=>member.id!=="priya").map((member)=>member.id);
  data.checkins = [data.checkins[0],data.checkins.at(-1)!];
  assert.ok(crewFeed(data,now).every((comment)=>!/C25K/i.test(comment.text)));
});

test("scheduled delayed comments become visible as time advances without changing the log", () => {
  const data = emptyData();
  data.wins = [{id:"w",ts:at(13,7),text:"Took the stairs"}];
  const moment: Moment = {key:"win:w",ts:at(13,7),kind:"win",emoji:"",title:"Took the stairs"};
  const planned=crewComments(moment,data.settings);
  assert.ok(planned.length>0);
  const due=planned[0].ts;
  assert.ok(!crewFeed(data,due-1).some((comment)=>comment.key===planned[0].key));
  assert.ok(crewFeed(data,due+1).some((comment)=>comment.key===planned[0].key));
});
