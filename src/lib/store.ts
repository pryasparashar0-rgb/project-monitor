import { supabase } from "./supabase";
import type { Photo, Project, ProjectInput, SharedProject, Task, TaskInput, Update } from "./types";

export interface Snapshot {
  projects: Project[];
  tasks: Task[];
  updates: Update[];
}

/**
 * Everything the UI needs from storage. Two implementations:
 * LocalStore (demo mode, in the browser) and SupabaseStore (real accounts).
 */
export interface DataStore {
  readonly kind: "demo" | "cloud";
  load(): Promise<Snapshot>;

  createProject(input: ProjectInput): Promise<Project>;
  updateProject(id: string, patch: Partial<ProjectInput & { notes: string; share_token: string | null }>): Promise<Project>;
  deleteProject(id: string): Promise<void>;

  createTask(input: TaskInput): Promise<Task>;
  updateTask(id: string, patch: Partial<TaskInput & { position: number }>): Promise<Task>;
  deleteTask(id: string): Promise<void>;

  /** Log a check-in and copy progress/cost onto the project. */
  addUpdate(projectId: string, progress: number, actualCost: number, note: string): Promise<{ update: Update; project: Project }>;
  deleteUpdate(id: string): Promise<void>;

  listPhotos(projectId: string): Promise<Photo[]>;
  uploadPhoto(projectId: string, file: Blob, caption: string): Promise<Photo>;
  deletePhoto(photo: Photo): Promise<void>;

  setSharing(projectId: string, on: boolean): Promise<Project>;
  /** Replace all data with an imported backup (demo) or append it (cloud). */
  importData(data: Snapshot): Promise<void>;
}

export async function fetchShared(token: string): Promise<SharedProject | null> {
  const { data, error } = await supabase.rpc("get_shared_project", { token });
  if (error) throw error;
  return (data as SharedProject | null) ?? null;
}

/** Resize an image in the browser before storing it (keeps uploads small and fast). */
export async function compressImage(file: Blob, maxSide = 1600, quality = 0.82): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error("This file is not an image the browser can read.");
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not process the image."))), "image/jpeg", quality),
  );
}
