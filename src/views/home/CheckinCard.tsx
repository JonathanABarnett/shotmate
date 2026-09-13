import { ArrowRight, CalendarDays, HeartPulse } from "lucide-react";
import type { AppData } from "../../types";
import { dayEnergy, dayFoodNoise, dayHunger, SLOTS, todayCheckin } from "../../lib/checkin";
import { startOfDay } from "../../lib/dates";
import { returnToCheckinMessage } from "../../lib/dailyEncouragement";
import { cycleOffsetDays } from "../../lib/insights/shared";

/** A small invitation into the complete, editable daily log. */
export default function CheckinCard({ data, onOpen }: { data: AppData; onOpen: (day?: number) => void }) {
  const now = Date.now();
  const day = startOfDay(now);
  const today = todayCheckin(data, now);
  const yesterday = new Date(day);
  yesterday.setDate(yesterday.getDate() - 1);
  const offset = cycleOffsetDays(now, data.shots);
  const filledSlots = SLOTS.filter(({ key }) => {
    const moment = today?.slots?.[key];
    return moment?.hunger != null || moment?.energy != null || moment?.foodNoise != null;
  });
  const hasSymptoms = data.effects.some((effect) => effect.checkinDay === day);
  const hasFuel = data.intake.some((entry) => entry.day === day);
  const hasLog = Boolean(today || hasSymptoms || hasFuel);
  const returnMessage = !hasLog ? returnToCheckinMessage(data.checkins, now) : undefined;
  const metrics = [
    { label: "Hunger", value: today && dayHunger(today), emoji: "🍽️" },
    { label: "Energy", value: today && dayEnergy(today), emoji: "⚡" },
    { label: "Sleep", value: today?.sleep, emoji: "😴" },
    ...(today && dayFoodNoise(today) != null ? [{ label: "Food noise", value: dayFoodNoise(today), emoji: "💭" }] : []),
  ];
  const recorded = [
    filledSlots.length > 0 ? `${filledSlots.length} ${filledSlots.length === 1 ? "moment" : "moments"} recorded` : undefined,
    today?.sleep != null ? "sleep noted" : undefined,
    hasSymptoms ? "symptoms noted" : undefined,
    hasFuel ? "fuel logged" : undefined,
    today?.note ? "note saved" : undefined,
  ].filter(Boolean);

  return (
    <section className="card checkin-card daily-card">
      <div className="card-title-row">
        <div>
          <h3 className="card-title">How’s today?</h3>
          <div className="card-sub">A little context for how this dose feels</div>
        </div>
        {offset != null && <span className="pill-note violet">cycle day {offset + 1}</span>}
      </div>
      <div className="daily-card-metrics">
        {metrics.map(({ label, value, emoji }) => (
          <div className="daily-card-metric" key={label}>
            <span>{emoji} {label}</span>
            <strong>{value != null ? <>{Number.isInteger(value) ? value : value.toFixed(1)}<small> / 5</small></> : <small>Not logged</small>}</strong>
          </div>
        ))}
      </div>
      <p className="daily-card-context">
        {recorded.length > 0 ? recorded.join(" · ") : hasLog ? "Your daily ratings are saved." : returnMessage ?? "Good days, hard days, ordinary days — they all count."}
      </p>
      <button className="btn btn-subtle btn-block" onClick={() => onOpen(day)}>
        <HeartPulse size={17} /> {hasLog ? "Update today’s log" : "Log how I feel"} <ArrowRight size={16} />
      </button>
      <div className="daily-card-footer">
        <span>Log what you remember. Skip the rest.</span>
        <button className="link-btn" onClick={() => onOpen(yesterday.getTime())}>
          <CalendarDays size={14} /> Yesterday
        </button>
      </div>
    </section>
  );
}
