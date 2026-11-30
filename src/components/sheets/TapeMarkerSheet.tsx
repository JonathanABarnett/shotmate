import { useState } from "react";
import type { MeasureKey, TapeMarker } from "../../types";
import { uid } from "../../lib/ids";
import { fmtLength, fromDisplayLength, lengthUnit, MEASURES, measureSeries, toDisplayLength } from "../../lib/measures";
import { useStore } from "../../store/StoreProvider";
import Sheet from "../Sheet";
import { EntryBadge } from "../entryKinds";
import ChipGroup from "../form/ChipGroup";
import { Field } from "../form/fields";
import OptionalNumberField from "../form/OptionalNumberField";
import EntrySheetFooter from "../form/EntrySheetFooter";
import type { EntrySheetProps } from "./types";

/** A personal tape target — a shirt size, a belt notch — drawn on the tape projection. */
export default function TapeMarkerSheet({ onClose, onDone, existing }: EntrySheetProps & { existing?: TapeMarker }) {
  const { data, dispatch } = useStore();
  const unit = data.settings.unit;
  const lu = lengthUnit(unit);
  const markers = data.settings.tapeMarkers ?? [];
  // a marker only shows on a tape that has readings — offer those, plus the one being edited
  const tracked = MEASURES.filter((m) => m.key === existing?.measure || measureSeries(data.measures, m.key).length > 0);

  const [label, setLabel] = useState(existing?.label ?? "");
  const [measure, setMeasure] = useState<MeasureKey>(existing?.measure ?? tracked[0]?.key ?? "chest");
  const [inches, setInches] = useState<number | undefined>(existing?.inches);
  const latest = measureSeries(data.measures, measure).at(-1)?.inches;
  const measureLabel = MEASURES.find((m) => m.key === measure)!.label;

  const setMarkers = (tapeMarkers: TapeMarker[]) => dispatch({ type: "updateSettings", patch: { tapeMarkers } });

  const finish = (message: string, undo?: () => void) => {
    onDone(message, undo);
    onClose();
  };

  const save = () => {
    if (!label.trim() || inches == null) return;
    const marker: TapeMarker = { id: existing?.id ?? uid(), label: label.trim(), measure, inches };
    setMarkers([...markers.filter((m) => m.id !== marker.id), marker]);
    finish(existing ? "Marker updated" : "Marker added 📍");
  };

  const remove = () => {
    if (!existing) return;
    setMarkers(markers.filter((m) => m.id !== existing.id));
    finish("Marker removed", () => setMarkers(markers));
  };

  return (
    <Sheet title={existing ? "Edit marker" : "Add a tape marker"} icon={<EntryBadge kind="measure" />} onClose={onClose}>
      <Field label="What is it?" hint="A shirt size, a belt notch, the jeans at the back of the closet.">
        <input className="input" placeholder="Medium shirts" value={label} onChange={(e) => setLabel(e.target.value)} autoFocus={!existing} />
      </Field>
      <Field label="Which tape?">
        <ChipGroup options={tracked} selected={[measure]} onToggle={(key) => setMeasure(key as MeasureKey)} />
      </Field>
      <OptionalNumberField
        label="Fits at"
        hint={latest != null ? `${measureLabel} reads ${fmtLength(latest, unit)} ${lu} today.` : undefined}
        suffix={lu}
        value={inches != null ? Math.round(toDisplayLength(inches, unit) * 10) / 10 : undefined}
        onChange={(value) => setInches(value != null ? Math.round(fromDisplayLength(value, unit) * 100) / 100 : undefined)}
        max={unit === "lbs" ? 120 : 300}
      />
      <EntrySheetFooter
        saveLabel={existing ? "Save changes" : "Add marker"}
        onSave={save}
        disabled={!label.trim() || inches == null}
        onDelete={existing ? remove : undefined}
      />
    </Sheet>
  );
}
