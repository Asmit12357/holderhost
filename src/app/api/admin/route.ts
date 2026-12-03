import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { sameOrigin, validPassword, session, requireAdmin } from "@/lib/auth";
import { db, checked, type Project } from "@/lib/db";
import { address } from "@/lib/solana";
import { runSnapshot, runPreview } from "@/lib/runs";
import { limit, clientKey, RateLimitError, readJson } from "@/lib/limits";
export const runtime = "nodejs";
export const maxDuration = 300;
export async function POST(req: Request) {
  try {
    sameOrigin(req);
    await limit(`admin:${clientKey(req)}`, 30, 60);
    const data = await readJson(req);
    const action = data.action;
    if (action === "login") {
      await limit("login:global", 30, 60);
      if (typeof data.password !== "string" || !validPassword(data.password))
        return NextResponse.json(
          { error: "Incorrect password." },
          { status: 401 },
        );
      (await cookies()).set("hh_admin", session(), {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict",
        path: "/",
        maxAge: 28800,
      });
      return NextResponse.json({ ok: true });
    }
    await requireAdmin();
    await limit("admin:global", 20, 60);
    if (action === "logout") {
      (await cookies()).delete("hh_admin");
      return NextResponse.json({ ok: true });
    }
    if (action === "payment-review") {
      if (!["pending", "verified", "rejected"].includes(data.status)) throw new Error("Choose a valid payment status.");
      const payment = checked(await db().from("payments").update({ status: data.status, verification_note: "Reviewed manually by admin." }).eq("id", String(data.id)).select("id,status").single());
      return NextResponse.json(payment);
    }
    if (action === "schedule") {
      if (!["manual", "daily"].includes(data.schedule)) throw new Error("Choose manual or daily updates.");
      if (data.schedule === "daily" && (!process.env.CRON_SECRET || process.env.CRON_SECRET.length < 32))
        throw new Error("Configure CRON_SECRET before enabling daily updates.");
      const project = checked(await db().from("projects").update({ refresh_schedule: data.schedule }).eq("id", String(data.id)).select("id,refresh_schedule").single());
      return NextResponse.json(project);
    }
    if (action === "snapshot" || action === "exclusion") {
      const project = checked(
        await db()
          .from("projects")
          .select("*")
          .eq("id", String(data.id))
          .single(),
      ) as Project;
      return NextResponse.json(await runSnapshot(project, action === "exclusion" ? {
        wallet: address(String(data.wallet || "")), excluded: data.excluded, label: String(data.label || ""),
      } : undefined));
    }
    if (action !== "preview" && action !== "create")
      throw new Error("Unknown action.");
    if (!["nft", "token"].includes(data.type))
      throw new Error("Choose NFT or token.");
    const input = {
      type: data.type as "nft" | "token",
      address: address(String(data.address || "")),
      exclude_list: String(data.exclusions || "")
        .split(/[\s,]+/)
        .filter(Boolean)
        .map(address),
    };
    if (input.exclude_list.length > 500)
      throw new Error("Maximum 500 excluded addresses.");
    if (action === "preview") {
      const result = await runPreview(input);
      return NextResponse.json({
        holderCount: result.holders.length,
        credits: result.credits,
        message: "Preview only. No snapshot was saved.",
      });
    }
    const slug = String(data.slug || ""),
      name = String(data.name || "").trim(),
      logo = String(data.logo || "").trim(),
      eligibility = String(data.eligibility || "").trim();
    if (
      !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) ||
      slug.length > 64 ||
      !name ||
      name.length > 100 ||
      eligibility.length > 1000
    )
      throw new Error(
        "Provide a name and a valid lowercase slug (maximum 64 characters).",
      );
    if (logo && new URL(logo).protocol !== "https:")
      throw new Error("Logo must use HTTPS.");
    const project = checked(
      await db()
        .from("projects")
        .insert({
          ...input,
          slug,
          name,
          logo_url: logo || null,
          is_sample: data.is_sample === "on" || data.is_sample === true,
          ...(eligibility ? { eligibility_text: eligibility } : {}),
        })
        .select("id")
        .single(),
    );
    return NextResponse.json(project);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Request failed." },
      { status: error instanceof RateLimitError ? 429 : 400 },
    );
  }
}
