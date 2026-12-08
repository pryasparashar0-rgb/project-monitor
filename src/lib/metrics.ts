import { addDays, daysBetween, parseDay, today, toDayString } from "./dates";
import type { Project, Task, Update } from "./types";

/**
 * Risk engine based on Earned Value Management (EVM), the standard method
 * project managers use to compare work done against time and money spent.
 *
 *   Planned %  = share of the schedule that has elapsed
 *   SPI        = progress % / planned %          (<1 means behind schedule)
 *   EV         = budget × progress %             (value of work done)
 *   CPI        = EV / actual cost                (<1 means over budget)
 *   EAC        = budget / CPI                    (forecast cost at finish)
 *
 * The finish date is forecast from the project's own pace: a least-squares
 * line through its recent progress check-ins, or average pace when there are
 * too few check-ins.
 */

export type RiskLevel = "done" | "not_started" | "low" | "medium" | "high" | "critical";

export interface Driver {
  key: "schedule" | "overdue" | "cost" | "tasks" | "stale";
  label: string;
  points: number;
  detail: string;
}

export interface Metrics {
  durationDays: number;
  elapsedDays: number;
  daysLeft: number;
  plannedPct: number;
  spi: number | null;
  cpi: number | null;
  ev: number;
  pv: number;
  eac: number | null;
  vac: number | null;
  costOverrunPct: number | null;
  velocityPerDay: number | null;
  forecastFinish: string | null;
  slipDays: number | null;
  overdueTasks: number;
  openTasks: number;
  doneTasks: number;
  totalTasks: number;
  daysSinceUpdate: number;
  score: number;
  level: RiskLevel;
  label: string;
  drivers: Driver[];
  summary: string;
  actions: string[];
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const round = (n: number, dp = 2) => Math.round(n * 10 ** dp) / 10 ** dp;

export const LEVEL_LABEL: Record<RiskLevel, string> = {
  done: "Completed",
  not_started: "Not started",
  low: "On track",
  medium: "Watch",
  high: "At risk",
  critical: "Critical",
};

/** Least-squares slope of progress (%) per day across check-ins. */
function regressionVelocity(points: { t: number; p: number }[]): number | null {
  if (points.length < 2) return null;
  const n = points.length;
  const mx = points.reduce((s, x) => s + x.t, 0) / n;
  const my = points.reduce((s, x) => s + x.p, 0) / n;
  let num = 0;
  let den = 0;
  for (const x of points) {
    num += (x.t - mx) * (x.p - my);
    den += (x.t - mx) ** 2;
  }
  if (den === 0) return null;
  return num / den;
}

export function computeMetrics(p: Project, tasks: Task[], updates: Update[], now: Date = today()): Metrics {
  const start = parseDay(p.start_date);
  const end = parseDay(p.deadline);
  const durationDays = Math.max(1, daysBetween(start, end));
  const elapsedDays = daysBetween(start, now);
  const daysLeft = daysBetween(now, end);
  const plannedPct = clamp((elapsedDays / durationDays) * 100, 0, 100);
  const progress = clamp(p.progress, 0, 100);

  const projectTasks = tasks.filter((t) => t.project_id === p.id);
  const doneTasks = projectTasks.filter((t) => t.status === "done").length;
  const openTasks = projectTasks.length - doneTasks;
  const overdueTasks = projectTasks.filter(
    (t) => t.status !== "done" && t.due_date && parseDay(t.due_date) < now,
  ).length;

  const ev = p.budget * (progress / 100);
  const pv = p.budget * (plannedPct / 100);
  const spi = plannedPct > 0 ? round(progress / plannedPct) : null;
  const cpi = p.budget > 0 && p.actual_cost > 0 && progress > 0 ? round(ev / p.actual_cost) : null;
  const eac = cpi ? p.budget / cpi : null;
  const vac = eac !== null ? p.budget - eac : null;
  const costOverrunPct = eac !== null && p.budget > 0 ? round(((eac - p.budget) / p.budget) * 100, 1) : null;

  // Pace: regression over the last 6 check-ins inside the last 60 days, else average pace.
  const recent = updates
    .filter((u) => u.project_id === p.id)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .slice(-6)
    .map((u) => ({ t: new Date(u.created_at).getTime() / 86_400_000, p: u.progress }));
  let velocity = regressionVelocity(recent);
  const spanDays = recent.length >= 2 ? recent[recent.length - 1].t - recent[0].t : 0;
  if (velocity === null || spanDays < 1 || velocity <= 0) {
    velocity = elapsedDays > 0 && progress > 0 ? progress / elapsedDays : null;
  }

  let forecastFinish: string | null = null;
  let slipDays: number | null = null;
  if (progress >= 100) {
    forecastFinish = toDayString(now);
    slipDays = Math.min(0, daysBetween(end, now));
  } else if (velocity && velocity > 0) {
    const remaining = Math.ceil((100 - progress) / velocity);
    const finish = addDays(now, Math.min(remaining, 3650));
    forecastFinish = toDayString(finish);
    slipDays = daysBetween(end, finish);
  }

  const lastTouch = updates
    .filter((u) => u.project_id === p.id)
    .reduce((acc, u) => (u.created_at > acc ? u.created_at : acc), p.updated_at);
  const daysSinceUpdate = Math.max(0, daysBetween(new Date(lastTouch), now));

  const base = {
    durationDays, elapsedDays, daysLeft, plannedPct: Math.round(plannedPct), spi, cpi, ev, pv, eac, vac,
    costOverrunPct, velocityPerDay: velocity ? round(velocity) : null, forecastFinish, slipDays,
    overdueTasks, openTasks, doneTasks, totalTasks: projectTasks.length, daysSinceUpdate,
  };

  if (p.status === "completed" || progress >= 100) {
    return { ...base, score: 0, level: "done", label: LEVEL_LABEL.done, drivers: [],
      summary: `Finished${slipDays !== null && slipDays > 0 ? `, ${slipDays} days late` : ""}.`, actions: [] };
  }
  if (elapsedDays < 0) {
    return { ...base, score: 5, level: "not_started", label: LEVEL_LABEL.not_started, drivers: [],
      summary: `Starts ${-elapsedDays === 1 ? "tomorrow" : `in ${-elapsedDays} days`}.`, actions: [] };
  }

  const drivers: Driver[] = [];
  if (spi !== null && spi < 1 && plannedPct >= 5) {
    const pts = clamp((1 - spi) * 70, 0, 35);
    drivers.push({ key: "schedule", label: "Behind schedule", points: pts,
      detail: `${progress}% done but ${Math.round(plannedPct)}% of the time is gone (SPI ${spi}).` });
  }
  if (daysLeft < 0) {
    drivers.push({ key: "overdue", label: "Past deadline", points: 30,
      detail: `Deadline passed ${-daysLeft} day${daysLeft === -1 ? "" : "s"} ago.` });
  } else if (slipDays !== null && slipDays > 0) {
    const pts = clamp((slipDays / durationDays) * 60, 3, 25);
    drivers.push({ key: "schedule", label: "Forecast to finish late", points: pts,
      detail: `At the current pace it finishes ${slipDays} day${slipDays === 1 ? "" : "s"} after the deadline.` });
  }
  if (costOverrunPct !== null && costOverrunPct > 0) {
    drivers.push({ key: "cost", label: "Over budget", points: clamp(costOverrunPct * 1.2, 2, 30),
      detail: `Forecast cost is ${costOverrunPct}% above budget (CPI ${cpi}).` });
  }
  if (overdueTasks > 0) {
    drivers.push({ key: "tasks", label: "Overdue tasks", points: clamp(overdueTasks * 5, 5, 15),
      detail: `${overdueTasks} task${overdueTasks === 1 ? " is" : "s are"} past due.` });
  }
  if (daysSinceUpdate > 14 && p.status === "active") {
    drivers.push({ key: "stale", label: "No recent update", points: 10,
      detail: `Last progress update was ${daysSinceUpdate} days ago, so this data may be out of date.` });
  }

  const score = Math.round(clamp(drivers.reduce((s, d) => s + d.points, 0), 0, 100));
  drivers.sort((a, b) => b.points - a.points);
  const level: RiskLevel = score >= 70 ? "critical" : score >= 45 ? "high" : score >= 20 ? "medium" : "low";

  const actions: string[] = [];
  for (const d of drivers.slice(0, 3)) {
    if (d.key === "overdue") actions.push("Agree a new realistic deadline and tell stakeholders today.");
    if (d.key === "schedule") actions.push("Cut or postpone low-priority scope, or add people to the critical tasks.");
    if (d.key === "cost") actions.push("Review the biggest cost items and freeze new spending until the forecast is back under budget.");
    if (d.key === "tasks") actions.push("Re-plan the overdue tasks with new owners and dates.");
    if (d.key === "stale") actions.push("Log a progress update so the forecast uses current numbers.");
  }

  const summary = drivers.length
    ? drivers[0].detail
    : `${progress}% done with ${Math.round(plannedPct)}% of the time used. Pace is healthy.`;

  return { ...base, score, level, label: LEVEL_LABEL[level], drivers, summary, actions: [...new Set(actions)] };
}

export function levelRank(l: RiskLevel): number {
  return { critical: 5, high: 4, medium: 3, low: 2, not_started: 1, done: 0 }[l];
}
