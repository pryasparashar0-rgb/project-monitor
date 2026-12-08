import { useMemo, useState } from "react";
import { CheckSquare, Plus, Search } from "lucide-react";
import { useApp } from "../state/AppContext";
import { TaskBoard } from "../components/TaskBoard";
import { TaskForm } from "../components/forms";
import { Empty, Spinner } from "../components/ui";
import { parseDay, today } from "../lib/dates";
import type { Priority } from "../lib/types";

export function Tasks() {
  const app = useApp();
  const [pid, setPid] = useState("all");
  const [priority, setPriority] = useState<"all" | Priority>("all");
  const [onlyLate, setOnlyLate] = useState(false);
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);

  const tasks = useMemo(() => {
    const now = today();
    const s = q.trim().toLowerCase();
    return app.data.tasks.filter(
      (t) =>
        (pid === "all" || t.project_id === pid) &&
        (priority === "all" || t.priority === priority) &&
        (!onlyLate || (t.status !== "done" && t.due_date && parseDay(t.due_date) < now)) &&
        (!s || t.title.toLowerCase().includes(s)),
    );
  }, [app.data.tasks, pid, priority, onlyLate, q]);

  if (app.loading && !app.data.tasks.length) return <Spinner />;

  return (
    <div className="content">
      <div className="page-head">
        <div>
          <h1>Tasks</h1>
          <p>Drag cards between columns, or use the menu on each card.</p>
        </div>
        <button className="btn primary" onClick={() => setAdding(true)} disabled={!app.data.projects.length}><Plus size={16} /> New task</button>
      </div>

      <div className="row wrap">
        <select className="select" style={{ width: "auto", minWidth: 200 }} value={pid} onChange={(e) => setPid(e.target.value)} aria-label="Project">
          <option value="all">All projects</option>
          {app.data.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select className="select" style={{ width: "auto" }} value={priority} onChange={(e) => setPriority(e.target.value as typeof priority)} aria-label="Priority">
          <option value="all">Any priority</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
        <button className={`chip ${onlyLate ? "on" : ""}`} onClick={() => setOnlyLate((v) => !v)}>Overdue only</button>
        <div className="search" style={{ maxWidth: 260 }}>
          <Search size={16} />
          <input className="input" placeholder="Search tasks" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>

      {!app.data.projects.length ? (
        <div className="card">
          <Empty icon={<CheckSquare size={36} />} title="Create a project first">
            <p className="small">Tasks belong to projects. Add a project, then break it into tasks here.</p>
          </Empty>
        </div>
      ) : (
        <TaskBoard tasks={tasks} projectId={pid === "all" ? undefined : pid} showProject={pid === "all"} />
      )}
      {adding && <TaskForm projectId={pid === "all" ? undefined : pid} onClose={() => setAdding(false)} />}
    </div>
  );
}
