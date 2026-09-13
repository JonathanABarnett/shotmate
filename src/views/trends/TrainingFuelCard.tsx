import type { AppData } from "../../types";
import { activityTypeInfo } from "../../lib/activity";
import { fmtDay, toLocalDateValue } from "../../lib/dates";
import { trainingFuel } from "../../lib/insights/trainingFuel";
import ChartStats from "../../components/ChartStats";

export default function TrainingFuelCard({ data, now = Date.now() }: { data: AppData; now?: number }) {
  const week = trainingFuel(data, now);

  return (
    <section className="card">
      <div className="card-title-row">
        <div>
          <h3 className="card-title">Food &amp; training</h3>
          <div className="card-sub">{fmtDay(week.from)}–{fmtDay(week.through)} · seven completed days</div>
        </div>
      </div>
      <ChartStats stats={[
        { value: week.avgKcal == null ? "—" : week.avgKcal.toLocaleString(), label: `avg kcal · ${week.foodDays}/${week.windowDays} days logged` },
        { value: `${Math.round(week.activityMinutes)} min`, label: `${week.sessions} workout${week.sessions === 1 ? '' : 's'} logged` },
        { value: `${week.runSessions} run${week.runSessions === 1 ? '' : 's'} · ${week.walkSessions} walk${week.walkSessions === 1 ? '' : 's'}`, label: "sessions by type" },
      ]} />
      <p className="field-hint" style={{ marginTop: 12 }}>
        See what you ate alongside your workouts and how you felt. Today's totals are still in progress.
      </p>
      <details style={{ marginTop: 12 }}>
        <summary style={{ cursor: "pointer", color: "var(--brand)", fontWeight: 700, fontSize: 13 }}>See the daily food &amp; workouts</summary>
        <ol style={{ listStyle: "none", padding: 0, margin: "8px 0 0" }}>
          {week.days.map((day) => (
            <li key={day.day} style={{ display: "grid", gridTemplateColumns: "66px minmax(0, 1fr)", gap: 12, borderTop: "1px solid var(--hairline)", padding: "12px 0", fontSize: 13 }}>
              <time dateTime={toLocalDateValue(day.day)} style={{ fontWeight: 700 }}>{fmtDay(day.day)}</time>
              <div>
                <div>
                  {day.kcal == null ? "Calories not logged" : <strong>{day.kcal.toLocaleString()} kcal</strong>}
                  {day.proteinG != null && <> · {Math.round(day.proteinG)} g protein</>}
                </div>
                <div style={{ marginTop: 4, color: "var(--ink-2)" }}>
                  {day.activities.length
                    ? day.activities.map((entry) => `${activityTypeInfo(entry.type).label} ${Math.round(entry.minutes)} min`).join(" · ")
                    : "No workout logged"}
                </div>
                {(day.hunger != null || day.energy != null) && (
                  <div className="tiny muted" style={{ marginTop: 4 }}>
                    {[
                      ...(day.hunger != null ? [`Hunger ${Number(day.hunger.toFixed(1))}/5`] : []),
                      ...(day.energy != null ? [`Energy ${Number(day.energy.toFixed(1))}/5`] : []),
                    ].join(" · ")}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      </details>
      <p className="tiny muted" style={{ marginTop: 12 }}>
        Food: daily totals you enter or import from Lose It. Workouts: manual logs or MapMyRun.
        {" "}Unlogged food and activity stay unknown. Your calorie budget stays as set.
      </p>
    </section>
  );
}
