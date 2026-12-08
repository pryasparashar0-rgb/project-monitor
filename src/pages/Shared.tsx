import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CheckCircle2, Circle, CircleDot, Link2Off } from "lucide-react";
import { fetchShared } from "../lib/store";
import { computeMetrics } from "../lib/metrics";
import { fmtDate, fmtMoney, timeAgo } from "../lib/dates";
import { STATUS_LABEL, type Project, type SharedProject, type Task, type Update } from "../lib/types";
import { Empty, Progress, RiskBadge, Spinner, useTheme } from "../components/ui";
import { BrandMark } from "../components/Layout";

/** Public, read-only status page reached by link or QR code. */
export function Shared() {
  const { token } = useParams();
  useTheme();
  const [data, setData] = useState<SharedProject | null | undefined>(undefined);

  useEffect(() => {
    if (!token || !/^[0-9a-f-]{36}$/i.test(token)) return setData(null);
    fetchShared(token).then(setData).catch(() => setData(null));
  }, [token]);

  if (data === undefined) return <Spinner />;

  if (data === null) {
    return (
      <div className="landing auth-wrap">
        <div className="card" style={{ maxWidth: 460 }}>
          <Empty icon={<Link2Off size={36} />} title="This link isn't active">
            <p className="small">The owner may have turned sharing off, or the link is incomplete.</p>
            <Link className="btn" to="/">Go to Project Monitor</Link>
          </Empty>
        </div>
      </div>
    );
  }

  // Rebuild minimal records so the same risk engine runs on the public page.
  const project: Project = { ...data, id: "shared", notes: "", share_token: null, created_at: data.updated_at, budget: Number(data.budget), actual_cost: Number(data.actual_cost) };
  const tasks: Task[] = data.tasks.map((t, i) => ({ ...t, id: String(i), project_id: "shared", position: i, created_at: "", completed_at: null }));
  const updates: Update[] = data.updates.map((u, i) => ({ ...u, id: String(i), project_id: "shared", note: "", actual_cost: Number(u.actual_cost) }));
  const m = computeMetrics(project, tasks, updates);
  const Icon = { todo: Circle, doing: CircleDot, done: CheckCircle2 };

  return (
    <div className="landing" style={{ paddingBottom: 40 }}>
      <nav className="landing-nav">
        <Link to="/" className="brand" style={{ padding: 0 }}><BrandMark /> Project Monitor</Link>
        <span className="badge lv-neutral">Read-only status page</span>
      </nav>
      <main className="content" style={{ maxWidth: 860 }}>
        <div>
          <div className="row wrap" style={{ gap: 12 }}>
            <h1 style={{ overflowWrap: "anywhere" }}>{data.name}</h1>
            <RiskBadge level={m.level} />
          </div>
          <p className="muted" style={{ marginTop: 6 }}>{data.manager ? `Managed by ${data.manager} · ` : ""}{STATUS_LABEL[data.status]} · updated {timeAgo(data.updated_at)}</p>
        </div>

        <div className="card stack">
          <div className="row between"><strong>{data.progress}% complete</strong><span className="small muted">{m.plannedPct}% of time used</span></div>
          <Progress value={data.progress} marker={m.level === "done" ? undefined : m.plannedPct} />
          <dl className="kv" style={{ marginTop: 6 }}>
            <dt>Start</dt><dd>{fmtDate(data.start_date)}</dd>
            <dt>Deadline</dt><dd>{fmtDate(data.deadline)}</dd>
            {data.progress < 100 && m.forecastFinish && <><dt>Forecast finish</dt><dd style={{ color: (m.slipDays ?? 0) > 0 ? "var(--bad)" : undefined }}>{fmtDate(m.forecastFinish)}</dd></>}
            {project.budget > 0 && <><dt>Budget</dt><dd>{fmtMoney(project.budget)}</dd></>}
          </dl>
          {data.description && <p className="small muted" style={{ whiteSpace: "pre-wrap" }}>{data.description}</p>}
        </div>

        {data.tasks.length > 0 && (
          <div className="card">
            <div className="card-head"><h2>Tasks</h2><span className="small muted">{m.doneTasks}/{m.totalTasks} done</span></div>
            <div className="stack" style={{ gap: 8 }}>
              {data.tasks.map((t, i) => {
                const I = Icon[t.status];
                return (
                  <div key={i} className="row small">
                    <I size={16} style={{ color: t.status === "done" ? "var(--ok)" : t.status === "doing" ? "var(--accent)" : "var(--faint)", flex: "none" }} />
                    <span className="grow" style={{ textDecoration: t.status === "done" ? "line-through" : undefined, color: t.status === "done" ? "var(--muted)" : undefined }}>{t.title}</span>
                    {t.due_date && <span className="tiny faint">{fmtDate(t.due_date)}</span>}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
