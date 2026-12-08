import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Download, LogOut, Moon, RotateCcw, Sun, Upload } from "lucide-react";
import { useApp } from "../state/AppContext";
import { Confirm, useTheme } from "../components/ui";
import { LocalStore } from "../lib/localStore";
import { toDayString, today } from "../lib/dates";
import type { Snapshot } from "../lib/store";

export function Settings() {
  const app = useApp();
  const nav = useNavigate();
  const [theme, toggleTheme] = useTheme();
  const [confirm, setConfirm] = useState<"reset" | "import" | null>(null);
  const [pending, setPending] = useState<Snapshot | null>(null);
  const file = useRef<HTMLInputElement>(null);

  function exportJson() {
    const blob = new Blob([JSON.stringify({ app: "project-monitor", version: 1, exported_at: new Date().toISOString(), ...app.data }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `project-monitor-backup-${toDayString(today())}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    app.toast("Backup downloaded");
  }

  async function readFile(f: File) {
    try {
      const j = JSON.parse(await f.text());
      if (!Array.isArray(j.projects) || !Array.isArray(j.tasks) || !Array.isArray(j.updates)) throw new Error();
      setPending({ projects: j.projects, tasks: j.tasks, updates: j.updates });
      setConfirm("import");
    } catch {
      app.toast("That file isn't a Project Monitor backup.", "error");
    }
  }

  return (
    <div className="content" style={{ maxWidth: 780 }}>
      <div className="page-head"><div><h1>Settings</h1><p>Appearance, backups and account.</p></div></div>

      <section className="card stack">
        <h2>Appearance</h2>
        <div className="row between">
          <span className="muted small">Colour theme: {theme === "dark" ? "Dark" : "Light"}</span>
          <button className="btn" onClick={toggleTheme}>{theme === "dark" ? <Sun size={16} /> : <Moon size={16} />} Switch to {theme === "dark" ? "light" : "dark"}</button>
        </div>
      </section>

      <section className="card stack">
        <h2>Backup</h2>
        <p className="muted small">Download all projects, tasks and check-ins as a JSON file, or restore from one. Photos are not included.</p>
        <div className="row wrap">
          <button className="btn" onClick={exportJson}><Download size={16} /> Download backup</button>
          <button className="btn" onClick={() => file.current?.click()}><Upload size={16} /> Import backup</button>
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void readFile(f); e.target.value = ""; }} />
        </div>
      </section>

      <section className="card stack">
        <h2>Account</h2>
        {app.mode === "demo" ? (
          <>
            <p className="muted small">You're using demo mode. Data is saved only in this browser. Create an account to save it online, use it on your phone and share public status pages.</p>
            <div className="row wrap">
              <button className="btn primary" onClick={() => nav("/login?mode=signup")}>Create free account</button>
              <button className="btn" onClick={() => setConfirm("reset")}><RotateCcw size={16} /> Reset demo data</button>
            </div>
          </>
        ) : (
          <p className="muted small">Signed in as <strong style={{ color: "var(--text)" }}>{app.session?.user.email}</strong>. Your data is private to your account.</p>
        )}
        <div><button className="btn danger" onClick={async () => { await app.signOut(); nav("/"); }}><LogOut size={16} /> {app.mode === "demo" ? "Exit demo" : "Sign out"}</button></div>
      </section>

      <section className="card stack">
        <h2>About</h2>
        <p className="muted small">
          Project Monitor v2, designed and built by <strong style={{ color: "var(--text)" }}>Pryas Parashar</strong>.
          React, TypeScript, Supabase (Postgres with row level security) and Recharts.
        </p>
        <div className="row wrap small">
          <a href="https://github.com/pryasparashar0-rgb/project-monitor" target="_blank" rel="noreferrer">Source code on GitHub</a>
          <a href="https://www.linkedin.com/in/pryasparashar/" target="_blank" rel="noreferrer">LinkedIn</a>
        </div>
      </section>

      {confirm === "reset" && (
        <Confirm title="Reset demo data?" body="Your demo changes and photos will be cleared and the sample projects restored." confirmText="Reset"
          onClose={() => setConfirm(null)}
          onConfirm={async () => { LocalStore.reset(); await app.reload(); app.toast("Demo data restored"); }} />
      )}
      {confirm === "import" && pending && (
        <Confirm title="Import backup?"
          body={app.mode === "demo"
            ? `This replaces the demo data with ${pending.projects.length} projects from the file.`
            : `This adds ${pending.projects.length} projects from the file to your account.`}
          confirmText="Import"
          onClose={() => { setConfirm(null); setPending(null); }}
          onConfirm={async () => {
            try {
              await app.store!.importData(pending);
              await app.reload();
              app.toast("Backup imported");
            } catch (e) {
              app.toast(e instanceof Error ? e.message : "Import failed", "error");
            }
          }} />
      )}
    </div>
  );
}
