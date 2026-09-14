import { useState } from "react";
import { Heart, RefreshCw, Sparkles, TrendingUp } from "lucide-react";
import type { AppData, Entry } from "../../types";
import { buildEncouragementPool, takeEncouragement, type EncouragementMode, type EncouragementReply } from "../../lib/crew/encouragement";
import { CREW } from "../../lib/crew/cast";
import CrewAvatar from "../../components/CrewAvatar";
import type { TrendPanelKey } from "../trends/TrendsView";

interface Props {
  data: AppData;
  onOpenDaily: (day?: number) => void;
  onEdit: (entry: Entry) => void;
  onSeeTrends: (panel?: TrendPanelKey) => void;
}

const OPTIONS = [
  { mode: "hype", label: "Hype me up", Icon: Sparkles },
  { mode: "gentle", label: "Keep it gentle", Icon: Heart },
  { mode: "progress", label: "Show my progress", Icon: TrendingUp },
] as const;

/** Private, on-demand replies from the fictional cast; requests never enter the feed. */
export default function CrewEncouragement({ data, onOpenDaily, onEdit, onSeeTrends }: Props) {
  const [mode, setMode] = useState<EncouragementMode>();
  const [reply, setReply] = useState<EncouragementReply>();
  const [seen, setSeen] = useState<Record<EncouragementMode, string[]>>({ hype: [], gentle: [], progress: [] });
  const [requestNumber, setRequestNumber] = useState(0);
  const [sourceOpen, setSourceOpen] = useState(false);
  const allMuted = CREW.every((member) => data.settings.crewMutedIds?.includes(member.id));
  // Changing context or muting a speaker removes an outdated answer immediately.
  const pool = mode ? buildEncouragementPool(data, mode) : [];
  const visible = reply ? pool.find((candidate) => candidate.key === reply.key) : undefined;

  const request = (nextMode: EncouragementMode) => {
    const next = takeEncouragement(buildEncouragementPool(data, nextMode), seen[nextMode], reply?.key);
    setSeen((previous) => ({ ...previous, [nextMode]: next.seenKeys }));
    setReply(next.reply);
    setMode(nextMode);
    setSourceOpen(false);
    setRequestNumber((number) => number + 1);
  };

  const openSource = () => {
    const evidence = visible?.evidence;
    if (!evidence) return;
    if (evidence.sourceKind === "daily") onOpenDaily(evidence.sourceDay);
    else if (evidence.sourceKind === "weight") {
      const item = data.weights.find((entry) => entry.id === evidence.sourceId);
      if (item) onEdit({ kind: "weight", item });
      else onSeeTrends("weight");
    }
    else if (evidence.sourceKind === "win") {
      const item = data.wins.find((entry) => entry.id === evidence.sourceId);
      if (item) onEdit({ kind: "win", item });
      else onSeeTrends("insights");
    } else {
      const item = data.activities.find((entry) => entry.id === evidence.sourceId);
      if (item) onEdit({ kind: "activity", item });
      else onSeeTrends("activity");
    }
  };

  return (
    <div className="crew-encouragement">
      <div className="crew-encouragement-heading">A little backup, whenever you need it</div>
      <p className="crew-encouragement-intro">Pick the kind of support you want from your fictional crew.</p>
      <div className="crew-request-buttons" role="group" aria-label="Ask your crew for encouragement">
        {OPTIONS.map(({ mode: choice, label, Icon }) => (
          <button key={choice} className={`crew-request${mode === choice ? " active" : ""}`} disabled={allMuted} aria-pressed={mode === choice} onClick={() => request(choice)}>
            <Icon size={15} aria-hidden="true" /> {label}
          </button>
        ))}
      </div>
      <div className="crew-answer-region" aria-live="polite" aria-atomic="true">
        {allMuted ? <p className="field-hint">Your crew is muted. Open “Tune your crew” below to bring someone back for a little encouragement.</p> : visible ? (
          <div className={`crew-answer crew-answer-${mode}`} key={requestNumber}>
            <div className="crew-answer-meta"><CrewAvatar member={visible.member} size={30} /><strong>{visible.member.name}</strong><span>Your fictional crew</span></div>
            {visible.context && <p className="crew-answer-context">{visible.context}</p>}
            {visible.evidence && <div className="crew-progress-fact">{visible.evidence.title}</div>}
            <p className="crew-answer-text">{visible.text}</p>
          </div>
        ) : mode ? <p className="field-hint">Your crew or program context changed. Pick a button for a fresh reply.</p> : null}
      </div>
      {visible && !allMuted && <div className="crew-answer-actions">
        <button className="link-btn" onClick={() => request(mode!)}><RefreshCw size={13} aria-hidden="true" /> Another one</button>
        {visible.evidence && <button className="link-btn" aria-expanded={sourceOpen} onClick={() => setSourceOpen((open) => !open)}>From your actual log</button>}
      </div>}
      {visible?.evidence && sourceOpen && <div className="crew-source crew-encouragement-source">
        <p>{visible.evidence.detail}</p>
        <button className="link-btn" onClick={openSource}>{visible.evidence.sourceKind === "daily" ? "View daily log" : visible.evidence.sourceKind === "win" ? "View win" : visible.evidence.sourceKind === "weight" ? "View weight" : "View activity"}</button>
      </div>}
    </div>
  );
}
