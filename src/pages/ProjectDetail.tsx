import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ChevronLeft, Copy, Info, Pencil, QrCode, Share2, Trash2, TrendingUp } from "lucide-react";
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { QRCodeCanvas } from "qrcode.react";
import { useApp } from "../state/AppContext";
import { CheckInForm, ProjectForm } from "../components/forms";
import { TaskBoard } from "../components/TaskBoard";
import { Photos } from "../components/Photos";
import { Confirm, Empty, Modal, Progress, RiskBadge, Spinner } from "../components/ui";
import { fmtDate, fmtMoney, fmtShort, parseDay, timeAgo, today } from "../lib/dates";
import { STATUS_LABEL, type Project } from "../lib/types";
import type { Metrics } from "../lib/metrics";
import { tooltipStyle, useColors } from "../components/chartTheme";

type Tab = "overview" | "tasks" | "photos" | "activity" | "notes";
const TABS: [Tab, string][] = [["overview", "Overview"], ["tasks", "Tasks"], ["photos", "Photos"], ["activity", "Check-ins"], ["notes", "Notes"]];

export function ProjectDetail() {
  const { id } = useParams();
  const app = useApp();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = (params.get("tab") as Tab) || "overview";
  const [modal, setModal] = useState<"edit" | "checkin" | "share" | "delete" | null>(null);

  const project = app.data.projects.find((p) => p.id === id);
  const metrics = project ? app.metrics.get(project.id) : undefined;
  useEffect(() => {
    if (project) document.title = `${project.name} · Project Monitor`;
    return () => void (document.title = "Project Monitor");
  }, [project]);

  if (app.loading && !project) return <Spinner />;
  if (!project || !metrics) {
    return (
      <div className="content">
        <div className="card">
          <Empty icon={<Info size={36} />} title="Project not found">
            <p className="small">It may have been deleted, or it belongs to another account.</p>
            <Link className="btn" to="/app/projects">Back to projects</Link>
          </Empty>
        </div>
      </div>
    );
  }

  const tasks = app.data.tasks.filter((t) => t.project_id === project.id);
  const setTab = (t: Tab) => setParams(t === "overview" ? {} : { tab: t }, { replace: true });

  return (
    <div className="content">
      <div>
        <Link to="/app/projects" className="crumb"><ChevronLeft size={16} /> Projects</Link>
        <div className="page-head">
          <div className="grow">
            <div className="row wrap" style={{ gap: 12 }}>
              <h1 style={{ overflowWrap: "anywhere" }}>{project.name}</h1>
              <RiskBadge level={metrics.level} score={metrics.score} />
            </div>
            <p>{project.manager || "No manager set"} · {STATUS_LABEL[project.status]} · updated {timeAgo(project.updated_at)}</p>
          </div>
          <div className="row wrap">
            {project.status !== "completed" && (
              <button className="btn primary" onClick={() => setModal("checkin")}><TrendingUp size={16} /> Log progress</button>
            )}
            <button className="btn" onClick={() => setModal("share")}><QrCode size={16} /> Share</button>
            <button className="icon-btn" onClick={() => setModal("edit")} aria-label="Edit project" title="Edit"><Pencil size={17} /></button>
            <button className="icon-btn" onClick={() => setModal("delete")} aria-label="Delete project" title="Delete"><Trash2 size={17} /></button>
          </div>
        </div>
      </div>

      <div className="tabs" role="tablist">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={`tab ${tab === k ? "on" : ""}`} onClick={() => setTab(k)}>
            {label}
            {k === "tasks" && tasks.length > 0 && <span className="faint"> {tasks.length}</span>}
          </button>
        ))}
      </div>

      {tab === "overview" && <Overview project={project} m={metrics} onCheckIn={() => setModal("checkin")} />}
      {tab === "tasks" && <TaskBoard tasks={tasks} projectId={project.id} />}
      {tab === "photos" && <div className="card"><Photos projectId={project.id} /></div>}
      {tab === "activity" && <Activity project={project} />}
      {tab === "notes" && <Notes project={project} />}

      {modal === "edit" && <ProjectForm project={project} onClose={() => setModal(null)} />}
      {modal === "checkin" && <CheckInForm project={project} onClose={() => setModal(null)} />}
      {modal === "share" && <ShareModal project={project} onClose={() => setModal(null)} />}
      {modal === "delete" && (
        <Confirm
          title="Delete project?"
          body={`“${project.name}” and all its tasks, check-ins and photos will be deleted. This can't be undone.`}
          confirmText="Delete project"
          onClose={() => setModal(null)}
          onConfirm={async () => {
            if (await app.deleteProject(project.id)) nav("/app/projects");
          }}
        />
      )}
    </div>
  );
}

