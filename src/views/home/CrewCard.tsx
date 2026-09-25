import { useMemo, useState } from "react";
import type { AppData, CrewStyle, Entry } from "../../types";
import { crewDoesC25k, crewFeed, crewStartLabel, type CrewComment } from "../../lib/crew";
import { CREW } from "../../lib/crew/cast";
import { fmtDayFull, fmtTime, startOfDay } from "../../lib/dates";
import CrewAvatar from "../../components/CrewAvatar";
import { useNow } from "../../hooks/useNow";
import { useStore } from "../../store/StoreProvider";
import type { TrendPanelKey } from "../trends/TrendsView";
import CrewEncouragement from "./CrewEncouragement";
import { currentC25kWeek } from "../../lib/c25k";

const PREVIEW = 4;
const EXPANDED = 12;

const when = (ts: number) => (startOfDay(ts) === startOfDay(Date.now()) ? `Today · ${fmtTime(ts)}` : fmtDayFull(ts));

/** The crew's feed: their reactions to your moments and their own updates, newest first. */
export default function CrewCard({ data, onOpenDaily, onEdit, onSeeTrends }: {
  data: AppData;
  onOpenDaily: (day?: number) => void;
  onEdit: (entry: Entry) => void;
  onSeeTrends: (panel?: TrendPanelKey) => void;
}) {
  const { dispatch } = useStore();
  const now = useNow();
  const feed = useMemo(() => crewFeed(data, now), [data, now]);
  const [expanded, setExpanded] = useState(false);
  const [contextKey, setContextKey] = useState<string>();
  const shown = feed.slice(0, expanded ? EXPANDED : PREVIEW);
  const settings = data.settings;
  const muted = settings.crewMutedIds ?? [];
  const favorite = settings.crewFavoriteIds ?? [];
  const toggle = (key: "crewMutedIds" | "crewFavoriteIds", id: string) => {
    const values = settings[key] ?? [];
    dispatch({ type: "updateSettings", patch: { [key]: values.includes(id) ? values.filter((value) => value !== id) : [...values, id] } });
  };
  const openSource = (comment: CrewComment) => {
    if (comment.sourceKind === "daily" && comment.sourceDay != null) onOpenDaily(comment.sourceDay);
    else if (comment.sourceKind === "win") {
      const item = data.wins.find((win) => win.id === comment.sourceId);
      if (item) onEdit({ kind: "win", item });
    } else if (comment.sourceKind === "activity") {
      const item = data.activities.find((activity) => activity.id === comment.sourceId);
      if (item) onEdit({ kind: "activity", item });
    } else onSeeTrends(comment.sourceKind === "effect" ? "effects" : "insights");
  };

  return (
    <section className="card crew-card">
      <div className="card-title-row">
        <div>
          <h3 className="card-title">Your crew</h3>
          <div className="card-sub">Your fictional cheering section. Their posts and reactions are created on this device.</div>
        </div>
      </div>
      <CrewEncouragement data={data} onOpenDaily={onOpenDaily} onEdit={onEdit} onSeeTrends={onSeeTrends} />
      <details className="crew-controls">
        <summary>Tune your crew</summary>
        <div className="crew-controls-body">
          <p className="field-hint">Started {crewStartLabel(settings)}{crewDoesC25k(settings) ? ` · C25K ${settings.c25kStatus === "paused" ? "paused" : settings.c25kStatus === "complete" ? "complete" : `week ${currentC25kWeek(settings, data.activities, now)}`}` : ""}. Your logs give the crew the rest of the story.</p>
          <div className="chip-row" role="group" aria-label="Crew activity level">
            {([['quiet', 'Quiet'], ['balanced', 'Balanced'], ['lively', 'Lively']] as [CrewStyle, string][]).map(([style, label]) => (
              <button key={style} className={`chip${(settings.crewStyle ?? 'balanced') === style ? ' active' : ''}`} aria-pressed={(settings.crewStyle ?? 'balanced') === style}
                onClick={() => dispatch({ type: "updateSettings", patch: { crewStyle: style } })}>{label}</button>
            ))}
          </div>
          <p className="field-hint">Up to 1, 3, or 5 posts a day. Favorites get more of the replies.</p>
          <div className="crew-cast-controls">
            {CREW.map((member) => (
              <div className="crew-cast-row" key={member.id}>
                <span className="crew-cast-name"><CrewAvatar member={member} />{member.name}</span>
                <button className={`crew-choice${favorite.includes(member.id) ? ' active' : ''}`} aria-label={`Favorite ${member.name}`} aria-pressed={favorite.includes(member.id)} onClick={() => toggle('crewFavoriteIds', member.id)}>{favorite.includes(member.id) ? '★ Favorite' : '☆ Favorite'}</button>
                <button className="crew-choice" aria-label={`${muted.includes(member.id) ? 'Unmute' : 'Mute'} ${member.name}`} aria-pressed={muted.includes(member.id)} onClick={() => toggle('crewMutedIds', member.id)}>{muted.includes(member.id) ? 'Unmute' : 'Mute'}</button>
              </div>
            ))}
          </div>
          <label className="crew-start-label">Your start date, in your words
            <input className="input" value={settings.crewStartLabel ?? "August 21"} maxLength={60} placeholder="August 21"
              onChange={(event) => dispatch({ type: 'updateSettings', patch: { crewStartLabel: event.target.value } })} />
          </label>
          <label className="crew-context-toggle"><input type="checkbox" checked={crewDoesC25k(settings)} onChange={(event) => dispatch({ type: 'updateSettings', patch: { crewC25k: event.target.checked } })} />Include C25K encouragement</label>
        </div>
      </details>
      {feed.length === 0 ? (
        <p className="field-hint">{muted.length >= CREW.length ? "Your crew is muted. You can bring anyone back above." : "The crew will chime in as your story unfolds. There's nothing extra you need to log."}</p>
      ) : (
        <div className="crew-list">
          {shown.map((c) => (
            <div className={`crew-item${c.gentle ? ' crew-item-gentle' : ''}`} key={c.key}>
              <CrewAvatar member={c.member} />
              <div className="crew-main">
                <div className="crew-meta">
                  <span className="crew-name">{c.member.name}</span> · {when(c.ts)}
                  {c.about && <span className="crew-about"> · on “{c.about}”</span>}
                </div>
                <div className="crew-text">{c.text}</div>
                {(c.detail || c.sourceKind) && <div className="crew-context">
                  <button className="link-btn" aria-expanded={contextKey === c.key} onClick={() => setContextKey(contextKey === c.key ? undefined : c.key)}>Behind this comment</button>
                  {contextKey === c.key && <div className="crew-source">
                    {c.detail && <p>{c.detail}</p>}
                    {c.sourceKind && <button className="link-btn" onClick={() => openSource(c)}>{c.sourceKind === 'daily' ? 'View daily log' : c.sourceKind === 'win' ? 'View win' : c.sourceKind === 'activity' ? 'View activity' : c.sourceKind === 'effect' ? 'Open Feels' : 'Open Insights'}</button>}
                  </div>}
                </div>}
              </div>
            </div>
          ))}
        </div>
      )}
      {feed.length > PREVIEW && (
        <button className="link-btn moment-more" onClick={() => setExpanded((v) => !v)}>
          {expanded ? "Show fewer" : "Show more"}
        </button>
      )}
    </section>
  );
}
