import { requireAdmin } from "@/lib/auth";
import { db, checked } from "@/lib/db";
export async function GET(req: Request) {
  try {
    await requireAdmin();
    const q = new URL(req.url).searchParams,
      format = q.get("format");
    if (format !== "csv" && format !== "json")
      return new Response("Invalid format", { status: 400 });
    const row = checked(
      await db()
        .from("snapshots")
        .select("csv_path,json_path")
        .eq("id", q.get("id"))
        .eq("status", "complete")
        .single(),
    );
    if (!row) return new Response("Export not found", { status: 404 });
    const path = format === "csv" ? row.csv_path : row.json_path;
    if (!path) return new Response("Export unavailable", { status: 404 });
    const blob = checked(await db().storage.from("snapshots").download(path));
    return new Response(blob, {
      headers: {
        "Content-Type": format === "csv" ? "text/csv" : "application/json",
        "Content-Disposition": `attachment; filename="holders.${format}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return new Response("Export unavailable or unauthorized", { status: 403 });
  }
}