function Overview({ project, m, onCheckIn }: { project: Project; m: Metrics; onCheckIn(): void }) {
  const app = useApp();
  const c = useColors();
  const [explain, setExplain] = useState(false);
  const updates = app.data.updates.filter((u) => u.project_id === project.id).sort((a, b) => a.created_at.localeCompare(b.created_at));

  const chart = useMemo(() => {
    const start = parseDay(project.start_date).getTime();
    const end = parseDay(project.deadline).getTime();
    type Pt = { t: number; actual: number | null; plan: number | null; forecast: number | null };
    const pts: Pt[] = updates.map((u) => ({ t: new Date(u.created_at).getTime(), actual: u.progress, plan: null, forecast: null }));
    const out: Pt[] = [{ t: start, plan: 0, actual: null, forecast: null }, { t: end, plan: 100, actual: null, forecast: null }, ...pts];
    // Forecast: from the latest check-in to 100% on the forecast finish date.
    const last = pts[pts.length - 1];
    if (last && m.forecastFinish && project.progress < 100) {
      last.forecast = last.actual;
      out.push({ t: parseDay(m.forecastFinish).getTime(), actual: null, plan: null, forecast: 100 });
    }
    return out.sort((a, b) => a.t - b.t);
  }, [updates, project.start_date, project.deadline, project.progress, m.forecastFinish]);

  const active = m.level !== "done" && m.level !== "not_started";
  const scoreColor = { critical: c.bad, high: c.high, medium: c.warn, low: c.ok, done: c.accent, not_started: c.faint }[m.level];

  return (
    <div className="stack" style={{ gap: 16 }}>
      <section className="grid k4">
        <div className="card stat">
          <span className="label">Progress</span>
          <span className="value">{project.progress}%</span>
          <Progress value={project.progress} marker={active ? m.plannedPct : undefined} />
          <span className="sub">{active ? `should be ${m.plannedPct}% by today` : STATUS_LABEL[project.status]}</span>
        </div>
        <div className="card stat">
          <span className="label">Deadline</span>
          <span className="value" style={{ fontSize: "1.35rem" }}>{fmtDate(project.deadline)}</span>
          <span className="sub" style={{ color: m.daysLeft < 0 && project.status !== "completed" ? c.bad : undefined }}>
            {project.status === "completed" ? "Completed" : m.daysLeft < 0 ? `${-m.daysLeft} days overdue` : `${m.daysLeft} days left`}
          </span>
        </div>
        <div className="card stat">
          <span className="label">Forecast finish</span>
          <span className="value" style={{ fontSize: "1.35rem", color: (m.slipDays ?? 0) > 0 && active ? c.bad : undefined }}>
            {m.forecastFinish && project.progress < 100 ? fmtDate(m.forecastFinish) : project.progress >= 100 ? "Done" : "—"}
          </span>
          <span className="sub">
            {project.progress >= 100 ? "" : m.slipDays === null ? "log progress to forecast" : m.slipDays > 0 ? `${m.slipDays} days late` : m.slipDays < 0 ? `${-m.slipDays} days early` : "right on time"}
          </span>
        </div>
        <div className="card stat">
          <span className="label">Budget</span>
          <span className="value" style={{ fontSize: "1.35rem" }}>{project.budget ? fmtMoney(project.budget) : "—"}</span>
          <span className="sub" style={{ color: (m.costOverrunPct ?? 0) > 0 && active ? c.high : undefined }}>
            {fmtMoney(project.actual_cost)} spent{m.eac && active ? ` · forecast ${fmtMoney(m.eac)}` : ""}
          </span>
        </div>
      </section>

      <section className="grid main-side">
        <div className="card">
          <div className="card-head">
            <h2>Progress over time</h2>
            {project.status !== "completed" && <button className="btn sm" onClick={onCheckIn}>Log progress</button>}
          </div>
          {updates.length < 2 ? (
            <p className="muted small" style={{ padding: "30px 0", textAlign: "center" }}>
              Log progress a few times and this chart will compare your real pace with the plan.
            </p>
          ) : (
            <div style={{ height: 280 }}>
              <ResponsiveContainer>
                <LineChart data={chart} margin={{ top: 24, right: 16, left: -10 }}>
                  <CartesianGrid stroke={c.line} strokeDasharray="3 3" />
                  <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={(t) => fmtShort(new Date(t))} tick={{ fill: c.faint, fontSize: 12 }} stroke={c.line} />
                  <YAxis domain={[0, 100]} unit="%" tick={{ fill: c.faint, fontSize: 12 }} stroke={c.line} />
                  <Tooltip {...tooltipStyle(c)} labelFormatter={(t) => fmtDate(new Date(Number(t)))} formatter={(v, n) => [`${v}%`, n]} />
                  <Legend wrapperStyle={{ fontSize: 12, color: c.muted }} />
                  <ReferenceLine x={today().getTime()} stroke={c.violet} strokeDasharray="4 4" label={{ value: "Today", fill: c.violet, fontSize: 11, position: "top" }} />
                  <Line name="Plan" dataKey="plan" stroke={c.faint} strokeDasharray="6 4" dot={false} connectNulls isAnimationActive={false} />
                  <Line name="Actual" dataKey="actual" stroke={c.accent} strokeWidth={2.5} dot={{ r: 3 }} connectNulls isAnimationActive={false} />
                  <Line name="Forecast" dataKey="forecast" stroke={(m.slipDays ?? 0) > 0 ? c.bad : c.ok} strokeWidth={2} strokeDasharray="3 3" dot={false} connectNulls isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-head">
            <h2>Health</h2>
            <button className="btn sm ghost" onClick={() => setExplain(true)}><Info size={14} /> How it works</button>
          </div>
          <div className="row" style={{ gap: 14, marginBottom: 12 }}>
            <span className="gauge-num" style={{ color: scoreColor }}>{active ? m.score : "—"}</span>
            <div>
              <RiskBadge level={m.level} />
              <div className="tiny faint" style={{ marginTop: 4 }}>{active ? "risk score out of 100" : ""}</div>
            </div>
          </div>
          <p className="small muted">{m.summary}</p>
          {m.drivers.length > 0 && (
            <div style={{ marginTop: 10 }}>
              {m.drivers.map((d, i) => (
                <div key={i} className="driver">
                  <strong className="small">{d.label}</strong>
                  <span className="tiny mono faint">+{Math.round(d.points)}</span>
                  <span className="tiny muted" style={{ gridColumn: "1 / -1" }}>{d.detail}</span>
                </div>
              ))}
            </div>
          )}
          {m.actions.length > 0 && (
            <div style={{ marginTop: 12 }}>
              <div className="tiny faint" style={{ fontWeight: 700, textTransform: "uppercase", letterSpacing: ".05em", marginBottom: 6 }}>Suggested next steps</div>
              <ul className="small" style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 4 }}>
                {m.actions.map((a) => <li key={a}>{a}</li>)}
              </ul>
            </div>
          )}
        </div>
      </section>

      <section className="grid k2">
        <div className="card">
          <div className="card-head"><h2>Earned value</h2></div>
          <dl className="kv">
            <dt>Time used</dt><dd>{m.plannedPct}% ({Math.max(0, Math.min(m.elapsedDays, m.durationDays))} of {m.durationDays} days)</dd>
            <dt>Schedule index (SPI)</dt><dd style={{ color: m.spi !== null && m.spi < 0.9 ? c.bad : undefined }}>{m.spi ?? "—"}</dd>
            <dt>Cost index (CPI)</dt><dd style={{ color: m.cpi !== null && m.cpi < 0.9 ? c.bad : undefined }}>{m.cpi ?? "—"}</dd>
            <dt>Earned value</dt><dd>{project.budget ? fmtMoney(m.ev) : "—"}</dd>
            <dt>Forecast cost at finish</dt><dd>{m.eac ? fmtMoney(m.eac) : "—"}</dd>
            <dt>Variance at finish</dt>
            <dd style={{ color: (m.vac ?? 0) < 0 ? c.bad : c.ok }}>{m.vac !== null ? `${m.vac < 0 ? "−" : "+"}${fmtMoney(Math.abs(m.vac))}` : "—"}</dd>
            <dt>Pace</dt><dd>{m.velocityPerDay ? `${m.velocityPerDay}% per day` : "—"}</dd>
          </dl>
        </div>
        <div className="card">
          <div className="card-head"><h2>About</h2></div>
          <dl className="kv" style={{ marginBottom: 14 }}>
            <dt>Manager</dt><dd>{project.manager || "—"}</dd>
            <dt>Start</dt><dd>{fmtDate(project.start_date)}</dd>
            <dt>Deadline</dt><dd>{fmtDate(project.deadline)}</dd>
            <dt>Tasks</dt><dd>{m.doneTasks}/{m.totalTasks} done{m.overdueTasks ? ` · ${m.overdueTasks} overdue` : ""}</dd>
          </dl>
          <p className="small muted" style={{ whiteSpace: "pre-wrap" }}>{project.description || "No description yet."}</p>
        </div>
      </section>

      {explain && (
        <Modal title="How the health score works" onClose={() => setExplain(false)}>
          <p className="small muted">
            The score uses <strong>Earned Value Management</strong>, the standard way project managers compare work done against time and money spent.
          </p>
          <div className="formula">
            Planned % = days elapsed ÷ total days<br />
            SPI = progress % ÷ planned %  &nbsp;(below 1 = behind)<br />
            EV  = budget × progress %<br />
            CPI = EV ÷ actual cost  &nbsp;(below 1 = over budget)<br />
            Forecast cost = budget ÷ CPI<br />
            Forecast finish = today + remaining % ÷ pace
          </div>
          <p className="small muted">
            Pace comes from a least-squares line through your last six check-ins, so it reflects how fast work is really moving. Points are added for
            being behind schedule (up to 35), a forecast late finish (up to 25), a passed deadline (30), forecast overspend (up to 30), overdue tasks (up to 15)
            and no update for 14+ days (10). 0–19 is on track, 20–44 watch, 45–69 at risk, 70+ critical.
          </p>
        </Modal>
      )}
    </div>
  );
}

