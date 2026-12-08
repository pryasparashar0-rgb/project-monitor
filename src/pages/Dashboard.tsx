import { useMemo } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, CheckCircle2, FolderKanban, IndianRupee, ListTodo, Plus } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useApp } from "../state/AppContext";
import { Empty, Progress, RiskBadge, Spinner } from "../components/ui";
import { daysBetween, fmtDate, fmtMoneyShort, fmtShort, parseDay, relDays, timeAgo, today } from "../lib/dates";
import { levelRank } from "../lib/metrics";
import { levelColor, tooltipStyle, useColors } from "../components/chartTheme";

export function Dashboard() {
  const app = useApp();
  const c = useColors();
  const { projects, tasks, updates } = app.data;
  const m = (id: string) => app.metrics.get(id)!;

  const open = projects.filter((p) => p.status !== "completed");
  const atRisk = open.filter((p) => ["high", "critical"].includes(m(p.id).level));
  const budget = projects.reduce((s, p) => s + p.budget, 0);
  const spent = projects.reduce((s, p) => s + p.actual_cost, 0);
  const now = today();
  const overdue = tasks.filter((t) => t.status !== "done" && t.due_date && parseDay(t.due_date) < now);

  const attention = [...open]
    .filter((p) => m(p.id).drivers.length)
    .sort((a, b) => levelRank(m(b.id).level) - levelRank(m(a.id).level) || m(b.id).score - m(a.id).score)
    .slice(0, 4);

  const upcoming = useMemo(
    () =>
      tasks
        .filter((t) => t.status !== "done" && t.due_date)
        .map((t) => ({ t, d: daysBetween(now, parseDay(t.due_date!)) }))
        .filter((x) => x.d >= -30 && x.d <= 10)
        .sort((a, b) => a.d - b.d)
        .slice(0, 7),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tasks],
  );
  const names = new Map(projects.map((p) => [p.id, p.name]));
  const recent = [...updates].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 6);

  const chart = open
    .filter((p) => p.status !== "planning")
    .map((p) => ({ name: p.name.length > 18 ? p.name.slice(0, 17) + "…" : p.name, done: p.progress, planned: m(p.id).plannedPct, level: m(p.id).level }));

  if (app.loading && !projects.length) return <Spinner />;

  if (!projects.length) {
    return (
      <div className="content">
        <div className="card">
          <Empty icon={<FolderKanban size={40} />} title="No projects yet">
            <p>Create your first project to see progress, forecasts and risk alerts here.</p>
            <NewProjectHint />
          </Empty>
        </div>
      </div>
    );
  }

  return (
    <div className="content">
      <div className="page-head">
        <div>
          <h1>Dashboard</h1>
          <p>{new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })} · {open.length} open project{open.length === 1 ? "" : "s"}</p>
        </div>
      </div>

      <section className="grid k4">
        <div className="card stat">
          <span className="label"><FolderKanban size={15} /> Open projects</span>
          <span className="value">{open.length}</span>
          <span className="sub">{projects.length - open.length} completed</span>
        </div>
        <div className="card stat">
          <span className="label"><AlertTriangle size={15} /> At risk</span>
          <span className="value" style={{ color: atRisk.length ? c.bad : undefined }}>{atRisk.length}</span>
          <span className="sub">{atRisk.length ? "need attention" : "all healthy"}</span>
        </div>
        <div className="card stat">
          <span className="label"><IndianRupee size={15} /> Spent of budget</span>
          <span className="value">{budget ? Math.round((spent / budget) * 100) : 0}%</span>
          <span className="sub">{fmtMoneyShort(spent)} of {fmtMoneyShort(budget)}</span>
        </div>
        <div className="card stat">
          <span className="label"><ListTodo size={15} /> Overdue tasks</span>
          <span className="value" style={{ color: overdue.length ? c.bad : undefined }}>{overdue.length}</span>
          <span className="sub">{tasks.filter((t) => t.status !== "done").length} open tasks</span>
        </div>
      </section>

      <section className="grid main-side">
        <div className="card">
          <div className="card-head">
            <h2>Needs attention</h2>
            <Link to="/app/projects?sort=risk" className="small">All projects →</Link>
          </div>
          {attention.length === 0 ? (
            <Empty icon={<CheckCircle2 size={34} />} title="Everything is on track">
              <p className="small">No project has schedule, cost or task problems right now.</p>
            </Empty>
          ) : (
            <div>
              {attention.map((p) => {
                const x = m(p.id);
                return (
                  <Link key={p.id} to={`/app/projects/${p.id}`} className="alert-row" style={{ color: "inherit", textDecoration: "none" }}>
                    <div className="grow stack" style={{ gap: 6 }}>
                      <div className="row between wrap">
                        <strong>{p.name}</strong>
                        <RiskBadge level={x.level} score={x.score} />
                      </div>
                      <span className="muted small">{x.summary}</span>
                      <Progress value={p.progress} marker={x.plannedPct} />
                      <span className="tiny faint">{p.progress}% done · {x.plannedPct}% of time used · due {fmtDate(p.deadline)}</span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-head">
            <h2>Upcoming tasks</h2>
            <Link to="/app/tasks" className="small">Board →</Link>
          </div>
          {upcoming.length === 0 ? (
            <p className="muted small">No tasks due in the next 10 days.</p>
          ) : (
            <div className="stack" style={{ gap: 2 }}>
              {upcoming.map(({ t, d }) => (
                <Link key={t.id} to={`/app/projects/${t.project_id}?tab=tasks`} className="pop-item">
                  <span className="grow">
                    <span className="ellipsis" style={{ display: "block", fontWeight: 600, fontSize: "0.9rem" }}>{t.title}</span>
                    <span className="muted tiny ellipsis" style={{ display: "block" }}>{names.get(t.project_id)}</span>
                  </span>
                  <span className="tiny" style={{ color: d < 0 ? c.bad : d <= 2 ? c.warn : c.muted, fontWeight: 600, whiteSpace: "nowrap" }}>
                    {d < 0 ? `${-d}d late` : relDays(d)}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="grid main-side">
        <div className="card">
          <div className="card-head">
            <h2>Progress vs time used</h2>
            <span className="tiny faint">bar = work done · grey = where it should be by today</span>
          </div>
          {chart.length === 0 ? (
            <p className="muted small">Active projects will appear here.</p>
          ) : (
            <div style={{ height: Math.max(220, chart.length * 46) }}>
              <ResponsiveContainer>
                <BarChart data={chart} layout="vertical" margin={{ left: 8, right: 16 }} barGap={-14}>
                  <CartesianGrid horizontal={false} stroke={c.line} />
                  <XAxis type="number" domain={[0, 100]} unit="%" tick={{ fill: c.faint, fontSize: 12 }} stroke={c.line} />
                  <YAxis type="category" dataKey="name" width={140} tick={{ fill: c.muted, fontSize: 12 }} stroke={c.line} />
                  <Tooltip {...tooltipStyle(c)} cursor={{ fill: c.line, opacity: 0.4 }} formatter={(v, n) => [`${v}%`, n === "done" ? "Done" : "Planned by today"]} />
                  <Bar dataKey="planned" fill={c.line} barSize={14} radius={4} />
                  <Bar dataKey="done" barSize={14} radius={4}>
                    {chart.map((d) => <Cell key={d.name} fill={levelColor(c, d.level)} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-head"><h2>Recent check-ins</h2></div>
          {recent.length === 0 ? (
            <p className="muted small">Log progress on a project to see activity here.</p>
          ) : (
            <div className="feed">
              {recent.map((u) => (
                <div key={u.id} className="feed-item">
                  <span className="feed-dot" />
                  <div className="small">
                    <Link to={`/app/projects/${u.project_id}`} style={{ fontWeight: 600 }}>{names.get(u.project_id)}</Link>
                    <div className="muted">Progress {u.progress}%{u.note ? ` · ${u.note}` : ""}</div>
                  </div>
                  <span className="tiny faint" title={fmtShort(u.created_at)}>{timeAgo(u.created_at)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function NewProjectHint() {
  return (
    <p className="small faint" style={{ display: "flex", alignItems: "center", gap: 6 }}>
      Use the <Plus size={14} /> New project button at the top.
    </p>
  );
}
