import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarRange } from "lucide-react";
import { useApp } from "../state/AppContext";
import { Empty, RiskBadge, Spinner } from "../components/ui";
import { addDays, fmtDate, parseDay, today } from "../lib/dates";
import { levelColor, useColors } from "../components/chartTheme";

/** Gantt-style view: planned span, work done, and the forecast overrun past each deadline. */
export function Timeline() {
  const app = useApp();
  const c = useColors();
  const nav = useNavigate();
  const [showDone, setShowDone] = useState(false);
  const projects = app.data.projects
    .filter((p) => showDone || p.status !== "completed")
    .sort((a, b) => a.start_date.localeCompare(b.start_date));

  const range = useMemo(() => {
    if (!projects.length) return null;
    const now = today();
    let min = now.getTime();
    let max = now.getTime();
    for (const p of projects) {
      min = Math.min(min, parseDay(p.start_date).getTime());
      const fc = app.metrics.get(p.id)?.forecastFinish;
      max = Math.max(max, parseDay(p.deadline).getTime(), fc ? parseDay(fc).getTime() : 0);
    }
    const start = new Date(min);
    start.setDate(1);
    const end = addDays(new Date(max), 10);
    return { start: start.getTime(), end: end.getTime() };
  }, [projects, app.metrics]);

  if (app.loading && !projects.length) return <Spinner />;

  const pct = (t: number) => (range ? ((t - range.start) / (range.end - range.start)) * 100 : 0);
  const months: { label: string; left: number }[] = [];
  if (range) {
    const d = new Date(range.start);
    while (d.getTime() < range.end) {
      months.push({ label: `${d.toLocaleDateString("en-IN", { month: "short" })} ’${String(d.getFullYear()).slice(2)}`, left: pct(d.getTime()) });
      d.setMonth(d.getMonth() + 1);
    }
  }

  return (
    <div className="content">
      <div className="page-head">
        <div>
          <h1>Timeline</h1>
          <p>Every project on one calendar, with forecast delays.</p>
        </div>
        <button className={`chip ${showDone ? "on" : ""}`} onClick={() => setShowDone((v) => !v)}>Show completed</button>
      </div>

      <div className="legend">
        <span><i style={{ background: c.accent, opacity: 0.6 }} /> Work done</span>
        <span><i style={{ background: c.accent, opacity: 0.2 }} /> Planned span</span>
        <span><i style={{ borderTop: `2px dashed ${c.bad}`, height: 0, width: 16 }} /> Forecast delay</span>
        <span><i style={{ background: c.violet, width: 3 }} /> Today</span>
      </div>

      <div className="card">
        {!range ? (
          <Empty icon={<CalendarRange size={36} />} title="Nothing to show yet"><p className="small">Projects appear here once you create them.</p></Empty>
        ) : (
          <div className="gantt">
            <div className="gantt-inner">
              <div className="gantt-axis">
                {months.map((mo) => <span key={mo.label + mo.left} className="gantt-month" style={{ left: `${mo.left}%` }}>{mo.label}</span>)}
              </div>
              <div style={{ position: "relative" }}>
                <div style={{ position: "absolute", inset: "0 0 0 var(--lbl, 230px)", pointerEvents: "none" }} className="gantt-overlay">
                  <div className="gantt-today" style={{ left: `${pct(today().getTime())}%`, top: 0 }} />
                </div>
                {projects.map((p) => {
                  const m = app.metrics.get(p.id)!;
                  const s = pct(parseDay(p.start_date).getTime());
                  const e = pct(parseDay(p.deadline).getTime());
                  const fc = m.forecastFinish && (m.slipDays ?? 0) > 0 && p.progress < 100 ? pct(parseDay(m.forecastFinish).getTime()) : null;
                  const color = levelColor(c, m.level);
                  return (
                    <div key={p.id} className="gantt-row">
                      <div className="gantt-label">
                        <div className="ellipsis small" style={{ fontWeight: 600 }}>{p.name}</div>
                        <RiskBadge level={m.level} />
                      </div>
                      <div className="gantt-track">
                        <div
                          className="gantt-bar"
                          style={{ left: `${s}%`, width: `${Math.max(0.8, e - s)}%`, ["--c" as string]: color }}
                          onClick={() => nav(`/app/projects/${p.id}`)}
                          title={`${p.name}\n${fmtDate(p.start_date)} → ${fmtDate(p.deadline)}\n${p.progress}% done`}
                          role="link"
                        >
                          <i style={{ width: `${p.progress}%` }} />
                          <span>{p.progress}%</span>
                        </div>
                        {fc !== null && <div className="gantt-forecast" style={{ left: `${e}%`, width: `${Math.max(0, fc - e)}%` }} title={`Forecast finish ${fmtDate(m.forecastFinish)}`} />}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
