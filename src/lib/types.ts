export type ProjectStatus = "planning" | "active" | "on_hold" | "completed";
export type TaskStatus = "todo" | "doing" | "done";
export type Priority = "low" | "medium" | "high";

export interface Project {
  id: string;
  name: string;
  manager: string;
  description: string;
  notes: string;
  status: ProjectStatus;
  start_date: string; // YYYY-MM-DD
  deadline: string; // YYYY-MM-DD
  budget: number;
  actual_cost: number;
  progress: number; // 0-100
  share_token: string | null;
  created_at: string;
  updated_at: string;
}

export interface Task {
  id: string;
  project_id: string;
  title: string;
  status: TaskStatus;
  priority: Priority;
  due_date: string | null;
  position: number;
  created_at: string;
  completed_at: string | null;
}

/** A progress check-in: how far along the project was and what it had cost at that moment. */
export interface Update {
  id: string;
  project_id: string;
  progress: number;
  actual_cost: number;
  note: string;
  created_at: string;
}

export interface Photo {
  id: string;
  project_id: string;
  path: string;
  caption: string;
  created_at: string;
  url: string; // resolved for display
}

export type ProjectInput = Pick<
  Project,
  "name" | "manager" | "description" | "status" | "start_date" | "deadline" | "budget" | "actual_cost" | "progress"
>;
export type TaskInput = Pick<Task, "project_id" | "title" | "status" | "priority" | "due_date">;

export interface SharedProject {
  name: string;
  manager: string;
  description: string;
  status: ProjectStatus;
  start_date: string;
  deadline: string;
  budget: number;
  actual_cost: number;
  progress: number;
  updated_at: string;
  tasks: { title: string; status: TaskStatus; priority: Priority; due_date: string | null }[];
  updates: { progress: number; actual_cost: number; created_at: string }[];
}

export const STATUS_LABEL: Record<ProjectStatus, string> = {
  planning: "Planning",
  active: "Active",
  on_hold: "On hold",
  completed: "Completed",
};
export const TASK_STATUS_LABEL: Record<TaskStatus, string> = { todo: "To do", doing: "In progress", done: "Done" };
export const PRIORITY_LABEL: Record<Priority, string> = { low: "Low", medium: "Medium", high: "High" };
