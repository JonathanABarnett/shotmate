import { useState } from "react";
import type { ActivityEntry, ActivityType, C25kSession, Scale5 } from "../../types";
import { ACTIVITY_TYPES, distanceUnit, KM_PER_MI } from "../../lib/activity";
import { currentC25kWeek, MAX_C25K_WEEK, validC25kSession } from "../../lib/c25k";
import { uid } from "../../lib/ids";
import { useStore } from "../../store/StoreProvider";
import Sheet from "../Sheet";
import { EntryBadge } from "../entryKinds";
import { DateTimeField, Field, NoteField } from "../form/fields";
import ChipGroup from "../form/ChipGroup";
import Stepper from "../form/Stepper";
import OptionalNumberField from "../form/OptionalNumberField";
import EntrySheetFooter from "../form/EntrySheetFooter";
import { activityReply } from "../../lib/logReplies";
import type { EntrySheetProps } from "./types";

export default function LogActivitySheet({ onClose, onDone, existing, c25kDraft = false }: EntrySheetProps & { existing?: ActivityEntry; c25kDraft?: boolean }) {
  const { data, dispatch } = useStore();
  const unit = data.settings.unit;
  const du = distanceUnit(unit);
  const recordedC25k = existing?.c25k;

  const [type, setType] = useState<ActivityType>(existing?.type ?? (c25kDraft ? "run" : "walk"));
  const [minutes, setMinutes] = useState(existing?.minutes ?? 30);
  const [durationDraft, setDurationDraft] = useState<string | null>(null);
  const [distanceMi, setDistanceMi] = useState<number | undefined>(existing?.distanceMi);
  const [ts, setTs] = useState(existing?.ts ?? Date.now());
  const [note, setNote] = useState(existing?.note ?? "");
  const [isC25k, setIsC25k] = useState(Boolean(recordedC25k) || c25kDraft);
  const [week, setWeek] = useState(typeof recordedC25k?.week === 'number' ? recordedC25k.week : currentC25kWeek(data.settings, data.activities));
  const [session, setSession] = useState<number | undefined>(typeof recordedC25k?.session === 'number' ? recordedC25k.session : undefined);
  const [outcome, setOutcome] = useState<C25kSession['outcome'] | ''>(recordedC25k?.outcome === 'completed' || recordedC25k?.outcome === 'adapted' ? recordedC25k.outcome : '');
  const [longest, setLongest] = useState(recordedC25k?.longestRunMinutes != null ? String(recordedC25k.longestRunMinutes) : '');
  const [felt, setFelt] = useState<Scale5 | undefined>(typeof recordedC25k?.felt === 'number' ? recordedC25k.felt : undefined);
  const [intervals, setIntervals] = useState(typeof recordedC25k?.intervals === 'string' ? recordedC25k.intervals : '');
  const eligibleType = type === 'run' || type === 'walk';
  const tagging = isC25k && eligibleType;
  const candidate: C25kSession | undefined = outcome ? {
    week, session, outcome, longestRunMinutes: longest.trim() === '' ? undefined : Number(longest), felt, intervals: intervals.trim() || undefined,
  } : undefined;
  const validSession = candidate ? validC25kSession({ type, minutes, c25k: candidate }) : undefined;
  const validTime = Number.isFinite(ts) && ts <= Date.now();
  const valid = validTime && Number.isFinite(minutes) && minutes > 0 && (!tagging || Boolean(validSession));
  const draft = JSON.stringify({ type, minutes, durationDraft: durationDraft ?? String(minutes), distanceMi, ts, note, isC25k, week, session, outcome, longest, felt, intervals });
  const [baseline] = useState(draft);
  const requestClose = () => { if (draft === baseline || window.confirm('Discard your unsaved activity changes?')) onClose(); };

  const finish = (message: string, undo?: () => void) => {
    onDone(message, undo);
    onClose();
  };

  const save = () => {
    if (!valid) return;
    const entry: ActivityEntry = {
      id: existing?.id ?? uid(),
      ts,
      type,
      minutes,
      distanceMi,
      note: note.trim() || undefined,
      imported: existing?.imported,
      c25k: tagging ? validSession : (recordedC25k && !isC25k) || (existing && type !== existing.type && !eligibleType) ? null : existing?.c25k,
    };
    dispatch({ type: "upsert", collection: "activities", item: entry });
    finish(existing ? "Activity updated" : tagging ? (outcome === 'adapted' ? 'Adapted session saved. The whole story belongs here 💜' : 'C25K session saved. Give yourself a little credit 👟') : activityReply(data, entry));
  };

  const remove = () => {
    if (!existing) return;
    dispatch({ type: "remove", collection: "activities", id: existing.id });
    finish("Entry deleted", () => dispatch({ type: "upsert", collection: "activities", item: existing }));
  };

  return (
    <Sheet title={existing ? "Edit activity" : c25kDraft ? "Log a C25K session" : "Log activity"} icon={<EntryBadge kind="activity" />} onClose={requestClose}>
      <Field label="What did you do?">
        <ChipGroup
          options={ACTIVITY_TYPES.map((t) => ({ key: t.key, label: `${t.emoji} ${t.label}` }))}
          selected={[type]}
          onToggle={(key) => setType(key as ActivityType)}
        />
      </Field>
      <Field label="How long?">
        <Stepper value={minutes} onChange={setMinutes} onDraftChange={setDurationDraft} step={tagging ? 1 : 5} min={1} max={600} unit="min" />
      </Field>
      {eligibleType && <label className="c25k-log-toggle"><input type="checkbox" checked={isC25k} onChange={(event) => setIsC25k(event.target.checked)} />This was a C25K session</label>}
      {tagging && <div className="c25k-log-fields">
        <div className="c25k-log-grid">
          <Field label="Program week"><select className="input" aria-label="Program week" value={week} onChange={(event) => setWeek(Number(event.target.value))}>
            {Array.from({ length: MAX_C25K_WEEK }, (_, index) => <option key={index + 1} value={index + 1}>Week {index + 1}</option>)}
          </select></Field>
          <Field label="Session (optional)"><select className="input" aria-label="C25K session number" value={session ?? ''} onChange={(event) => setSession(event.target.value ? Number(event.target.value) : undefined)}>
            <option value="">Not specified</option>{[1, 2, 3].map((number) => <option key={number} value={number}>Session {number}</option>)}
          </select></Field>
        </div>
        <Field label="How did it go?" hint="Repeats and adjusted sessions stay part of your record.">
          <div className="c25k-log-outcomes" role="group" aria-label="Session outcome">
            <button className={`chip${outcome === 'completed' ? ' active' : ''}`} aria-pressed={outcome === 'completed'} onClick={() => setOutcome('completed')}>As planned</button>
            <button className={`chip${outcome === 'adapted' ? ' active' : ''}`} aria-pressed={outcome === 'adapted'} onClick={() => setOutcome('adapted')}>Adapted today</button>
          </div>
        </Field>
        <Field label="Longest continuous run (optional)" hint="Enter only your longest uninterrupted running interval. Your total workout can include walking and warm-up time.">
          <div className="input-row"><input className="input" aria-label="Longest continuous run in minutes" inputMode="decimal" value={longest} placeholder="Not recorded" onChange={(event) => setLongest(event.target.value)} /><div className="input input-suffix">min</div></div>
        </Field>
        <Field label="How it felt (optional)"><select className="input" aria-label="How the C25K session felt" value={felt ?? ''} onChange={(event) => setFelt(event.target.value ? Number(event.target.value) as Scale5 : undefined)}>
          <option value="">Not recorded</option><option value="1">1 · Very hard</option><option value="2">2 · Hard</option><option value="3">3 · Mixed</option><option value="4">4 · Good</option><option value="5">5 · Great</option>
        </select></Field>
        <Field label="Intervals (optional)"><input className="input" aria-label="C25K intervals" value={intervals} maxLength={200} placeholder="Your run/walk intervals" onChange={(event) => setIntervals(event.target.value)} /></Field>
        {!outcome && <p className="field-hint">Choose “As planned” or “Adapted today” to save this session.</p>}
        {outcome && !validSession && <p className="c25k-log-error" role="alert">Check the program week and session details. The continuous run must be a number between zero and your total workout minutes.</p>}
      </div>}
      <OptionalNumberField
        label="Distance (optional)"
        suffix={du}
        placeholder="—"
        value={distanceMi != null ? Math.round((unit === "lbs" ? distanceMi : distanceMi * KM_PER_MI) * 10) / 10 : undefined}
        onChange={(v) => setDistanceMi(v != null ? Math.round((unit === "lbs" ? v : v / KM_PER_MI) * 100) / 100 : undefined)}
        max={300}
      />
      <DateTimeField value={ts} onChange={setTs} />
      {!validTime && <p className="c25k-log-error" role="alert">Choose a valid time that has already happened.</p>}
      <NoteField value={note} onChange={setNote} />
      <EntrySheetFooter
        saveLabel={existing ? "Save changes" : "Log activity"}
        onSave={save}
        disabled={!valid}
        onDelete={existing ? remove : undefined}
      />
    </Sheet>
  );
}
