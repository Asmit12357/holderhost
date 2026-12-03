import "server-only";
import { createClient } from "@supabase/supabase-js";
export function db() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase is not configured.");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
export function checked<T>({ data, error }: { data: T; error: unknown }): T {
  if (error)
    throw new Error(
      "Database operation failed. Check Supabase configuration and migrations.",
    );
  return data;
}
export type Project = {
  id: string;
  slug: string;
  name: string;
  logo_url: string | null;
  type: "nft" | "token";
  address: string;
  exclude_list: string[];
  exclusion_labels?: Record<string, string>;
  is_sample?: boolean;
  update_schedule?: string | null;
  refresh_schedule?: "manual" | "daily";
  eligibility_text: string;
  last_error?: string | null;
};
export async function projects() {
  return checked(
    await db()
      .from("projects")
      .select("*")
      .order("created_at", { ascending: false }),
  ) as Project[];
}
export async function latest(projectId: string) {
  return checked(
    await db()
      .from("snapshots")
      .select("*")
      .eq("project_id", projectId)
      .eq("status", "complete")
      .order("taken_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  );
}
