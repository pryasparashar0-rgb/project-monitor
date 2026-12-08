import { useState, type FormEvent } from "react";
import { Modal } from "./ui";
import { useApp } from "../state/AppContext";
import { addDays, fmtMoney, today, toDayString } from "../lib/dates";
import type { Priority, Project, ProjectInput, ProjectStatus, Task, TaskStatus } from "../lib/types";
import { PRIORITY_LABEL, STATUS_LABEL, TASK_STATUS_LABEL } from "../lib/types";

export function ProjectForm({ project, onClose, onSaved }: { project?: Project; onClose(): void; onSaved?(p: Project): void }) {
  const app = useApp();
  const [f, setF] = useState<ProjectInput>(() =>
    project
      ? {
          name: project.name, manager: project.manager, description: project.description, status: project.status,
          start_date: project.start_date, deadline: project.deadline, budget: project.budget,
          actual_cost: project.actual_cost, progress: project.progress,
        }
      : {
          name: "", manager: "", description: "", status: "active", start_date: toDayString(today()),
          deadline: toDayString(addDays(today(), 60)), budget: 0, actual_cost: 0, progress: 0,
        },
  );
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof ProjectInput>(k: K, v: ProjectInput[K]) => setF((x) => ({ ...x, [k]: v }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!f.name.trim()) return setErr("Give the project a name.");
    if (f.deadline < f.start_date) return setErr("The deadline must be on or after the start date.");
    if (f.budget < 0 || f.actual_cost < 0) return setErr("Money values can't be negative.");
    setErr(null);
    setBusy(true);
    const input = { ...f, name: f.name.trim(), manager: f.manager.trim(), description: f.description.trim() };
    const saved = project ? await app.updateProject(project.id, input) : await app.createProject(input);
    setBusy(false);
    if (saved) {
      onSaved?.(saved);
      onClose();
    }
  }

  return (
    <Modal
      title={project ? "Edit project" : "New project"}
      onClose={onClose}
      footer={
        <>
          <button className="btn" type="button" onClick={onClose}>Cancel</button>
          <button className="btn primary" form="project-form" disabled={busy}>
            {busy ? "Saving…" : project ? "Save changes" : "Create project"}
          </button>
        </>
      }
    >
      <form id="project-form" className="form-grid" onSubmit={submit} noValidate>
        <label className="field full">
          <span>Project name</span>
          <input className="input" value={f.name} maxLength={120} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Library renovation" />
        </label>
        <label className="field">
          <span>Project manager</span>
          <input className="input" value={f.manager} maxLength={120} onChange={(e) => set("manager", e.target.value)} placeholder="Who is responsible?" />
        </label>
        <label className="field">
          <span>Status</span>
          <select className="select" value={f.status} onChange={(e) => set("status", e.target.value as ProjectStatus)}>
            {Object.entries(STATUS_LABEL).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Start date</span>
          <input className="input" type="date" value={f.start_date} onChange={(e) => set("start_date", e.target.value)} />
        </label>
        <label className="field">
          <span>Deadline</span>
          <input className="input" type="date" value={f.deadline} min={f.start_date} aria-invalid={f.deadline < f.start_date} onChange={(e) => set("deadline", e.target.value)} />
        </label>
        <label className="field">
          <span>Budget (₹) <span className="hint">total approved</span></span>
          <input className="input" type="number" min={0} step={1000} value={f.budget || ""} onChange={(e) => set("budget", Math.max(0, Number(e.target.value)))} placeholder="0" />
        </label>
        <label className="field">
          <span>Spent so far (₹)</span>
          <input className="input" type="number" min={0} step={1000} value={f.actual_cost || ""} onChange={(e) => set("actual_cost", Math.max(0, Number(e.target.value)))} placeholder="0" />
        </label>
        {!project && (
          <label className="field full">
            <span>Progress: {f.progress}%</span>
            <input type="range" min={0} max={100} value={f.progress} onChange={(e) => set("progress", Number(e.target.value))} />
          </label>
        )}
        <label className="field full">
          <span>Description</span>
          <textarea className="textarea" value={f.description} maxLength={4000} onChange={(e) => set("description", e.target.value)} placeholder="What is this project about?" />
        </label>
        {err && <p className="form-error full">{err}</p>}
        <button hidden />
      </form>
    </Modal>
  );
}

export function TaskForm({ task, projectId, initialStatus, onClose }: { task?: Task; projectId?: string; initialStatus?: TaskStatus; onClose(): void }) {
  const app = useApp();
  const projects = app.data.projects;
  const [title, setTitle] = useState(task?.title ?? "");
  const [pid, setPid] = useState(task?.project_id ?? projectId ?? projects[0]?.id ?? "");
  const [status, setStatus] = useState<TaskStatus>(task?.status ?? initialStatus ?? "todo");
  const [priority, setPriority] = useState<Priority>(task?.priority ?? "medium");
  const [due, setDue] = useState(task?.due_date ?? "");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return setErr("Write what needs to be done.");
    if (!pid) return setErr("Create a project first, then add tasks to it.");
    setBusy(true);
    const input = { title: title.trim(), project_id: pid, status, priority, due_date: due || null };
    if (task) await app.updateTask(task.id, input);
    else await app.createTask(input);
    setBusy(false);
    onClose();
  }

  return (
    <Modal
      size="sm"
      title={task ? "Edit task" : "New task"}
      onClose={onClose}
      footer={
        <>
          <button className="btn" type="button" onClick={onClose}>Cancel</button>
          <button className="btn primary" form="task-form" disabled={busy}>{task ? "Save" : "Add task"}</button>
        </>
      }
    >
      <form id="task-form" className="stack" onSubmit={submit} noValidate>
        <label className="field">
          <span>Task</span>
          <input className="input" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Order cement" />
        </label>
        <label className="field">
          <span>Project</span>
          <select className="select" value={pid} onChange={(e) => setPid(e.target.value)}>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </label>
        <div className="form-grid">
          <label className="field">
            <span>Status</span>
            <select className="select" value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)}>
              {Object.entries(TASK_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Priority</span>
            <select className="select" value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
              {Object.entries(PRIORITY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
        </div>
        <label className="field">
          <span>Due date <span className="hint">optional</span></span>
          <input className="input" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        </label>
        {err && <p className="form-error">{err}</p>}
        <button hidden />
      </form>
    </Modal>
  );
}

export function CheckInForm({ project, onClose }: { project: Project; onClose(): void }) {
  const app = useApp();
  const [progress, setProgress] = useState(project.progress);
  const [cost, setCost] = useState(project.actual_cost);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (cost < 0) return setErr("Cost can't be negative.");
    setBusy(true);
    const ok = await app.addUpdate(project.id, progress, cost, note.trim());
    setBusy(false);
    if (ok) onClose();
  }

  return (
    <Modal
      size="sm"
      title="Log progress"
      onClose={onClose}
      footer={
        <>
          <button className="btn" type="button" onClick={onClose}>Cancel</button>
          <button className="btn primary" form="checkin-form" disabled={busy}>Save check-in</button>
        </>
      }
    >
      <form id="checkin-form" className="stack" onSubmit={submit} noValidate>
        <p className="muted small">Each check-in is saved with today's date. The forecast uses your recent check-ins to work out your real pace.</p>
        <label className="field">
          <span>Progress: {progress}% <span className="hint">(was {project.progress}%)</span></span>
          <input type="range" min={0} max={100} value={progress} onChange={(e) => setProgress(Number(e.target.value))} />
        </label>
        <label className="field">
          <span>Total spent so far (₹) <span className="hint">(was {fmtMoney(project.actual_cost)})</span></span>
          <input className="input" type="number" min={0} step={1000} value={cost || ""} onChange={(e) => setCost(Math.max(0, Number(e.target.value)))} />
        </label>
        <label className="field">
          <span>Note <span className="hint">optional</span></span>
          <input className="input" value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Ceiling work finished in Hall B" />
        </label>
        {progress === 100 && <p className="small" style={{ color: "var(--ok)" }}>100% will mark this project as completed.</p>}
        {err && <p className="form-error">{err}</p>}
        <button hidden />
      </form>
    </Modal>
  );
}