function Activity({ project }: { project: Project }) {
  const app = useApp();
  const [del, setDel] = useState<string | null>(null);
  const list = app.data.updates.filter((u) => u.project_id === project.id).sort((a, b) => b.created_at.localeCompare(a.created_at));
  return (
    <div className="card">
      {list.length === 0 ? (
        <Empty icon={<TrendingUp size={36} />} title="No check-ins yet">
          <p className="small">Use “Log progress” to record how far along the project is and what it has cost so far.</p>
        </Empty>
      ) : (
        <div className="feed">
          {list.map((u, i) => {
            const prev = list[i + 1];
            const delta = prev ? u.progress - prev.progress : null;
            return (
              <div key={u.id} className="feed-item">
                <span className="feed-dot" />
                <div>
                  <div style={{ fontWeight: 600 }}>
                    {u.progress}% complete{delta !== null && delta !== 0 && <span className="small" style={{ color: delta > 0 ? "var(--ok)" : "var(--bad)" }}> ({delta > 0 ? "+" : ""}{delta})</span>}
                    <span className="muted small" style={{ fontWeight: 400 }}> · {fmtMoney(u.actual_cost)} spent</span>
                  </div>
                  {u.note && <div className="small muted">{u.note}</div>}
                  <div className="tiny faint">{fmtDate(u.created_at)} · {timeAgo(u.created_at)}</div>
                </div>
                {list.length > 1 && (
                  <button className="icon-btn" aria-label="Delete check-in" onClick={() => setDel(u.id)}><Trash2 size={15} /></button>
                )}
              </div>
            );
          })}
        </div>
      )}
      {del && (
        <Confirm title="Remove check-in?" body="The project's current progress stays as it is. Only this history entry is removed." confirmText="Remove"
          onClose={() => setDel(null)} onConfirm={() => app.deleteUpdate(del)} />
      )}
    </div>
  );
}

