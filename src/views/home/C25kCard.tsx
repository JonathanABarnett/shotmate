import { useState } from "react";
import type { AppData, Entry, Settings } from "../../types";
import { c25kFocus, c25kWeekSummary, MAX_C25K_WEEK } from "../../lib/c25k";
import { fmtDay } from "../../lib/dates";
import { useNow } from "../../hooks/useNow";
import { useStore } from "../../store/StoreProvider";

export default function C25kCard({ data, onLogActivity, onEdit }: {
  data: AppData;
  onLogActivity: () => void;
  onEdit: (entry: Entry) => void;
}) {
  const { dispatch } = useStore();
  const now = useNow();
  const summary = c25kWeekSummary(data, now);
  const status = data.settings.c25kStatus ?? "active";
  const focus = c25kFocus(data.settings, data.activities, now);
  const manualWeek = Number.isInteger(data.settings.c25kWeek) && data.settings.c25kWeek! >= 1 && data.settings.c25kWeek! <= MAX_C25K_WEEK;
  const [editing, setEditing] = useState(false);
  const patch = (value: Partial<Settings>) => dispatch({ type: "updateSettings", patch: value });
  const setWeek = (week: number | undefined) => patch({ c25kWeek: week, c25kFocus: undefined });

  return (
    <section className="card c25k-card">
      <div className="card-title-row">
        <div><h3 className="card-title">Your C25K chapter</h3><div className="card-sub">Your place, at your pace.</div></div>
        <span className="c25k-week">Week {summary.week}</span>
      </div>
      {status === "paused" ? <p className="c25k-intro">Taking a pause. Your place and every session you logged are still here.</p>
        : status === "complete" ? <p className="c25k-intro">You've marked this chapter complete. Your sessions are here to look back on.</p>
        : <><div className="c25k-focus-label">On your mind</div><p className="c25k-focus">{focus}</p>
          <p className="c25k-intro">{summary.week === 5
            ? "Week five has felt daunting before. This time, you have a place to keep the whole story: attempts, repeats, and the moments you're proud of."
            : "Keep the whole story here: sessions, repeats, and the moments you're proud of."}</p></>}
      <p className="field-hint">{manualWeek ? "Showing the week you chose in Set my place." : "Your week follows your latest logged C25K session."}</p>
      <div className="c25k-session-row" aria-label={`Recorded sessions for week ${summary.week}`}>
        {[1, 2, 3].map((session) => <div key={session} className={`c25k-session${summary.completed.has(session) ? ' done' : summary.attempted.has(session) ? ' attempted' : ''}`}>
          <strong>Session {session}</strong><span>{summary.completed.has(session) ? '✓ As planned' : summary.attempted.has(session) ? 'Adapted & logged' : 'Not recorded'}</span>
        </div>)}
      </div>
      <p className="field-hint">Only sessions you label C25K appear here. Repeats stay in your history.</p>
      {summary.longestRunMinutes != null && summary.longestRunMinutes > 0 && <p className="c25k-evidence"><strong>{summary.longestRunMinutes} min</strong> longest continuous run you've recorded across your C25K sessions.</p>}
      {summary.sessions.length > 0 && <details className="c25k-history"><summary>This week's recorded sessions ({summary.sessions.length})</summary>
        <ul>{summary.sessions.map((activity) => <li key={activity.id}><button className="link-btn" onClick={() => onEdit({ kind: "activity", item: activity })}>
          {fmtDay(activity.ts)} · {activity.c25k!.session ? `Session ${activity.c25k!.session}` : 'Session not specified'} · {activity.minutes} min · {activity.c25k!.outcome === 'adapted' ? 'adapted' : 'as planned'}
        </button></li>)}</ul>
      </details>}
      <div className="c25k-actions"><button className="btn btn-primary" onClick={onLogActivity}>Log a C25K session</button>
        <button className="link-btn" aria-expanded={editing} onClick={() => setEditing(!editing)}>Set my place</button></div>
      {editing && <div className="c25k-settings">
        <label>Current week<select className="input" value={manualWeek ? summary.week : ''} onChange={(event) => setWeek(event.target.value ? Number(event.target.value) : undefined)}>
          <option value="">Follow latest C25K session</option>
          {Array.from({ length: MAX_C25K_WEEK }, (_, index) => <option key={index + 1} value={index + 1}>Week {index + 1}</option>)}
        </select></label>
        <label>Where I am<select className="input" value={status} onChange={(event) => patch({ c25kStatus: event.target.value as Settings['c25kStatus'] })}>
          <option value="active">Working on it</option><option value="paused">Taking a pause</option><option value="complete">Program complete</option>
        </select></label>
        <label>What I'm working toward<input className="input" maxLength={120} value={data.settings.c25kFocus ?? ''} placeholder={focus}
          onChange={(event) => patch({ c25kFocus: event.target.value || undefined })} /></label>
        <p className="field-hint">Follow your latest logged session, or choose a week to keep it here until you change it. Your history stays intact, and the calendar never moves you forward.</p>
      </div>}
    </section>
  );
}
