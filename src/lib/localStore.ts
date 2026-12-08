import { buildDemoData } from "./demoData";
import { compressImage, type DataStore, type Snapshot } from "./store";
import type { Photo, Project, Task, Update } from "./types";

const KEY = "pm.demo.v2";
const PHOTO_DB = "pm-demo-photos";

interface DemoState extends Snapshot {
  photos: Omit<Photo, "url">[];
}

function read(): DemoState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw) as DemoState;
      if (Array.isArray(s.projects) && Array.isArray(s.tasks) && Array.isArray(s.updates)) {
        return { ...s, photos: Array.isArray(s.photos) ? s.photos : [] };
      }
    }
  } catch {
    /* corrupted: fall through to fresh demo data */
  }
  const fresh = { ...buildDemoData(), photos: [] };
  write(fresh);
  return fresh;
}

function write(s: DemoState) {
  localStorage.setItem(KEY, JSON.stringify(s));
}

// Photos live in IndexedDB (localStorage is too small for images).
function photoDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(PHOTO_DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore("blobs");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await photoDb();
  return new Promise((resolve, reject) => {
    const req = fn(db.transaction("blobs", mode).objectStore("blobs"));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

const urlCache = new Map<string, string>();
async function blobUrl(path: string): Promise<string> {
  const cached = urlCache.get(path);
  if (cached) return cached;
  const blob = await idb<Blob | undefined>("readonly", (s) => s.get(path) as IDBRequest<Blob | undefined>);
  const url = blob ? URL.createObjectURL(blob) : "";
  if (url) urlCache.set(path, url);
  return url;
}

const now = () => new Date().toISOString();
const uid = () => crypto.randomUUID();

export class LocalStore implements DataStore {
  readonly kind = "demo" as const;

  async load(): Promise<Snapshot> {
    const s = read();
    return { projects: s.projects, tasks: s.tasks, updates: s.updates };
  }

  private mutate<T>(fn: (s: DemoState) => T): T {
    const s = read();
    const out = fn(s);
    write(s);
    return out;
  }

  async createProject(input: Parameters<DataStore["createProject"]>[0]): Promise<Project> {
    return this.mutate((s) => {
      const p: Project = { ...input, id: uid(), notes: "", share_token: null, created_at: now(), updated_at: now() };
      s.projects.unshift(p);
      s.updates.push({ id: uid(), project_id: p.id, progress: p.progress, actual_cost: p.actual_cost, note: "Project created", created_at: now() });
      return p;
    });
  }

  async updateProject(id: string, patch: Parameters<DataStore["updateProject"]>[1]): Promise<Project> {
    return this.mutate((s) => {
      const p = s.projects.find((x) => x.id === id);
      if (!p) throw new Error("Project not found");
      Object.assign(p, patch, { updated_at: now() });
      return { ...p };
    });
  }

  async deleteProject(id: string): Promise<void> {
    const removed = this.mutate((s) => {
      const photos = s.photos.filter((x) => x.project_id === id);
      s.projects = s.projects.filter((x) => x.id !== id);
      s.tasks = s.tasks.filter((x) => x.project_id !== id);
      s.updates = s.updates.filter((x) => x.project_id !== id);
      s.photos = s.photos.filter((x) => x.project_id !== id);
      return photos;
    });
    for (const ph of removed) await idb("readwrite", (st) => st.delete(ph.path)).catch(() => {});
  }

  async createTask(input: Parameters<DataStore["createTask"]>[0]): Promise<Task> {
    return this.mutate((s) => {
      const max = Math.max(0, ...s.tasks.filter((t) => t.project_id === input.project_id).map((t) => t.position));
      const t: Task = { ...input, id: uid(), position: max + 1, created_at: now(), completed_at: input.status === "done" ? now() : null };
      s.tasks.push(t);
      return t;
    });
  }

  async updateTask(id: string, patch: Parameters<DataStore["updateTask"]>[1]): Promise<Task> {
    return this.mutate((s) => {
      const t = s.tasks.find((x) => x.id === id);
      if (!t) throw new Error("Task not found");
      const wasDone = t.status === "done";
      Object.assign(t, patch);
      if (patch.status) t.completed_at = patch.status === "done" ? (wasDone ? t.completed_at : now()) : null;
      return { ...t };
    });
  }

  async deleteTask(id: string): Promise<void> {
    this.mutate((s) => void (s.tasks = s.tasks.filter((x) => x.id !== id)));
  }

  async addUpdate(projectId: string, progress: number, actualCost: number, note: string) {
    return this.mutate((s) => {
      const p = s.projects.find((x) => x.id === projectId);
      if (!p) throw new Error("Project not found");
      const update: Update = { id: uid(), project_id: projectId, progress, actual_cost: actualCost, note, created_at: now() };
      s.updates.push(update);
      Object.assign(p, { progress, actual_cost: actualCost, updated_at: now() });
      if (progress >= 100 && p.status !== "completed") p.status = "completed";
      return { update, project: { ...p } };
    });
  }

  async deleteUpdate(id: string): Promise<void> {
    this.mutate((s) => void (s.updates = s.updates.filter((x) => x.id !== id)));
  }

  async listPhotos(projectId: string): Promise<Photo[]> {
    const list = read().photos.filter((x) => x.project_id === projectId);
    return Promise.all(list.map(async (x) => ({ ...x, url: await blobUrl(x.path) })));
  }

  async uploadPhoto(projectId: string, file: Blob, caption: string): Promise<Photo> {
    const blob = await compressImage(file);
    const path = `demo/${projectId}/${uid()}.jpg`;
    await idb("readwrite", (s) => s.put(blob, path));
    const photo = this.mutate((s) => {
      const ph = { id: uid(), project_id: projectId, path, caption, created_at: now() };
      s.photos.push(ph);
      return ph;
    });
    return { ...photo, url: await blobUrl(path) };
  }

  async deletePhoto(photo: Photo): Promise<void> {
    this.mutate((s) => void (s.photos = s.photos.filter((x) => x.id !== photo.id)));
    await idb("readwrite", (s) => s.delete(photo.path)).catch(() => {});
    const u = urlCache.get(photo.path);
    if (u) URL.revokeObjectURL(u);
    urlCache.delete(photo.path);
  }

  async setSharing(): Promise<Project> {
    throw new Error("Public share links need a free account. Demo data lives only in this browser.");
  }

  async importData(data: Snapshot): Promise<void> {
    this.mutate((s) => {
      s.projects = data.projects;
      s.tasks = data.tasks;
      s.updates = data.updates;
    });
  }

  static reset() {
    localStorage.removeItem(KEY);
    indexedDB.deleteDatabase(PHOTO_DB);
    urlCache.clear();
  }
}