function Notes({ project }: { project: Project }) {
  const app = useApp();
  const [text, setText] = useState(project.notes);
  const [busy, setBusy] = useState(false);
  const dirty = text !== project.notes;
  return (
    <div className="card stack">
      <textarea className="textarea" style={{ minHeight: 260 }} value={text} maxLength={8000} onChange={(e) => setText(e.target.value)}
        placeholder="Meeting notes, decisions, contacts, ideas…" aria-label="Project notes" />
      <div className="row between">
        <span className="tiny faint">{text.length}/8000</span>
        <div className="row">
          {dirty && <button className="btn" onClick={() => setText(project.notes)}>Discard</button>}
          <button className="btn primary" disabled={!dirty || busy} onClick={async () => {
            setBusy(true);
            await app.updateProject(project.id, { notes: text });
            setBusy(false);
          }}>{busy ? "Saving…" : dirty ? "Save notes" : "Saved"}</button>
        </div>
      </div>
    </div>
  );
}

function ShareModal({ project, onClose }: { project: Project; onClose(): void }) {
  const app = useApp();
  const [busy, setBusy] = useState(false);
  const url = project.share_token ? `${location.origin}/s/${project.share_token}` : null;

  if (app.mode === "demo") {
    return (
      <Modal title="Share this project" onClose={onClose} size="sm">
        <p className="muted small">
          With a free account you get a public read-only status page for each project, with a QR code you can print and stick on the site notice board.
          Demo data lives only in this browser, so it can't be shared.
        </p>
        <Link className="btn primary" to="/login?mode=signup">Create free account</Link>
      </Modal>
    );
  }

  return (
    <Modal title="Share this project" onClose={onClose} size="sm">
      {url ? (
        <div className="stack" style={{ alignItems: "center", textAlign: "center" }}>
          <div className="qr-box"><QRCodeCanvas value={url} size={200} marginSize={1} /></div>
          <p className="small muted">Anyone with this link or QR code can see progress, dates and tasks. They can't edit anything.</p>
          <div className="row" style={{ width: "100%" }}>
            <input className="input grow mono" readOnly value={url} onFocus={(e) => e.target.select()} aria-label="Public link" />
            <button className="btn" onClick={() => navigator.clipboard.writeText(url).then(() => app.toast("Link copied"))}><Copy size={15} /></button>
          </div>
          <div className="row">
            <a className="btn" href={url} target="_blank" rel="noreferrer"><Share2 size={15} /> Open page</a>
            <button className="btn danger" disabled={busy} onClick={async () => { setBusy(true); await app.setSharing(project.id, false); setBusy(false); }}>Turn off link</button>
          </div>
        </div>
      ) : (
        <div className="stack">
          <p className="muted small">Create a public read-only status page for this project, with a QR code. You can turn it off any time, which breaks the old link.</p>
          <button className="btn primary" disabled={busy} onClick={async () => { setBusy(true); await app.setSharing(project.id, true); setBusy(false); }}>
            <QrCode size={16} /> Create public link
          </button>
        </div>
      )}
    </Modal>
  );
}
