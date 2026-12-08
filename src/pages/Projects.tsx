import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowDownUp, FolderKanban, Search } from "lucide-react";
import { useApp } from "../state/AppContext";
import { Empty, Progress, RiskBadge, Spinner } from "../components/ui";
import { fmtDate, fmtMoneyShort } from "../lib/dates";
import { levelRank } from "../lib/metrics";
import { STATUS_LABEL, type Project } from "../lib/types";

type Filter = "all" | "risk" | Project["status"];
type Sort = "risk" | "deadline" | "progress" | "name" | "budget";

const FILTERS: [Filter, string][] = [
  ["all", "All"], ["active", "Active"], ["risk", "At risk"], ["planning", "Planning"], ["on_hold", "On hold"], ["completed", "Completed"],
];

export function Projects() {
  const app = useApp();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState("");
  const filter = (params.get("filter") as Filter) || "all";
  const sort = (params.get("sort") as Sort) || "risk";
  const m = (id: string) => app.metrics.get(id)!;

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    const out = app.data.projects.filter((p) => {
      if (s && !`${p.name} ${p.manager}`.toLowerCase().includes(s)) return false;
      if (filter === "all") return true;
      if (filter === "risk") return ["high", "critical"].includes(app.metrics.get(p.id)!.level);
      return p.status === filter;
    });
    const by: Record<Sort, (a: Project, b: Project) => number> = {
      risk: (a, b) => levelRank(m(b.id).level) - levelRank(m(a.id).level) || m(b.id).score - m(a.id).score,
      deadline: (a, b) => a.deadline.localeCompare(b.deadline),
      progress: (a, b) => b.progress - a.progress,
      name: (a, b) => a.name.localeCompare(b.name),
      budget: (a, b) => b.budget - a.budget,
    };
    return out.sort(by[sort]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app.data.projects, app.metrics, q, filter, sort]);

  const setParam = (k: string, v: string) => {
    const n = new URLSearchParams(params);
    n.set(k, v);
    setParams(n, { replace: true });
  };

  if (app.loading && !app.data.projects.length) return <Spinner />;

  const sortBtn = (k: Sort, children: string) => (
    <button onClick={() => setParam("sort", k)} style={{ color: sort === k ? "var(--text)" : undefined }}>
      {children} {sort === k && <ArrowDownUp size={12} />}
    </button>
  );

  return (
    <div className="content">
      <div className="page-head">
        <div>
          <h1>Projects</h1>
          <p>{app.data.projects.length} total · sorted by {sort}</p>
        </div>
      </div>

      <div className="row wrap between">
        <div className="chips">
          {FILTERS.map(([k, label]) => (
            <button key={k} className={`chip ${filter === k ? "on" : ""}`} onClick={() => setParam("filter", k)}>{label}</button>
          ))}
        </div>
        <div className="search" style={{ maxWidth: 280 }}>
          <Search size={16} />
          <input className="input" placeholder="Filter by name or manager" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>

      <div className="card" style={{ padding: 6 }}>
        {list.length === 0 ? (
          <Empty icon={<FolderKanban size={36} />} title={app.data.projects.length ? "No projects match" : "No projects yet"}>
            <p className="small">{app.data.projects.length ? "Try a different filter or search." : "Use “New project” at the top to add one."}</p>
          </Empty>
        ) : (
          <>
          <div className="project-cards">
            {list.map((p) => {
              const x = m(p.id);
              return (
                <button key={p.id} className="pop-item" style={{ flexDirection: "column", gap: 8, borderBottom: "1px solid var(--line)", borderRadius: 0 }} onClick={() => nav(`/app/projects/${p.id}`)}>
                  <span className="row between" style={{ width: "100%" }}>
                    <strong>{p.name}</strong>
                    <RiskBadge level={x.level} score={x.score} />
                  </span>
                  <span style={{ width: "100%" }}><Progress value={p.progress} marker={p.status === "completed" ? undefined : x.plannedPct} /></span>
                  <span className="tiny faint">{p.progress}% · due {fmtDate(p.deadline)}{x.overdueTasks ? ` · ${x.overdueTasks} late tasks` : ""}</span>
                </button>
              );
            })}
          </div>
          <div className="table-wrap project-table">
            <table className="table">
              <thead>
                <tr>
                  <th>{sortBtn("name", "Project")}</th>
                  <th>{sortBtn("risk", "Health")}</th>
                  <th style={{ minWidth: 170 }}>{sortBtn("progress", "Progress")}</th>
                  <th>{sortBtn("deadline", "Deadline")}</th>
                  <th className="hide-sm">{sortBtn("budget", "Budget")}</th>
                  <th className="hide-sm">Tasks</th>
                </tr>
              </thead>
              <tbody>
                {list.map((p) => {
                  const x = m(p.id);
                  const late = x.slipDays !== null && x.slipDays > 0 && p.progress < 100;
                  return (
                    <tr key={p.id} className="click" onClick={() => nav(`/app/projects/${p.id}`)}>
                      <td>
                        <a href={`/app/projects/${p.id}`} onClick={(e) => e.preventDefault()} style={{ color: "var(--text)", fontWeight: 600 }}>{p.name}</a>
                        <div className="tiny faint">{p.manager || "No manager"} · {STATUS_LABEL[p.status]}</div>
                      </td>
                      <td><RiskBadge level={x.level} score={x.score} /></td>
                      <td>
                        <Progress value={p.progress} marker={p.status === "completed" ? undefined : x.plannedPct} />
                        <div className="tiny faint" style={{ marginTop: 4 }}>{p.progress}% · {x.plannedPct}% time used</div>
                      </td>
                      <td>
                        <div className="small">{fmtDate(p.deadline)}</div>
                        {late && x.forecastFinish && <div className="tiny" style={{ color: "var(--bad)" }}>forecast {fmtDate(x.forecastFinish)}</div>}
                      </td>
                      <td className="hide-sm">
                        <div className="small">{p.budget ? fmtMoneyShort(p.budget) : "—"}</div>
                        {x.costOverrunPct !== null && x.costOverrunPct > 0 && p.status !== "completed" && (
                          <div className="tiny" style={{ color: "var(--high)" }}>+{x.costOverrunPct}% forecast</div>
                        )}
                      </td>
                      <td className="hide-sm small">
                        {x.totalTasks ? `${x.doneTasks}/${x.totalTasks}` : "—"}
                        {x.overdueTasks > 0 && <span style={{ color: "var(--bad)" }}> · {x.overdueTasks} late</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>
    </div>
  );
}
