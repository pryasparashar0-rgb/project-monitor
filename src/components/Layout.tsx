import { useCallback, useMemo, useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Bell, CalendarRange, CheckSquare, FolderKanban, LayoutDashboard, LogOut, Moon, Plus, Search, Settings, Sun, BarChart3, Activity,
} from "lucide-react";
import { useApp } from "../state/AppContext";
import { buildAlerts } from "../lib/alerts";
import { toDayString, today } from "../lib/dates";
import { ProjectForm } from "./forms";
import { Toasts, useDismiss, useTheme, RiskBadge } from "./ui";
import { Assistant } from "./Assistant";

const NAV = [
  { to: "/app", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/app/projects", label: "Projects", icon: FolderKanban },
  { to: "/app/tasks", label: "Tasks", icon: CheckSquare },
  { to: "/app/timeline", label: "Timeline", icon: CalendarRange },
  { to: "/app/reports", label: "Reports", icon: BarChart3 },
  { to: "/app/settings", label: "Settings", icon: Settings },
];

export function BrandMark({ size = 32 }: { size?: number }) {
  return (
    <span className="brand-mark" style={{ width: size, height: size }}>
      <Activity size={size * 0.56} strokeWidth={2.5} />
    </span>
  );
}

export function Layout() {
  const app = useApp();
  const nav = useNavigate();
  const [theme, toggleTheme] = useTheme();
  const [newProject, setNewProject] = useState(false);
  const alerts = useMemo(() => buildAlerts(app.data, app.metrics), [app.data, app.metrics]);
  const overdueCount = app.data.tasks.filter((t) => t.status !== "done" && t.due_date && t.due_date < toDayString(today())).length;

  return (
    <div className="shell">
      <aside className="sidebar">
        <Link to="/app" className="brand">
          <BrandMark /> Project Monitor
        </Link>
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}>
            <n.icon size={18} />
            {n.label}
            {n.to === "/app/tasks" && overdueCount > 0 && <span className="nav-count" title="Overdue tasks">{overdueCount}</span>}
          </NavLink>
        ))}
        <div className="sidebar-foot">
          <div className="mode-chip">
            {app.mode === "demo" ? (
              <>
                <strong>Demo mode</strong>
                Sample data, saved only in this browser.
              </>
            ) : (
              <>
                <strong className="ellipsis">{app.session?.user.email}</strong>
                Synced to your account
              </>
            )}
          </div>
          <button
            className="nav-link"
            style={{ border: 0, background: "none", cursor: "pointer", width: "100%" }}
            onClick={async () => {
              await app.signOut();
              nav("/");
            }}
          >
            <LogOut size={18} /> {app.mode === "demo" ? "Exit demo" : "Sign out"}
          </button>
        </div>
      </aside>

      <div className="main">
        {app.mode === "demo" && (
          <div className="demo-banner">
            <span>
              <strong>You're exploring the demo.</strong> <span className="hide-sm">Changes stay in this browser.</span>
            </span>
            <Link className="btn sm primary" to="/login?mode=signup">Create free account</Link>
          </div>
        )}
        <header className="topbar">
          <GlobalSearch />
          <div className="hide-sm" style={{ flex: 1 }} />
          <button className="icon-btn" onClick={toggleTheme} aria-label="Switch colour theme" title="Switch theme">
            {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <Notifications alerts={alerts} />
          <Link className="icon-btn show-sm" to="/app/settings" aria-label="Settings"><Settings size={18} /></Link>
          <button className="btn primary" onClick={() => setNewProject(true)}>
            <Plus size={16} /> <span className="hide-sm">New project</span>
          </button>
        </header>

        {app.error ? (
          <div className="content">
            <div className="card">
              <h2>Couldn't load your data</h2>
              <p className="muted" style={{ margin: "8px 0 14px" }}>{app.error}</p>
              <button className="btn" onClick={() => app.reload()}>Try again</button>
            </div>
          </div>
        ) : (
          <Outlet />
        )}
      </div>

      <nav className="mobile-nav">
        {NAV.slice(0, 5).map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => (isActive ? "active" : "")}>
            <n.icon size={20} />
            {n.label}
          </NavLink>
        ))}
      </nav>

      <Assistant />
      <Toasts />
      {newProject && <ProjectForm onClose={() => setNewProject(false)} onSaved={(p) => nav(`/app/projects/${p.id}`)} />}
    </div>
  );
}

