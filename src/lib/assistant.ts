import { daysBetween, fmtDate, fmtMoney, parseDay, today } from "./dates";
import { levelRank, type Metrics } from "./metrics";
import type { Snapshot } from "./store";
import type { Project } from "./types";
import { STATUS_LABEL } from "./types";

export interface Reply {
  text: string;
  links?: { label: string; href: string }[];
}

const link = (p: Project) => ({ label: p.name, href: `/app/projects/${p.id}` });
const STOP = new Set(["project", "projects", "system", "website", "upgrade", "phase", "budget", "tasks", "riskiest", "overdue", "summary", "schedule"]);
const has = (q: string, ...words: string[]) => words.some((w) => q.includes(w));

/**
 * A rule-based assistant: it matches the question to an intent and answers
 * from the user's own data and the risk engine. No data leaves the browser.
 */
export function answer(question: string, data: Snapshot, metrics: Map<string, Metrics>): Reply {
  const q = question.toLowerCase().trim();
  const open = data.projects.filter((p) => p.status !== "completed");
  const m = (p: Project) => metrics.get(p.id)!;

  if (!data.projects.length) {
    return { text: "You don't have any projects yet. Click “New project” at the top to add your first one." };
  }

  // A specific project mentioned by name (longest match wins).
  const named = [...data.projects]
    .sort((a, b) => b.name.length - a.name.length)
    .find(
      (p) =>
        q.includes(p.name.toLowerCase()) ||
        p.name.toLowerCase().split(/\s+/).filter((w) => w.length > 4 && !STOP.has(w)).some((w) => q.includes(w)),
    );
  if (named && !has(q, "summary", "overview", "all projects")) {
    const x = m(named);
    const lines = [
      `${named.name}: ${x.label} (risk ${x.score}/100).`,
      `Status ${STATUS_LABEL[named.status]} · ${named.progress}% done · ${x.plannedPct}% of time used.`,
      `Deadline ${fmtDate(named.deadline)}${x.forecastFinish && named.progress < 100 ? `, forecast finish ${fmtDate(x.forecastFinish)}` : ""}.`,
    ];
    if (named.budget > 0) lines.push(`Budget ${fmtMoney(named.budget)}, spent ${fmtMoney(named.actual_cost)}${x.eac ? `, forecast at finish ${fmtMoney(x.eac)}` : ""}.`);
    if (x.totalTasks) lines.push(`Tasks: ${x.doneTasks}/${x.totalTasks} done${x.overdueTasks ? `, ${x.overdueTasks} overdue` : ""}.`);
    if (x.drivers.length) lines.push(`Main issue: ${x.drivers[0].detail}`);
    if (x.actions.length) lines.push(`Suggested: ${x.actions[0]}`);
    return { text: lines.join("\n"), links: [link(named)] };
  }

  if (has(q, "risk", "danger", "worst", "trouble", "critical")) {
    const risky = [...open].sort((a, b) => levelRank(m(b).level) - levelRank(m(a).level) || m(b).score - m(a).score).filter((p) => ["critical", "high", "medium"].includes(m(p).level));
    if (!risky.length) return { text: "Good news: no open project is at risk right now." };
    return {
      text: "Riskiest projects:\n" + risky.slice(0, 5).map((p, i) => `${i + 1}. ${p.name}: ${m(p).label} (${m(p).score}/100). ${m(p).summary}`).join("\n"),
      links: risky.slice(0, 3).map(link),
    };
  }

  if (has(q, "budget", "cost", "money", "spend", "spent", "expensive")) {
    const over = open.filter((p) => (m(p).costOverrunPct ?? 0) > 0).sort((a, b) => (m(b).costOverrunPct ?? 0) - (m(a).costOverrunPct ?? 0));
    const totalBudget = data.projects.reduce((s, p) => s + p.budget, 0);
    const totalSpent = data.projects.reduce((s, p) => s + p.actual_cost, 0);
    const head = `Across all projects: ${fmtMoney(totalSpent)} spent of ${fmtMoney(totalBudget)} budgeted.`;
    if (!over.length) return { text: `${head}\nNo open project is forecast to go over budget.` };
    return {
      text: `${head}\nForecast to go over budget:\n` + over.map((p) => `• ${p.name}: +${m(p).costOverrunPct}% (forecast ${fmtMoney(m(p).eac!)} vs ${fmtMoney(p.budget)})`).join("\n"),
      links: over.slice(0, 3).map(link),
    };
  }

  if (has(q, "overdue", "late task", "missed")) {
    const now = today();
    const late = data.tasks.filter((t) => t.status !== "done" && t.due_date && parseDay(t.due_date) < now);
    if (!late.length) return { text: "No overdue tasks. Nice work." };
    const names = new Map(data.projects.map((p) => [p.id, p]));
    return {
      text: `${late.length} overdue task${late.length === 1 ? "" : "s"}:\n` +
        late.slice(0, 8).map((t) => `• ${t.title} (${names.get(t.project_id)?.name}, ${-daysBetween(now, parseDay(t.due_date!))}d late)`).join("\n"),
      links: [{ label: "Open task board", href: "/app/tasks" }],
    };
  }

  if (has(q, "week", "upcoming", "due soon", "next")) {
    const now = today();
    const soon = data.tasks
      .filter((t) => t.status !== "done" && t.due_date)
      .map((t) => ({ t, d: daysBetween(now, parseDay(t.due_date!)) }))
      .filter((x) => x.d >= 0 && x.d <= 7)
      .sort((a, b) => a.d - b.d);
    const deadlines = open.filter((p) => m(p).daysLeft >= 0 && m(p).daysLeft <= 14);
    const lines: string[] = [];
    if (soon.length) lines.push("Tasks due in the next 7 days:", ...soon.map((x) => `• ${x.t.title}, ${x.d === 0 ? "today" : `in ${x.d}d`}`));
    if (deadlines.length) lines.push("Project deadlines in the next 2 weeks:", ...deadlines.map((p) => `• ${p.name}, ${fmtDate(p.deadline)}`));
    return { text: lines.length ? lines.join("\n") : "Nothing is due in the next 7 days." };
  }

  if (has(q, "behind", "delay", "slip", "late", "schedule")) {
    const behind = open.filter((p) => (m(p).slipDays ?? 0) > 0 || m(p).daysLeft < 0).sort((a, b) => (m(b).slipDays ?? 0) - (m(a).slipDays ?? 0));
    if (!behind.length) return { text: "Every open project is on pace to finish by its deadline." };
    return {
      text: "Projects forecast to finish late:\n" + behind.map((p) => `• ${p.name}: ${m(p).daysLeft < 0 ? `deadline passed ${-m(p).daysLeft}d ago` : `about ${m(p).slipDays} days late`}`).join("\n"),
      links: behind.slice(0, 3).map(link),
    };
  }

  if (has(q, "focus", "should i", "priority", "today", "advice", "recommend")) {
    const top = [...open].sort((a, b) => m(b).score - m(a).score).filter((p) => m(p).actions.length).slice(0, 3);
    if (!top.length) return { text: "Nothing urgent. Log progress on your active projects to keep forecasts accurate." };
    return { text: "Where to focus:\n" + top.map((p, i) => `${i + 1}. ${p.name}: ${m(p).actions[0]}`).join("\n"), links: top.map(link) };
  }

  if (has(q, "summary", "overview", "status", "how are", "report", "all")) {
    const counts = { critical: 0, high: 0, medium: 0, low: 0 } as Record<string, number>;
    for (const p of open) counts[m(p).level] = (counts[m(p).level] ?? 0) + 1;
    const done = data.projects.length - open.length;
    const avg = open.length ? Math.round(open.reduce((s, p) => s + p.progress, 0) / open.length) : 0;
    return {
      text: `${data.projects.length} projects: ${open.length} open, ${done} completed.\n` +
        `Open projects: ${counts.low ?? 0} on track, ${counts.medium ?? 0} to watch, ${counts.high ?? 0} at risk, ${counts.critical ?? 0} critical.\n` +
        `Average progress of open projects: ${avg}%.\n` +
        `${data.tasks.filter((t) => t.status !== "done").length} open tasks.`,
      links: [{ label: "Open reports", href: "/app/reports" }],
    };
  }

  return {
    text: "I can answer things like:\n• Give me a summary\n• Which project is riskiest?\n• What's over budget?\n• Overdue tasks\n• Due this week\n• Tell me about <project name>",
  };
}
