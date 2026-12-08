import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import { LocalStore } from "../lib/localStore";
import { SupabaseStore } from "../lib/supabaseStore";
import type { DataStore, Snapshot } from "../lib/store";
import type { Project, ProjectInput, Task, TaskInput } from "../lib/types";
import { computeMetrics, type Metrics } from "../lib/metrics";

type Mode = "none" | "demo" | "cloud";

interface Toast {
  id: number;
  text: string;
  kind: "ok" | "error";
}

interface AppState {
  ready: boolean;
  mode: Mode;
  session: Session | null;
  store: DataStore | null;
  data: Snapshot;
  loading: boolean;
  error: string | null;
  metrics: Map<string, Metrics>;
  toasts: Toast[];
  toast(text: string, kind?: Toast["kind"]): void;
  startDemo(): void;
  signOut(): Promise<void>;
  reload(): Promise<void>;
  createProject(input: ProjectInput): Promise<Project | null>;
  updateProject(id: string, patch: Parameters<DataStore["updateProject"]>[1]): Promise<Project | null>;
  deleteProject(id: string): Promise<boolean>;
  createTask(input: TaskInput): Promise<Task | null>;
  updateTask(id: string, patch: Parameters<DataStore["updateTask"]>[1]): Promise<void>;
  deleteTask(id: string): Promise<void>;
  addUpdate(projectId: string, progress: number, cost: number, note: string): Promise<boolean>;
  deleteUpdate(id: string): Promise<void>;
  setSharing(projectId: string, on: boolean): Promise<Project | null>;
}

const EMPTY: Snapshot = { projects: [], tasks: [], updates: [] };
const MODE_KEY = "pm.mode";
const Ctx = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [demo, setDemo] = useState(() => localStorage.getItem(MODE_KEY) === "demo");
  const [data, setData] = useState<Snapshot>(EMPTY);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(0);

  const mode: Mode = session ? "cloud" : demo ? "demo" : "none";
  const store = useMemo<DataStore | null>(
    () => (mode === "cloud" ? new SupabaseStore() : mode === "demo" ? new LocalStore() : null),
    [mode],
  );

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  const toast = useCallback((text: string, kind: Toast["kind"] = "ok") => {
    const id = ++toastId.current;
    setToasts((t) => [...t, { id, text, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === "error" ? 6000 : 3000);
  }, []);

  const reload = useCallback(async () => {
    if (!store) {
      setData(EMPTY);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setData(await store.load());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load your data.");
    } finally {
      setLoading(false);
    }
  }, [store]);

  useEffect(() => {
    if (ready) void reload();
  }, [ready, reload]);

  const run = useCallback(
    async <T,>(fn: () => Promise<T>, okText?: string): Promise<T | null> => {
      try {
        const r = await fn();
        if (okText) toast(okText);
        return r;
      } catch (e) {
        toast(e instanceof Error ? e.message : "Something went wrong.", "error");
        return null;
      }
    },
    [toast],
  );

  const metrics = useMemo(() => {
    const m = new Map<string, Metrics>();
    for (const p of data.projects) m.set(p.id, computeMetrics(p, data.tasks, data.updates));
    return m;
  }, [data]);

  const value: AppState = {
    ready, mode, session, store, data, loading, error, metrics, toasts, toast, reload,
    startDemo() {
      localStorage.setItem(MODE_KEY, "demo");
      setDemo(true);
    },
    async signOut() {
      localStorage.removeItem(MODE_KEY);
      setDemo(false);
      if (session) await supabase.auth.signOut();
      setData(EMPTY);
    },
    async createProject(input) {
      const p = await run(() => store!.createProject(input), "Project created");
      if (p) await reload();
      return p;
    },
    async updateProject(id, patch) {
      const p = await run(() => store!.updateProject(id, patch), "Saved");
      if (p) setData((d) => ({ ...d, projects: d.projects.map((x) => (x.id === id ? p : x)) }));
      return p;
    },
    async deleteProject(id) {
      const ok = await run(() => store!.deleteProject(id).then(() => true), "Project deleted");
      if (ok)
        setData((d) => ({
          projects: d.projects.filter((x) => x.id !== id),
          tasks: d.tasks.filter((x) => x.project_id !== id),
          updates: d.updates.filter((x) => x.project_id !== id),
        }));
      return !!ok;
    },
    async createTask(input) {
      const t = await run(() => store!.createTask(input), "Task added");
      if (t) setData((d) => ({ ...d, tasks: [...d.tasks, t] }));
      return t;
    },
    async updateTask(id, patch) {
      // Optimistic: the board feels instant, and rolls back if saving fails.
      const before = data.tasks;
      setData((d) => ({ ...d, tasks: d.tasks.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
      const t = await run(() => store!.updateTask(id, patch));
      if (t) setData((d) => ({ ...d, tasks: d.tasks.map((x) => (x.id === id ? t : x)) }));
      else setData((d) => ({ ...d, tasks: before }));
    },
    async deleteTask(id) {
      const ok = await run(() => store!.deleteTask(id).then(() => true), "Task deleted");
      if (ok) setData((d) => ({ ...d, tasks: d.tasks.filter((x) => x.id !== id) }));
    },
    async addUpdate(projectId, progress, cost, note) {
      const r = await run(() => store!.addUpdate(projectId, progress, cost, note), "Progress logged");
      if (r)
        setData((d) => ({
          ...d,
          projects: d.projects.map((x) => (x.id === projectId ? r.project : x)),
          updates: [...d.updates, r.update],
        }));
      return !!r;
    },
    async deleteUpdate(id) {
      const ok = await run(() => store!.deleteUpdate(id).then(() => true), "Check-in removed");
      if (ok) setData((d) => ({ ...d, updates: d.updates.filter((x) => x.id !== id) }));
    },
    async setSharing(projectId, on) {
      const p = await run(() => store!.setSharing(projectId, on), on ? "Public link created" : "Public link turned off");
      if (p) setData((d) => ({ ...d, projects: d.projects.map((x) => (x.id === projectId ? p : x)) }));
      return p;
    },
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp outside AppProvider");
  return v;
}
