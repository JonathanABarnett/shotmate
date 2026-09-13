import { useState } from "react";
import { HeartPulse } from "lucide-react";
import type { AppData, CheckinEntry, CheckinMoment, CheckinSlot, DailyIntake, EffectEntry, Scale5, Severity } from "../../types";
import { ENERGY_LABELS, FOOD_NOISE_LABELS, HUNGER_LABELS, SCALE, SLEEP_LABELS, SLOTS, slotFor } from "../../lib/checkin";
import { fromLocalDateValue, startOfDay, toLocalDateValue } from "../../lib/dates";
import { returnToCheckinMessage } from "../../lib/dailyEncouragement";
import { EFFECT_OPTIONS, FEELING_FINE } from "../../lib/effects";
import { uid } from "../../lib/ids";
import { useStore } from "../../store/StoreProvider";
import Sheet from "../Sheet";
import ChipGroup from "../form/ChipGroup";
import EntrySheetFooter from "../form/EntrySheetFooter";
import { Field } from "../form/fields";
import SeverityPicker from "../form/SeverityPicker";
import type { EntrySheetProps } from "./types";

interface DailyDraft {
  checkin: CheckinEntry;
  effects: string[];
  severity: Severity;
  effect?: EffectEntry;
  intake?: DailyIntake;
  kcal: string;
  protein: string;
  water: string;
}

function draftFor(data: AppData, day: number): DailyDraft {
  const checkin = data.checkins.find((entry) => entry.day === day);
  const summaries = data.effects.filter((entry) => entry.checkinDay === day);
  const effect = summaries[0];
  const tags = [...new Set(summaries.flatMap((entry) => entry.effects))];
  const effects = tags.some((tag) => tag !== FEELING_FINE) ? tags.filter((tag) => tag !== FEELING_FINE) : tags;
  const intake = data.intake.find((entry) => entry.day === day);
  return {
    checkin: checkin ? { ...checkin, slots: { ...checkin.slots } } : { id: uid(), day },
    effects,
    severity: effect?.severity ?? 1,
    effect,
    intake,
    kcal: intake?.kcal != null ? String(intake.kcal) : "",
    protein: intake ? String(intake.proteinG) : "",
    water: intake ? String(intake.waterFlOz) : "",
  };
}

function toggleTag(selected: string[], key: string): string[] {
  if (key === FEELING_FINE) return selected.includes(key) ? [] : [FEELING_FINE];
  const rest = selected.filter((tag) => tag !== FEELING_FINE);
  return rest.includes(key) ? rest.filter((tag) => tag !== key) : [...rest, key];
}

function Rating({ label, tone, value, labels, onChange }: {
  label: string;
  tone: "hunger" | "energy" | "sleep" | "food-noise";
  value?: Scale5;
  labels: Record<Scale5, string>;
  onChange: (value: Scale5 | undefined) => void;
}) {
  return (
    <div className="checkin-row daily-rating">
      <div className="row-between">
        <span className="checkin-label">{label}</span>
        <span className="scale-value">{value != null ? labels[value] : "Optional"}</span>
      </div>
      <div className="scale-dots" role="group" aria-label={label}>
        {SCALE.map((rating) => (
          <button
            key={rating}
            type="button"
            aria-pressed={value === rating}
            aria-label={`${label} ${rating}: ${labels[rating]}${value === rating ? ". Tap again to clear" : ""}`}
            className={`scale-dot ${tone}${value === rating ? " active" : ""}`}
            onClick={() => onChange(value === rating ? undefined : rating)}
          >
            {rating}
          </button>
        ))}
      </div>
      <div className="scale-ends" aria-hidden="true"><span>{labels[1]}</span><span>{labels[5]}</span></div>
    </div>
  );
}

const validTotal = (value: string) => value.trim() === "" || (Number.isFinite(Number(value)) && Number(value) >= 0);