function Notifications({ alerts }: { alerts: ReturnType<typeof buildAlerts> }) {
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState<Set<string>>(() => new Set(JSON.parse(localStorage.getItem("pm.seen") || "[]")));
  const close = useCallback(() => setOpen(false), []);
  const ref = useDismiss(open, close);
  const unseen = alerts.filter((a) => !seen.has(a.id)).length;

  function toggle() {
    setOpen((o) => !o);
    if (!open && unseen) {
      const next = new Set([...seen, ...alerts.map((a) => a.id)]);
      setSeen(next);
      localStorage.setItem("pm.seen", JSON.stringify([...next].slice(-300)));
    }
  }

  return (
    <div className="pop-anchor" ref={ref}>
      <button className="icon-btn" onClick={toggle} aria-label={`Notifications${unseen ? `, ${unseen} new` : ""}`}>
        <Bell size={18} />
        {unseen > 0 && <span className="pip">{unseen > 9 ? "9+" : unseen}</span>}
      </button>
      {open && (
        <div className="popover" role="menu">
          <div className="pop-title">Alerts ({alerts.length})</div>
          {alerts.length === 0 && <div className="pop-empty">All clear. Nothing needs attention right now.</div>}
          {alerts.map((a) => (
            <Link key={a.id} to={a.href} className="pop-item" onClick={close}>
              <span className={`badge lv-${a.level}`} style={{ width: 10, height: 10, padding: 0, marginTop: 6 }} />
              <span className="grow">
                <span style={{ display: "block", fontWeight: 600, fontSize: "0.9rem" }}>{a.title}</span>
                <span className="muted small">{a.detail}</span>
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function GlobalSearch() {
  const app = useApp();
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState(0);
  const close = useCallback(() => setOpen(false), []);
  const ref = useDismiss(open, close);

  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    const projects = app.data.projects
      .filter((p) => `${p.name} ${p.manager} ${p.description}`.toLowerCase().includes(s))
      .slice(0, 6)
      .map((p) => ({ key: p.id, href: `/app/projects/${p.id}`, title: p.name, sub: p.manager || "Project", level: app.metrics.get(p.id)?.level }));
    const names = new Map(app.data.projects.map((p) => [p.id, p.name]));
    const tasks = app.data.tasks
      .filter((t) => t.title.toLowerCase().includes(s))
      .slice(0, 6)
      .map((t) => ({ key: t.id, href: `/app/projects/${t.project_id}?tab=tasks`, title: t.title, sub: `Task · ${names.get(t.project_id) ?? ""}`, level: undefined }));
    return [...projects, ...tasks];
  }, [q, app.data, app.metrics]);

  function go(href: string) {
    nav(href);
    setQ("");
    setOpen(false);
  }

  return (
    <div className="search" ref={ref}>
      <Search size={16} />
      <input
        className="input"
        placeholder="Search projects and tasks…"
        value={q}
        aria-label="Search"
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
          setSel(0);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") setSel((s) => Math.min(results.length - 1, s + 1));
          else if (e.key === "ArrowUp") setSel((s) => Math.max(0, s - 1));
          else if (e.key === "Enter" && results[sel]) go(results[sel].href);
        }}
      />
      {open && q.trim() && (
        <div className="popover">
          {results.length === 0 && <div className="pop-empty">No matches for “{q}”.</div>}
          {results.map((r, i) => (
            <button key={r.key} className={`pop-item ${i === sel ? "sel" : ""}`} onMouseEnter={() => setSel(i)} onClick={() => go(r.href)}>
              <span className="grow">
                <span className="ellipsis" style={{ display: "block", fontWeight: 600 }}>{r.title}</span>
                <span className="muted small ellipsis" style={{ display: "block" }}>{r.sub}</span>
              </span>
              {r.level && <RiskBadge level={r.level} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
