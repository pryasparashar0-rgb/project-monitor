import { BarChart3, Download, Printer } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useApp } from "../state/AppContext";
import { Empty, Spinner } from "../components/ui";
import { fmtDate, fmtMoney, fmtMoneyShort, toDayString, today } from "../lib/dates";
import { LEVEL_LABEL, type RiskLevel } from "../lib/metrics";
import { STATUS_LABEL } from "../lib/types";
import { levelColor, tooltipStyle, useColors } from "../components/chartTheme";

const short = (s: string) => (s.length > 16 ? s.slice(0, 15) + "…" : s);

export function Reports() {
  const app = useApp();
  const c = useColors();
  const { projects, tasks } = app.data;
  const m = (id: string) => app.metrics.get(id)!;

  if (app.loading && !projects.length) return <Spinner />;
  if (!projects.length) {
    return (
      <div className="content">
        <h1>Reports</h1>
        <div className="card"><Empty icon={<BarChart3 size={36} />} title="No data yet"><p className="small">Reports fill in as you add projects.</p></Empty></div>
      </div>
    );
  }

  const levels: RiskLevel[] = ["low", "medium", "high", "critical", "not_started", "done"];
  const health = levels
    .map((l) => ({ name: LEVEL_LABEL[l], level: l, value: projects.filter((p) => m(p.id).level === l).length }))
    .filter((x) => x.value > 0);

  const money = projects
    .filter((p) => p.budget > 0)
    .map((p) => ({ name: short(p.name), Budget: p.budget, Spent: p.actual_cost, Forecast: p.status === "completed" ? p.actual_cost : Math.round(m(p.id).eac ?? p.actual_cost) }));

  const taskData = projects
    .filter((p) => tasks.some((t) => t.project_id === p.id))
    .map((p) => {
      const ts = tasks.filter((t) => t.project_id === p.id);
      return { name: short(p.name), "To do": ts.filter((t) => t.status === "todo").length, "In progress": ts.filter((t) => t.status === "doing").length, Done: ts.filter((t) => t.status === "done").length };
    });

  const totalBudget = projects.reduce((s, p) => s + p.budget, 0);
  const totalSpent = projects.reduce((s, p) => s + p.actual_cost, 0);
  const totalForecast = projects.reduce((s, p) => s + (p.status === "completed" ? p.actual_cost : m(p.id).eac ?? p.actual_cost), 0);
  const open = projects.filter((p) => p.status !== "completed");
  const onTime = open.filter((p) => (m(p.id).slipDays ?? 0) <= 0 && m(p.id).daysLeft >= 0).length;

  function exportCsv() {
    const head = ["Project", "Manager", "Status", "Health", "Risk score", "Progress %", "Planned %", "Start", "Deadline", "Forecast finish", "Budget", "Spent", "Forecast cost", "SPI", "CPI", "Open tasks", "Overdue tasks"];
    const rows = projects.map((p) => {
      const x = m(p.id);
      return [p.name, p.manager, STATUS_LABEL[p.status], x.label, x.score, p.progress, x.plannedPct, p.start_date, p.deadline, x.forecastFinish ?? "", p.budget, p.actual_cost, x.eac ? Math.round(x.eac) : "", x.spi ?? "", x.cpi ?? "", x.openTasks, x.overdueTasks];
    });
    const csv = [head, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    a.download = `project-report-${toDayString(today())}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
    app.toast("Report downloaded");
  }

  const axis = { tick: { fill: c.faint, fontSize: 12 }, stroke: c.line };

  return (
    <div className="content">
      <div className="page-head">
        <div>
          <h1>Reports</h1>
          <p>Portfolio summary as of {fmtDate(today())}</p>
        </div>
        <div className="row no-print">
          <button className="btn" onClick={exportCsv}><Download size={16} /> Export CSV</button>
          <button className="btn" onClick={() => window.print()}><Printer size={16} /> Print / PDF</button>
        </div>
      </div>

      <section className="grid k4">
        <div className="card stat"><span className="label">Total budget</span><span className="value">{fmtMoneyShort(totalBudget)}</span><span className="sub">{fmtMoney(totalBudget)}</span></div>
        <div className="card stat"><span className="label">Spent</span><span className="value">{fmtMoneyShort(totalSpent)}</span><span className="sub">{totalBudget ? Math.round((totalSpent / totalBudget) * 100) : 0}% of budget</span></div>
        <div className="card stat">
          <span className="label">Forecast at finish</span>
          <span className="value" style={{ color: totalForecast > totalBudget ? c.bad : c.ok }}>{fmtMoneyShort(totalForecast)}</span>
          <span className="sub">{totalForecast > totalBudget ? `${fmtMoneyShort(totalForecast - totalBudget)} over` : `${fmtMoneyShort(totalBudget - totalForecast)} under`} budget</span>
        </div>
        <div className="card stat"><span className="label">On schedule</span><span className="value">{onTime}/{open.length}</span><span className="sub">open projects forecast on time</span></div>
      </section>

      <section className="grid k2">
        <div className="card">
          <div className="card-head"><h2>Project health</h2></div>
          <div style={{ height: 260 }}>
            <ResponsiveContainer>
              <PieChart>
                <Pie data={health} dataKey="value" nameKey="name" innerRadius={62} outerRadius={96} paddingAngle={2} stroke="none" isAnimationActive={false}>
                  {health.map((h) => <Cell key={h.level} fill={levelColor(c, h.level)} />)}
                </Pie>
                <Tooltip {...tooltipStyle(c)} />
                <Legend wrapperStyle={{ fontSize: 12, color: c.muted }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="card">
          <div className="card-head"><h2>Tasks by project</h2></div>
          {taskData.length === 0 ? <p className="muted small">No tasks yet.</p> : (
            <div style={{ height: 260 }}>
              <ResponsiveContainer>
                <BarChart data={taskData} layout="vertical" margin={{ left: 8, right: 8 }}>
                  <CartesianGrid horizontal={false} stroke={c.line} />
                  <XAxis type="number" allowDecimals={false} {...axis} />
                  <YAxis type="category" dataKey="name" width={130} {...axis} tick={{ fill: c.muted, fontSize: 12 }} />
                  <Tooltip {...tooltipStyle(c)} cursor={{ fill: c.line, opacity: 0.4 }} />
                  <Legend wrapperStyle={{ fontSize: 12, color: c.muted }} />
                  <Bar dataKey="Done" stackId="a" fill={c.ok} barSize={16} isAnimationActive={false} />
                  <Bar dataKey="In progress" stackId="a" fill={c.accent} barSize={16} isAnimationActive={false} />
                  <Bar dataKey="To do" stackId="a" fill={c.faint} barSize={16} radius={[0, 4, 4, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>

      <div className="card">
        <div className="card-head">
          <h2>Budget, spend and forecast</h2>
          <span className="tiny faint">forecast = budget ÷ CPI</span>
        </div>
        {money.length === 0 ? <p className="muted small">Add budgets to your projects to see this chart.</p> : (
          <div style={{ height: 330 }}>
            <ResponsiveContainer>
              <BarChart data={money} margin={{ left: 0, right: 8 }}>
                <CartesianGrid vertical={false} stroke={c.line} />
                <XAxis dataKey="name" {...axis} interval={0} angle={-20} textAnchor="end" height={70} tick={{ fill: c.faint, fontSize: 11 }} />
                <YAxis tickFormatter={fmtMoneyShort} {...axis} width={70} />
                <Tooltip {...tooltipStyle(c)} formatter={(v) => fmtMoney(Number(v))} cursor={{ fill: c.line, opacity: 0.4 }} />
                <Legend wrapperStyle={{ fontSize: 12, color: c.muted }} />
                <Bar dataKey="Budget" fill={c.faint} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="Spent" fill={c.accent} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="Forecast" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                  {money.map((d) => <Cell key={d.name} fill={d.Forecast > d.Budget ? c.bad : c.ok} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="card" style={{ padding: 6 }}>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th>Project</th><th>Health</th><th>Progress</th><th>SPI</th><th>CPI</th><th>Deadline</th><th>Forecast</th></tr>
            </thead>
            <tbody>
              {projects.map((p) => {
                const x = m(p.id);
                return (
                  <tr key={p.id}>
                    <td style={{ fontWeight: 600 }}>{p.name}</td>
                    <td style={{ color: levelColor(c, x.level) }}>{x.label}</td>
                    <td>{p.progress}%</td>
                    <td className="mono">{x.spi ?? "—"}</td>
                    <td className="mono">{x.cpi ?? "—"}</td>
                    <td>{fmtDate(p.deadline)}</td>
                    <td style={{ color: (x.slipDays ?? 0) > 0 && p.progress < 100 ? c.bad : undefined }}>{p.progress >= 100 ? "Done" : fmtDate(x.forecastFinish)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
