import { supabase } from "./supabase";
import { compressImage, type DataStore, type Snapshot } from "./store";
import type { Photo, Project, Task, Update } from "./types";

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

// Postgres numeric columns arrive as strings; convert them to numbers.
const asProject = (r: unknown): Project => {
  const p = r as Project;
  return { ...p, budget: Number(p.budget), actual_cost: Number(p.actual_cost), progress: Number(p.progress) };
};
const asUpdate = (r: unknown): Update => {
  const u = r as Update;
  return { ...u, actual_cost: Number(u.actual_cost), progress: Number(u.progress) };
};

export class SupabaseStore implements DataStore {
  readonly kind = "cloud" as const;

  async load(): Promise<Snapshot> {
    const [p, t, u] = await Promise.all([
      supabase.from("projects").select("*").order("created_at", { ascending: false }),
      supabase.from("tasks").select("*").order("position"),
      supabase.from("updates").select("*").order("created_at"),
    ]);
    return {
      projects: check(p).map(asProject),
      tasks: check(t) as Task[],
      updates: check(u).map(asUpdate),
    };
  }

  async createProject(input: Parameters<DataStore["createProject"]>[0]): Promise<Project> {
    const p = asProject(check(await supabase.from("projects").insert(input).select().single()));
    await supabase.from("updates").insert({ project_id: p.id, progress: p.progress, actual_cost: p.actual_cost, note: "Project created" });
    return p;
  }

  async updateProject(id: string, patch: Parameters<DataStore["updateProject"]>[1]): Promise<Project> {
    return asProject(check(await supabase.from("projects").update(patch).eq("id", id).select().single()));
  }

  async deleteProject(id: string): Promise<void> {
    const photos = check(await supabase.from("photos").select("path").eq("project_id", id)) as { path: string }[];
    if (photos.length) await supabase.storage.from("photos").remove(photos.map((x) => x.path));
    check(await supabase.from("projects").delete().eq("id", id));
  }

  async createTask(input: Parameters<DataStore["createTask"]>[0]): Promise<Task> {
    const last = check(
      await supabase.from("tasks").select("position").eq("project_id", input.project_id).order("position", { ascending: false }).limit(1),
    ) as { position: number }[];
    const row = { ...input, position: (last[0]?.position ?? 0) + 1, completed_at: input.status === "done" ? new Date().toISOString() : null };
    return check(await supabase.from("tasks").insert(row).select().single()) as Task;
  }

  async updateTask(id: string, patch: Parameters<DataStore["updateTask"]>[1]): Promise<Task> {
    const row: Record<string, unknown> = { ...patch };
    if (patch.status) row.completed_at = patch.status === "done" ? new Date().toISOString() : null;
    return check(await supabase.from("tasks").update(row).eq("id", id).select().single()) as Task;
  }

  async deleteTask(id: string): Promise<void> {
    check(await supabase.from("tasks").delete().eq("id", id));
  }

  async addUpdate(projectId: string, progress: number, actualCost: number, note: string) {
    const update = asUpdate(
      check(await supabase.from("updates").insert({ project_id: projectId, progress, actual_cost: actualCost, note }).select().single()),
    );
    const patch: Record<string, unknown> = { progress, actual_cost: actualCost };
    if (progress >= 100) patch.status = "completed";
    const project = asProject(check(await supabase.from("projects").update(patch).eq("id", projectId).select().single()));
    return { update, project };
  }

  async deleteUpdate(id: string): Promise<void> {
    check(await supabase.from("updates").delete().eq("id", id));
  }

  async listPhotos(projectId: string): Promise<Photo[]> {
    const rows = check(
      await supabase.from("photos").select("*").eq("project_id", projectId).order("created_at"),
    ) as Omit<Photo, "url">[];
    if (!rows.length) return [];
    const signed = check(await supabase.storage.from("photos").createSignedUrls(rows.map((r) => r.path), 3600));
    return rows.map((r, i) => ({ ...r, url: signed[i]?.signedUrl ?? "" }));
  }

  async uploadPhoto(projectId: string, file: Blob, caption: string): Promise<Photo> {
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) throw new Error("Please sign in again.");
    const blob = await compressImage(file);
    const path = `${auth.user.id}/${projectId}/${crypto.randomUUID()}.jpg`;
    check(await supabase.storage.from("photos").upload(path, blob, { contentType: "image/jpeg" }));
    const row = check(await supabase.from("photos").insert({ project_id: projectId, path, caption }).select().single()) as Omit<Photo, "url">;
    const signed = check(await supabase.storage.from("photos").createSignedUrl(path, 3600));
    return { ...row, url: signed.signedUrl };
  }

  async deletePhoto(photo: Photo): Promise<void> {
    check(await supabase.from("photos").delete().eq("id", photo.id));
    await supabase.storage.from("photos").remove([photo.path]);
  }

  async setSharing(projectId: string, on: boolean): Promise<Project> {
    return this.updateProject(projectId, { share_token: on ? crypto.randomUUID() : null });
  }

  async importData(data: Snapshot): Promise<void> {
    // Fresh ids so a backup can be imported more than once without clashing.
    const idMap = new Map<string, string>();
    for (const p of data.projects) {
      const created = await this.createProject({
        name: p.name, manager: p.manager, description: p.description, status: p.status,
        start_date: p.start_date, deadline: p.deadline, budget: p.budget, actual_cost: p.actual_cost, progress: p.progress,
      });
      if (p.notes) await this.updateProject(created.id, { notes: p.notes });
      idMap.set(p.id, created.id);
    }
    const tasks = data.tasks.filter((t) => idMap.has(t.project_id)).map((t) => ({
      project_id: idMap.get(t.project_id)!, title: t.title, status: t.status, priority: t.priority,
      due_date: t.due_date, position: t.position, completed_at: t.completed_at,
    }));
    if (tasks.length) check(await supabase.from("tasks").insert(tasks));
    const updates = data.updates.filter((u) => idMap.has(u.project_id)).map((u) => ({
      project_id: idMap.get(u.project_id)!, progress: u.progress, actual_cost: u.actual_cost, note: u.note, created_at: u.created_at,
    }));
    if (updates.length) check(await supabase.from("updates").insert(updates));
  }
}
