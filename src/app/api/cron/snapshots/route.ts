import { cronAuthorized, dispatchDailySnapshots } from "@/lib/cron";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;
export async function GET(request: Request) {
  if (!cronAuthorized(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const results = await dispatchDailySnapshots();
    const failed = results.some(row => row.status === "failed");
    console.info("daily_snapshot_dispatch", JSON.stringify(results));
    return Response.json({ results }, { status: failed ? 503 : 200, headers: { "Cache-Control": "no-store" } });
  } catch {
    console.error("daily_snapshot_dispatch_failed");
    return Response.json({ error: "Scheduled snapshot dispatch failed." }, { status: 503 });
  }
}
