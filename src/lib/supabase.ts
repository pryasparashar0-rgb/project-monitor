import { createClient } from "@supabase/supabase-js";

// Publishable values: safe to ship in the browser. Access is enforced by row level security in the database.
const url = import.meta.env.VITE_SUPABASE_URL ?? "https://vckabfwrfdvzpyhoglpx.supabase.co";
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_9ZPqJShby2OrN2o_KIoBsQ_jWdBI5Tq";

export const supabase = createClient(url, key, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});
