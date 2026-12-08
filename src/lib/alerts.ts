import { daysBetween, parseDay, today } from "./dates";
import type { Metrics } from "./metrics";
import type { Snapshot } from "./store";

export interface Alert {
  id: string;
  level: "critical" | "high" | "medium";
  title: string;
  detail: string;
  href: string;
}

/** Alerts worth a notification: risky projects, overdue work and tasks due very soon. */
export function buildAlerts(data: Snapshot, metrics: Map<string, Metrics>): Alert[] {
  const out: Alert[] = [];
  const now = today();
  const byId = new Map(data.projects.map((p) => [p.id, p]));

  for (const p of data.projects) {
    const m = metrics.get(p.id);
    if (!m) continue;
    if (m.level === "critical" || m.level === "high") {
      out.push({
        id: `risk:${p.id}:${m.level}`,
        level: m.level,
        title: `${p.name} is ${m.label.toLowerCase()}`,
        detail: m.summary,
        href: `/app/projects/${p.id}`,
      });
    }
  }
  for (const t of data.tasks) {
    if (t.status === "done" || !t.due_date) continue;
    const p = byId.get(t.project_id);
    if (!p || p.status === "completed") continue;
    const d = daysBetween(now, parseDay(t.due_date));
    if (d < 0) {
      out.push({ id: `late:${t.id}`, level: t.priority === "high" ? "high" : "medium", title: `Overdue: ${t.title}`,
        detail: `${p.name} · due ${-d} day${d === -1 ? "" : "s"} ago`, href: `/app/projects/${p.id}?tab=tasks` });
    } else if (d <= 2) {
      out.push({ id: `soon:${t.id}:${t.due_date}`, level: "medium", title: `Due ${d === 0 ? "today" : d === 1 ? "tomorrow" : "in 2 days"}: ${t.title}`,
        detail: p.name, href: `/app/projects/${p.id}?tab=tasks` });
    }
  }
  const rank = { critical: 0, high: 1, medium: 2 };
  return out.sort((a, b) => rank[a.level] - rank[b.level]);
}
