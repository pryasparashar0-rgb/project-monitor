import { useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, Pencil, Plus, Trash2 } from "lucide-react";
import { useApp } from "../state/AppContext";
import { daysBetween, fmtShort, parseDay, today } from "../lib/dates";
import type { Task, TaskStatus } from "../lib/types";
import { PRIORITY_LABEL, TASK_STATUS_LABEL } from "../lib/types";
import { TaskForm } from "./forms";
import { Confirm } from "./ui";

const COLUMNS: TaskStatus[] = ["todo", "doing", "done"];

/** Kanban board: drag cards between columns, or use the status menu on each card (works on phones too). */
export function TaskBoard({ tasks, projectId, showProject }: { tasks: Task[]; projectId?: string; showProject?: boolean }) {
  const app = useApp();
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<TaskStatus | null>(null);
  const [editing, setEditing] = useState<Task | "new" | null>(null);
  const [newStatus, setNewStatus] = useState<TaskStatus>("todo");
  const [deleting, setDeleting] = useState<Task | null>(null);
  const names = new Map(app.data.projects.map((p) => [p.id, p.name]));
  const now = today();

  function drop(status: TaskStatus) {
    const t = tasks.find((x) => x.id === dragId);
    setDragId(null);
    setOver(null);
    if (t && t.status !== status) void app.updateTask(t.id, { status });
  }

  return (
    <>
      <div className="board">
        {COLUMNS.map((col) => {
          const list = tasks
            .filter((t) => t.status === col)
            .sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999") || a.position - b.position);
          return (
            <section
              key={col}
              className={`column ${over === col ? "over" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(col);
              }}
              onDragLeave={() => setOver((o) => (o === col ? null : o))}
              onDrop={() => drop(col)}
              aria-label={TASK_STATUS_LABEL[col]}
            >
              <div className="column-head">
                <span>{TASK_STATUS_LABEL[col]} <span className="count">{list.length}</span></span>
                <button
                  className="icon-btn"
                  aria-label={`Add task to ${TASK_STATUS_LABEL[col]}`}
                  onClick={() => {
                    setNewStatus(col);
                    setEditing("new");
                  }}
                >
                  <Plus size={16} />
                </button>
              </div>
              {list.map((t) => {
                const d = t.due_date ? daysBetween(now, parseDay(t.due_date)) : null;
                const late = d !== null && d < 0 && t.status !== "done";
                return (
                  <article
                    key={t.id}
                    className={`task-card ${t.status === "done" ? "done" : ""} ${dragId === t.id ? "dragging" : ""}`}
                    draggable
                    onDragStart={(e) => {
                      setDragId(t.id);
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    onDragEnd={() => {
                      setDragId(null);
                      setOver(null);
                    }}
                  >
                    <div className="title">{t.title}</div>
                    <div className="task-meta">
                      <span className={`pr-${t.priority}`}>● {PRIORITY_LABEL[t.priority]}</span>
                      {t.due_date && (
                        <span className={late ? "late" : ""}>
                          <CalendarDays size={12} style={{ verticalAlign: -2 }} /> {fmtShort(t.due_date)}
                          {late ? ` · ${-d!}d late` : d === 0 && t.status !== "done" ? " · today" : ""}
                        </span>
                      )}
                      {showProject && (
                        <Link to={`/app/projects/${t.project_id}`} className="ellipsis" style={{ maxWidth: 160 }}>
                          {names.get(t.project_id)}
                        </Link>
                      )}
                    </div>
                    <div className="task-foot">
                      <select
                        className="select"
                        aria-label="Move task"
                        value={t.status}
                        onChange={(e) => app.updateTask(t.id, { status: e.target.value as TaskStatus })}
                      >
                        {COLUMNS.map((c) => <option key={c} value={c}>{TASK_STATUS_LABEL[c]}</option>)}
                      </select>
                      <span className="grow" />
                      <button className="icon-btn" aria-label="Edit task" onClick={() => setEditing(t)}><Pencil size={14} /></button>
                      <button className="icon-btn" aria-label="Delete task" onClick={() => setDeleting(t)}><Trash2 size={14} /></button>
                    </div>
                  </article>
                );
              })}
              {list.length === 0 && <p className="faint small" style={{ textAlign: "center", padding: "18px 0" }}>Drop tasks here</p>}
            </section>
          );
        })}
      </div>
      {editing === "new" && <TaskForm initialStatus={newStatus} projectId={projectId} onClose={() => setEditing(null)} />}
      {editing && editing !== "new" && <TaskForm task={editing} onClose={() => setEditing(null)} />}
      {deleting && (
        <Confirm
          title="Delete task?"
          body={`“${deleting.title}” will be removed.`}
          confirmText="Delete"
          onConfirm={() => app.deleteTask(deleting.id)}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  );
}
