import { useState } from "react";
import type { FullSignal, PastFullEntry } from "../../types";
import { uid } from "../../lib/ids";
import { FULL_SIGNALS, PAST_FULL_REASONS } from "../../lib/pastFull";
import { useStore } from "../../store/StoreProvider";
import Sheet from "../Sheet";
import { EntryBadge } from "../entryKinds";
import ChipGroup from "../form/ChipGroup";
import { DateTimeField, Field, NoteField } from "../form/fields";
import EntrySheetFooter from "../form/EntrySheetFooter";
import type { EntrySheetProps } from "./types";

const REASON_OPTIONS = PAST_FULL_REASONS.map((reason) => ({ key: reason, label: reason }));

/** Nothing here is required — the tap itself is the data; the chips are for the days there's a reason worth keeping. */
export default function LogPastFullSheet({ onClose, onDone, existing }: EntrySheetProps & { existing?: PastFullEntry }) {
  const { dispatch } = useStore();
  const [signal, setSignal] = useState<FullSignal | undefined>(existing?.signal);
  const [reasons, setReasons] = useState<string[]>(existing?.reasons ?? []);
  const [ts, setTs] = useState(existing?.ts ?? Date.now());
  const [note, setNote] = useState(existing?.note ?? "");

  const toggleReason = (reason: string) =>
    setReasons((prev) => (prev.includes(reason) ? prev.filter((r) => r !== reason) : [...prev, reason]));

  const finish = (message: string, undo?: () => void) => {
    onDone(message, undo);
    onClose();
  };

  const save = () => {
    const entry: PastFullEntry = { id: existing?.id ?? uid(), ts, signal, reasons, note: note.trim() || undefined };
    dispatch({ type: "upsert", collection: "pastFull", item: entry });
    finish(existing ? "Entry updated" : "Noted — one meal, not a verdict");
  };

  const remove = () => {
    if (!existing) return;
    dispatch({ type: "remove", collection: "pastFull", id: existing.id });
    finish("Entry deleted", () => dispatch({ type: "upsert", collection: "pastFull", item: existing }));
  };

  return (
    <Sheet title={existing ? "Edit entry" : "Ate past full"} icon={<EntryBadge kind="pastFull" />} onClose={onClose}>
      <Field label="Did the full signal show up?" hint="Optional — a signal that never came and one that got overruled are different problems.">
        <ChipGroup
          options={FULL_SIGNALS}
          selected={signal ? [signal] : []}
          onToggle={(key) => setSignal(signal === key ? undefined : (key as FullSignal))}
        />
      </Field>
      <Field label="What was going on?" hint="Optional — tap any that fit.">
        <ChipGroup options={REASON_OPTIONS} selected={reasons} onToggle={toggleReason} />
      </Field>
      <DateTimeField value={ts} onChange={setTs} />
      <NoteField value={note} onChange={setNote} />
      <EntrySheetFooter saveLabel={existing ? "Save changes" : "Log it"} onSave={save} onDelete={existing ? remove : undefined} />
    </Sheet>
  );
}
