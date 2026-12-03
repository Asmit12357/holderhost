import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { db, checked } from "./db";
export function cronAuthorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32) return false;
  const hash = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(hash(request.headers.get("authorization") || ""), hash(`Bearer ${secret}`));
}
export async function dispatchDailySnapshots() {
  const ids: string[] = [];
  // Keyset pagination avoids Supabase's default 1,000-row response cap.
  for (;;) {
    let query = db().from("projects").select("id").eq("refresh_schedule", "daily").order("id").limit(100);
    if (ids.length) query = query.gt("id", ids[ids.length - 1]);
    const rows = checked(await query);
    if (!rows) throw new Error("Could not load scheduled projects.");
    ids.push(...rows.map(row => row.id));
    if (rows.length < 100) break;
  }
  if (!ids.length) return [];
  // Use deployment configuration, never a request Host header, to send the secret.
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (!host || !/^[a-z0-9.-]+$/i.test(host)) throw new Error("Production hostname is not configured.");
  return Promise.all(ids.map(async projectId => {
    try {
      const response = await fetch(`https://${host}/api/cron/snapshots/${projectId}`, {
        method: "POST", headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` },
        redirect: "error", signal: AbortSignal.timeout(270000), cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok || !["complete", "skipped"].includes(result.status)) throw new Error("Worker failed");
      return { projectId, status: result.status as "complete" | "skipped", credits: result.credits || 0, reason: result.reason };
    } catch { return { projectId, status: "failed" as const, credits: null }; }
  }));
}
