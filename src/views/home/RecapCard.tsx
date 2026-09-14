import { useId, useState } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import type { AppData, Entry } from "../../types";
import { useNow } from "../../hooks/useNow";
import { fmtDay } from "../../lib/dates";
import { entrySummary } from "../../lib/entries";
import { RECAP_WEEK_COUNT, weeklyRecap } from "../../lib/weeklyRecap";

interface Props {
  data: AppData;
  onEdit: (entry: Entry) => void;
  onOpenDaily: (day?: number) => void;
}

/** Always available: browse eight completed calendar weeks without dismissing the letter. */
export default function RecapCard({ data, onEdit, onOpenDaily }: Props) {
  const now = useNow();
  const titleId = useId();
  const [weeksAgo, setWeeksAgo] = useState(0);
  const [allSources, setAllSources] = useState(false);
  const recap = weeklyRecap(data, now, weeksAgo);
  const dateRange = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" })
    .formatRange(new Date(recap.startDay), new Date(recap.days[6]));
  const changeWeek = (offset: number) => { setWeeksAgo(offset); setAllSources(false); };
  const openSource = (entry: Entry) => entry.kind === "daily" ? onOpenDaily(entry.item.day) : onEdit(entry);
  const sources = allSources ? recap.sources : recap.sources.slice(0, 8);
  return (
    <section className="card recap-card" aria-labelledby={titleId}>
      <div className="recap-heading">
        <div>
          <h3 id={titleId} className="card-title">Your week, kept here 💌</h3>
          <p className="card-sub">A recap to come back to, any day.</p>
        </div>
      </div>
      <nav className="recap-week-nav" aria-label="Browse weekly recaps">
        <button type="button" className="recap-arrow" disabled={weeksAgo >= RECAP_WEEK_COUNT - 1} aria-label="Previous week" onClick={() => changeWeek(weeksAgo + 1)}>
          <ChevronLeft size={19} />
        </button>
        <div className="recap-week-label" aria-live="polite" aria-atomic="true">
          <strong>{dateRange}</strong>
          <span>Monday–Sunday · {weeksAgo === 0 ? "latest completed week" : `${weeksAgo + 1} weeks back`}</span>
        </div>
        <button type="button" className="recap-arrow" disabled={weeksAgo === 0} aria-label="Next week" onClick={() => changeWeek(weeksAgo - 1)}>
          <ChevronRight size={19} />
        </button>
      </nav>
      {weeksAgo > 0 && <button type="button" className="recap-latest" onClick={() => changeWeek(0)}>Back to latest week</button>}
      <div className="recap-letter" key={recap.key}>
        <p className="recap-text">{recap.narrative}</p>
        <div className="recap-stats">
          {recap.stats.map((stat) => <div key={stat.label}><strong>{stat.value}</strong><span>{stat.label}</span></div>)}
        </div>
        {recap.c25kSessions.length > 0 && <div className="recap-c25k">
          <h4>C25K in this week’s logs</h4>
          <div className="recap-session-links">{recap.c25kSessions.slice(0, 3).map((activity) => (
            <button type="button" key={activity.id} onClick={() => onEdit({ kind: "activity", item: activity })}>
              <span>Week {activity.c25k!.week}{activity.c25k!.session != null ? ` · session ${activity.c25k!.session}` : ""}</span>
              <span>{activity.c25k!.outcome === "adapted" ? "Adapted" : "As planned"} <ArrowUpRight size={13} /></span>
            </button>
          ))}</div>
          {recap.longestRunMinutes != null && <p>Longest recorded continuous run: <strong>{recap.longestRunMinutes} min</strong>.</p>}
          {recap.c25kSessions.length > 3 && <p>{recap.c25kSessions.length - 3} more C25K logs in the saved entries below.</p>}
        </div>}
        {recap.win && <button type="button" className="recap-win" onClick={() => onEdit({ kind: "win", item: recap.win! })}>
          <span>A win worth keeping · {fmtDay(recap.win.ts)} <ArrowUpRight size={14} /></span>
          <q>{recap.win.text}</q>
        </button>}
        <p className="recap-encouragement">{recap.encouragement}</p>
      </div>
      <details key={`details:${recap.key}`} className="recap-details">
        <summary>Week details and saved entries</summary>
        <div className="recap-detail-body">
          <section>
            <h4>How you felt, when recorded</h4>
            {recap.ratings.some((rating) => rating.average != null) ? <dl className="recap-ratings">
              {recap.ratings.map((rating) => <div key={rating.key}>
                <dt>{rating.label}</dt>
                <dd>{rating.average != null ? <><strong>{rating.average.toFixed(1)}/5</strong><span>{rating.days}/7 days</span></> : <span>Not logged</span>}</dd>
              </div>)}
            </dl> : <p>No hunger, energy, food-noise, or sleep ratings were recorded for this week.</p>}
            <p className="recap-method">Averages use recorded days only, with each date counted once. Missing ratings stay unknown.</p>
            {recap.symptomDays > 0 && <p className="recap-method">Feeling fine was explicitly recorded on {recap.feelingFineDays} of {recap.symptomDays} symptom-log dates, with no contradictory symptoms on those dates.</p>}
          </section>
          {recap.activityGroups.length > 0 && <section>
            <h4>Movement on record</h4>
            <dl className="recap-ratings">{recap.activityGroups.map((group) => <div key={group.type}>
              <dt>{group.label}</dt><dd><strong>{Number(group.minutes.toFixed(1))} min</strong><span>{group.count} {group.count === 1 ? "entry" : "entries"}</span></dd>
            </div>)}</dl>
            <p className="recap-method">Workout totals include the whole logged activity. Continuous-run details appear only when explicitly recorded for a C25K session.</p>
          </section>}
          <section>
            <h4>Open a saved entry</h4>
            {sources.length ? <ul className="recap-sources">{sources.map((entry) => {
              const summary = entrySummary(entry, data.settings.unit);
              return <li key={`${entry.kind}:${entry.item.id}`}><button type="button" onClick={() => openSource(entry)}>
                <span><strong>{summary.title}</strong><small>{fmtDay(entry.item.ts)} · {summary.sub}</small></span><ArrowUpRight size={16} />
              </button></li>;
            })}</ul> : <p>There are no saved entries for these dates.</p>}
            {recap.sources.length > 8 && <button type="button" className="recap-source-toggle" aria-expanded={allSources} onClick={() => setAllSources(!allSources)}>
              {allSources ? "Show fewer entries" : `Show all ${recap.sources.length} entries`}
            </button>}
          </section>
          <button type="button" className="btn btn-subtle btn-block" onClick={() => onOpenDaily(recap.dailyDays.at(-1) ?? recap.startDay)}>Add or update a daily detail</button>
        </div>
      </details>
    </section>
  );
}