export default function LogDailySheet({ onClose, onDone, day: initialDay }: EntrySheetProps & { day?: number }) {
  const { data, dispatch } = useStore();
  const today = startOfDay(Date.now());
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const [day, setDay] = useState(() => startOfDay(Math.min(initialDay ?? today, today)));
  const [draft, setDraft] = useState(() => draftFor(data, day));
  const [baseline, setBaseline] = useState(draft);
  const [slot, setSlot] = useState<CheckinSlot>(() => day === today ? slotFor(Date.now()) : "evening");
  const [dateError, setDateError] = useState("");
  const dirty = JSON.stringify(draft) !== JSON.stringify(baseline);
  const moment = draft.checkin.slots?.[slot];
  const currentSlotIndex = SLOTS.findIndex(({ key }) => key === slotFor(Date.now()));
  const fine = draft.effects.includes(FEELING_FINE);
  const fuelEdited = draft.kcal !== baseline.kcal || draft.protein !== baseline.protein || draft.water !== baseline.water;
  const fuelValid = [draft.kcal, draft.protein, draft.water].every(validTotal);
  const hasLegacy = draft.checkin.hunger != null || draft.checkin.energy != null;

  const update = (patch: Partial<DailyDraft>) => setDraft((previous) => ({ ...previous, ...patch }));
  const setCheckin = (patch: Partial<CheckinEntry>) => setDraft((previous) => ({ ...previous, checkin: { ...previous.checkin, ...patch } }));
  const setMoment = (key: keyof CheckinMoment, value: Scale5 | undefined) => setDraft((previous) => ({
    ...previous,
    checkin: {
      ...previous.checkin,
      slots: {
        ...previous.checkin.slots,
        [slot]: { ...previous.checkin.slots?.[slot], [key]: value },
      },
    },
  }));

  const close = () => {
    if (!dirty || window.confirm("Discard your unsaved daily log changes?")) onClose();
  };

  const pickDay = (next: number) => {
    if (!Number.isFinite(next) || startOfDay(next) > today) {
      setDateError("Choose today or an earlier date.");
      return;
    }
    setDateError("");
    const nextDay = startOfDay(next);
    if (nextDay === day) return;
    if (dirty && !window.confirm("Switch days and discard your unsaved changes? Choose Cancel to keep editing this day.")) return;
    const nextDraft = draftFor(data, nextDay);
    setDay(nextDay);
    setDraft(nextDraft);
    setBaseline(nextDraft);
    setSlot(nextDay === today ? slotFor(Date.now()) : "evening");
  };

  const save = () => {
    if (!dirty || !fuelValid || day > today) return;
    const checkin: CheckinEntry = { ...draft.checkin, day, note: draft.checkin.note?.trim() || undefined };
    const noon = new Date(day);
    noon.setHours(12);
    const effect: EffectEntry | undefined = draft.effects.length > 0 ? {
      ...draft.effect,
      id: draft.effect?.id ?? uid(),
      ts: draft.effect?.ts ?? (day === today ? Date.now() : noon.getTime()),
      checkinDay: day,
      effects: draft.effects,
      severity: fine ? 1 : draft.severity,
    } : undefined;
    const intake: DailyIntake | undefined = fuelEdited ? {
      ...draft.intake,
      id: draft.intake?.id ?? uid(),
      day,
      proteinG: Number(draft.protein) || 0,
      waterFlOz: Number(draft.water) || 0,
      kcal: draft.kcal.trim() === "" ? undefined : Math.round(Number(draft.kcal)),
    } : undefined;
    dispatch({ type: "saveDailyLog", checkin, effect, intake });
    const hadLog = Boolean(data.checkins.some((entry) => entry.day === day) || baseline.effect || baseline.intake);
    const hasRating = checkin.hunger != null || checkin.energy != null || checkin.sleep != null ||
      Object.values(checkin.slots ?? {}).some((reading) => reading && Object.values(reading).some((value) => value != null));
    const hasContent = hasRating || Boolean(checkin.note) || Boolean(effect) || Boolean(intake);
    const returning = day === today && hasRating && !data.checkins.some((entry) => entry.day === day) && returnToCheckinMessage(data.checkins);
    const message = !hasContent ? "Daily log updated" : returning ? "Saved. Welcome back; this check-in counts." : hadLog ? "Updated. Your experience matters." : day < today ? "Saved. There’s room to catch up." : "Saved. Thanks for checking in with yourself.";
    onDone(message);
    onClose();
  };

  return (
    <Sheet title="Your daily log" icon={<span className="entry-ico violet"><HeartPulse size={19} /></span>} onClose={close}>
      <div className="daily-log">
        <p className="daily-intro">A few taps can help you spot patterns. Fill in what feels useful; every field is optional.</p>
        <div className="daily-date-row">
          <button className={`chip${day === today ? " active" : ""}`} aria-pressed={day === today} onClick={() => pickDay(today)}>Today</button>
          <button className={`chip${day === yesterday.getTime() ? " active" : ""}`} aria-pressed={day === yesterday.getTime()} onClick={() => pickDay(yesterday.getTime())}>Yesterday</button>
          <input
            className="input daily-date-input"
            type="date"
            aria-label="Daily log date"
            max={toLocalDateValue(today)}
            value={toLocalDateValue(day)}
            onChange={(event) => pickDay(event.target.value ? fromLocalDateValue(event.target.value) : NaN)}
          />
        </div>
        {dateError && <p className="daily-error" role="alert">{dateError}</p>}

        <div className="daily-section-title">How did you feel?</div>
        <div className="daily-slot-row" role="group" aria-label="Part of the day">
          {SLOTS.map(({ key, label, emoji }, index) => {
            const reading = draft.checkin.slots?.[key];
            const filled = reading?.hunger != null || reading?.energy != null || reading?.foodNoise != null;
            const laterToday = day === today && index > currentSlotIndex;
            return <button key={key} className={`chip${slot === key ? " active" : ""}`} disabled={laterToday} aria-pressed={slot === key} aria-label={`${label}${filled ? ", has ratings" : ""}${laterToday ? ", available later today" : ""}`} onClick={() => setSlot(key)}>{emoji} {label}{filled ? " ✓" : ""}</button>;
          })}
        </div>
        <Rating label="Hunger" tone="hunger" value={moment?.hunger} labels={HUNGER_LABELS} onChange={(value) => setMoment("hunger", value)} />
        <Rating label="Energy" tone="energy" value={moment?.energy} labels={ENERGY_LABELS} onChange={(value) => setMoment("energy", value)} />
        <details className="daily-extra" key={`noise-${day}-${slot}`} open={moment?.foodNoise != null ? true : undefined}>
          <summary>Food noise / cravings <span>{moment?.foodNoise != null ? `${moment.foodNoise} / 5` : "Optional"}</span></summary>
          <p className="field-hint">How much space did thoughts about food take up during this part of the day?</p>
          <Rating label="Food noise" tone="food-noise" value={moment?.foodNoise} labels={FOOD_NOISE_LABELS} onChange={(value) => setMoment("foodNoise", value)} />
        </details>
        <div className="daily-sleep">
          <Rating label="Sleep the night before" tone="sleep" value={draft.checkin.sleep} labels={SLEEP_LABELS} onChange={(sleep) => setCheckin({ sleep })} />
          <p className="field-hint">One sleep rating for this day. Tap any selected rating again to clear it.</p>
        </div>

        {hasLegacy && <details className="daily-extra">
          <summary>Earlier daily ratings <span>Saved before time slots</span></summary>
          <p className="field-hint">These ratings have no time of day. They stay in your daily averages unless you clear them.</p>
          <Rating label="Earlier hunger" tone="hunger" value={draft.checkin.hunger} labels={HUNGER_LABELS} onChange={(hunger) => setCheckin({ hunger })} />
          <Rating label="Earlier energy" tone="energy" value={draft.checkin.energy} labels={ENERGY_LABELS} onChange={(energy) => setCheckin({ energy })} />
        </details>}

        <details className="daily-extra" key={`symptoms-${day}`}>
          <summary>Symptoms <span>{fine ? "Feeling fine" : draft.effects.length > 0 ? `${draft.effects.length} selected` : "Optional"}</span></summary>
          <p className="field-hint daily-detail-hint">A summary of this day. Individual symptom entries remain in History.</p>
          <button className={`chip chip-fine${fine ? " active" : ""}`} aria-pressed={fine} onClick={() => update({ effects: toggleTag(draft.effects, FEELING_FINE) })}>😊 Feeling fine — no symptoms</button>
          <div className="spacer-8" />
          <ChipGroup options={EFFECT_OPTIONS.map((effect) => ({ key: effect, label: effect }))} selected={draft.effects} onToggle={(effect) => update({ effects: toggleTag(draft.effects, effect) })} />
          {draft.effects.length > 0 && !fine && <div className="daily-severity"><Field label="Overall intensity"><SeverityPicker value={draft.severity} onChange={(severity) => update({ severity })} /></Field></div>}
        </details>

        <details className="daily-extra" key={`fuel-${day}`}>
          <summary>Fuel totals <span>{draft.intake || fuelEdited ? "Review totals" : "Optional"}</span></summary>
          <p className="field-hint daily-detail-hint">Totals for the whole day, replacing what’s saved. Clear calories to remove them; clear protein or water to reset to zero.</p>
          <div className="daily-fuel-grid">
            <label className="field-label">Calories (kcal)<input className="input" type="number" inputMode="decimal" min={0} step={1} placeholder="Not logged" value={draft.kcal} onChange={(event) => update({ kcal: event.target.value })} /></label>
            <label className="field-label">Protein (g)<input className="input" type="number" inputMode="decimal" min={0} step="any" placeholder="Not logged" value={draft.protein} onChange={(event) => update({ protein: event.target.value })} /></label>
            <label className="field-label">Water (US fl oz)<input className="input" type="number" inputMode="decimal" min={0} step="any" placeholder="Not logged" value={draft.water} onChange={(event) => update({ water: event.target.value })} /></label>
          </div>
          {!fuelValid && <p className="daily-error" role="alert">Enter a total of zero or more, or leave the field blank.</p>}
        </details>

        <label className="field-label daily-note">Anything worth remembering? <span>Optional</span>
          <textarea className="input" rows={2} placeholder="A small win, a tough moment, or what helped…" value={draft.checkin.note ?? ""} onChange={(event) => setCheckin({ note: event.target.value })} />
        </label>
        <div className="daily-save">
          <EntrySheetFooter saveLabel="Save daily log" onSave={save} disabled={!dirty || !fuelValid} />
          <p className="field-hint">You can come back and edit any day.</p>
        </div>
      </div>
    </Sheet>
  );
}
