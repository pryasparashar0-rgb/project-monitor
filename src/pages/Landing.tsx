import { useMemo } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { BarChart3, CalendarRange, Gauge, Images, KanbanSquare, QrCode, ShieldCheck, Sparkles } from "lucide-react";
import { useApp } from "../state/AppContext";
import { BrandMark } from "../components/Layout";
import { Progress, RiskBadge } from "../components/ui";
import { buildDemoData } from "../lib/demoData";
import { computeMetrics } from "../lib/metrics";

const FEATURES = [
  { icon: Gauge, title: "Risk engine you can explain", text: "Earned value metrics (SPI, CPI, forecast cost) turn progress and spending into a 0–100 risk score, with the reasons behind it." },
  { icon: Sparkles, title: "Forecast finish date", text: "A trend line through your recent check-ins predicts when each project will really finish, not just when it was planned to." },
  { icon: KanbanSquare, title: "Task board", text: "Drag tasks between To do, In progress and Done. Overdue work is flagged and feeds into each project's risk score." },
  { icon: CalendarRange, title: "Timeline", text: "All projects on one calendar, with today's line and the forecast delay drawn past each deadline." },
  { icon: Images, title: "Site photos", text: "Upload progress photos, browse them full screen, and compare before and after with a slider." },
  { icon: QrCode, title: "Public status page + QR", text: "Share a read-only page for any project. Print the QR code for the site notice board." },
  { icon: BarChart3, title: "Reports", text: "Health, budget and task charts. Export to CSV or print to PDF in one click." },
  { icon: ShieldCheck, title: "Private by design", text: "Every account's data is locked to its owner by Postgres row level security, not just hidden in the UI." },
];

export function Landing() {
  const app = useApp();
  const nav = useNavigate();
  const preview = useMemo(() => {
    const d = buildDemoData();
    return d.projects
      .filter((p) => p.status === "active")
      .map((p) => ({ p, m: computeMetrics(p, d.tasks, d.updates) }));
  }, []);

  if (app.ready && app.mode !== "none") return <Navigate to="/app" replace />;

  const counts = {
    total: preview.length,
    ok: preview.filter((x) => x.m.level === "low").length,
    watch: preview.filter((x) => x.m.level === "medium" || x.m.level === "high").length,
    critical: preview.filter((x) => x.m.level === "critical").length,
  };

  return (
    <div className="landing">
      <nav className="landing-nav">
        <Link to="/" className="brand" style={{ padding: 0 }}><BrandMark /> Project Monitor</Link>
        <div className="row">
          <Link className="btn ghost" to="/login">Sign in</Link>
          <button className="btn primary" onClick={() => { app.startDemo(); nav("/app"); }}>Try the demo</button>
        </div>
      </nav>

      <header className="hero">
        <div>
          <span className="eyebrow">Project dashboard</span>
          <h1>Spot late and over-budget projects <em>before</em> they slip.</h1>
          <p className="lead">
            Track projects and tasks, log progress, and get a clear forecast of when each project will finish and what it will cost.
          </p>
          <div className="hero-cta">
            <button className="btn primary lg" onClick={() => { app.startDemo(); nav("/app"); }}>Try the demo, no sign-up</button>
            <Link className="btn lg" to="/login?mode=signup">Create free account</Link>
          </div>
          <p className="small faint" style={{ marginTop: 14 }}>Demo opens with sample projects so you can explore every feature.</p>
        </div>

        <div className="hero-preview" aria-label="Preview of the dashboard">
          <div className="mini-stats">
            <div><span>Projects</span><strong>{counts.total}</strong></div>
            <div><span>On track</span><strong style={{ color: "var(--ok)" }}>{counts.ok}</strong></div>
            <div><span>Watch</span><strong style={{ color: "var(--warn)" }}>{counts.watch}</strong></div>
            <div><span>Critical</span><strong style={{ color: "var(--bad)" }}>{counts.critical}</strong></div>
          </div>
          {preview.map(({ p, m }) => (
            <div key={p.id} className="card" style={{ padding: 14, background: "var(--bg-2)" }}>
              <div className="row between" style={{ marginBottom: 8 }}>
                <strong className="small ellipsis">{p.name}</strong>
                <RiskBadge level={m.level} score={m.score} />
              </div>
              <Progress value={p.progress} marker={m.plannedPct} />
              <div className="tiny faint" style={{ marginTop: 6 }}>{m.summary}</div>
            </div>
          ))}
        </div>
      </header>

      <div className="section-title">
        <span className="eyebrow">Features</span>
        <h2 style={{ fontSize: "1.6rem", marginTop: 8 }}>Everything a small team needs to stay on schedule</h2>
      </div>
      <section className="features">
        {FEATURES.map((f) => (
          <div key={f.title} className="feature">
            <f.icon size={24} />
            <h3>{f.title}</h3>
            <p>{f.text}</p>
          </div>
        ))}
      </section>

      <footer className="footer">
        Designed and built by <strong>Pryas Parashar</strong> ·{" "}
        <a href="https://github.com/pryasparashar0-rgb/project-monitor" target="_blank" rel="noreferrer">GitHub</a> ·{" "}
        <a href="https://www.linkedin.com/in/pryasparashar/" target="_blank" rel="noreferrer">LinkedIn</a>
      </footer>
    </div>
  );
}
