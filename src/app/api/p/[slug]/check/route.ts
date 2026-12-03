import { limit, clientKey, RateLimitError, readJson } from "@/lib/limits";
import { db, checked, latest } from "@/lib/db";
import type { ExcludedHolder } from "@/lib/solana";
import { address } from "@/lib/solana";
export async function POST(
  req: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  try {
    await limit("checker:global", 3000, 60);
    await limit(`checker:${clientKey(req)}`, 60, 60);
    const { slug } = await params;
    const body = await readJson(req),
      wallet = address(String(body.wallet || ""));
    const project = checked(
      await db().from("projects").select("id").eq("slug", slug).maybeSingle(),
    );
    if (!project)
      return Response.json({ error: "Project not found." }, { status: 404 });
    const snapshot = await latest(project.id);
    if (!snapshot)
      return Response.json(
        { error: "No completed snapshot is available yet." },
        { status: 409 },
      );
    const excluded = (snapshot.exclusions || []).find((row: ExcludedHolder) => row.wallet === wallet);
    if (excluded) return Response.json({ eligible: false, excluded: true, label: excluded.label, takenAt: snapshot.taken_at }, { headers: { "Cache-Control": "no-store" } });
    const holder = checked(
      await db()
        .from("holders")
        .select("amount,rank")
        .eq("snapshot_id", snapshot.id)
        .eq("wallet", wallet)
        .maybeSingle(),
    );
    return Response.json(
      {
        eligible: !!holder,
        amount: holder?.amount || "0",
        rank: holder?.rank,
        takenAt: snapshot.taken_at,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return Response.json(
      {
        error: error instanceof Error ? error.message : "Checker unavailable.",
      },
      { status: error instanceof RateLimitError ? 429 : 400 },
    );
  }
}
