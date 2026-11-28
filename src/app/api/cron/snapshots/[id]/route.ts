import { cronAuthorized } from "@/lib/cron";
import { db, checked, type Project } from "@/lib/db";
import { runSnapshot, SnapshotSkipped } from "@/lib/runs";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!cronAuthorized(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return Response.json({ error: "Invalid project" }, { status: 400 });
  try {
    const project = checked(await db().from("projects").select("*").eq("id", id).single()) as Project;
    const result = await runSnapshot(project, undefined, { daily: true });
    console.info("daily_snapshot", JSON.stringify({ projectId: id, status: "complete", ...result }));
    return Response.json({ status: "complete", ...result }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof SnapshotSkipped) {
      console.info("daily_snapshot", JSON.stringify({ projectId: id, status: "skipped", reason: error.message, credits: 0 }));
      return Response.json({ status: "skipped", reason: error.message, credits: 0 }, { headers: { "Cache-Control": "no-store" } });
    }
    console.error("daily_snapshot_failed", id);
    return Response.json({ error: "Snapshot failed. Inspect the project's snapshot run log." }, { status: 503 });
  }
}
