// Real integration test: creates or reuses two labeled validation projects.
// Requires the local app on 127.0.0.1:3010 and all migrations applied.
import nextEnv from "@next/env";
nextEnv.loadEnvConfig(process.cwd());
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { writeFile, mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
const base = "http://127.0.0.1:3010";
const db = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
let cookie = "";
async function admin(body) {
  const r = await fetch(base + "/api/admin", {
    method: "POST",
    headers: {
      origin: base,
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(300000),
  });
  const d = await r.json();
  if (!r.ok) throw new Error("Admin " + body.action + " failed: " + d.error);
  return { r, d };
}
async function check(slug, wallet) {
  const r = await fetch(base + "/api/p/" + slug + "/check", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ wallet }),
  });
  return { status: r.status, data: await r.json() };
}
async function main() {
  await mkdir("work", { recursive: true });
  const login = await admin({
    action: "login",
    password: process.env.ADMIN_PASSWORD,
  });
  cookie = login.r.headers.get("set-cookie").split(";")[0];
  assert.ok(cookie);
  console.log("PASS authenticated admin login");
  const dashboard = await fetch(base + "/admin", { headers: { cookie } });
  assert.ok((await dashboard.text()).includes("Create a project"));
  console.log("PASS authenticated dashboard");
  const reports = [];
  for (const project of [
    {
      name: "Okay Bears (validation)",
      slug: "okay-bears-mainnet-check",
      type: "nft",
      address: "3saAedkM9o5g1u5DCqsuMZuC4GRqPB4TuMkvSsSVvGQ3",
    },
    {
      name: "SLERF input mint (validation)",
      slug: "slerf-mainnet-check",
      type: "token",
      address: "9999FVbjHioTcoJpoBiSjpxHW6xEn3witVuXKqBh2RFQ",
    },
  ]) {
    const existing = await db
      .from("projects")
      .select("id,address,type,name")
      .eq("slug", project.slug)
      .maybeSingle();
    if (existing.error) throw new Error("Project query failed");
    let id = existing.data?.id;
    if (id) {
      assert.equal(existing.data.address, project.address);
      assert.equal(existing.data.type, project.type);
    } else {
      id = (
        await admin({
          action: "create",
          ...project,
          exclusions: "",
          eligibility:
            "Validation project using real mainnet data. A positive counted balance in the snapshot qualifies; this is an informational test, not an official project service.",
        })
      ).d.id;
    }
    console.log("Project ready: " + project.slug);
    const lease = randomUUID();
    let acquired = false;
    try {
      const a = await db.rpc("acquire_snapshot_lock", {
        p_project: id,
        p_token: lease,
      });
      assert.equal(a.data, true);
      acquired = true;
      const b = await db.rpc("acquire_snapshot_lock", {
        p_project: id,
        p_token: randomUUID(),
      });
      assert.equal(b.data, false);
    } finally {
      if (acquired)
        await db
          .from("snapshot_locks")
          .delete()
          .eq("project_id", id)
          .eq("token", lease);
    }
    console.log("PASS snapshot concurrency lock");
    const saved = (await admin({ action: "snapshot", id })).d;
    console.log(
      "Snapshot saved: " +
        project.slug +
        " (" +
        saved.holderCount +
        " holders)",
    );
    const snapshot = await db
      .from("snapshots")
      .select("*")
      .eq("id", saved.id)
      .single();
    assert.ifError(snapshot.error);
    assert.equal(snapshot.data.status, "complete");
    const count = await db
      .from("holders")
      .select("wallet", { count: "exact", head: true })
      .eq("snapshot_id", saved.id);
    assert.ok(count.status === 200 || count.status === 206);
    assert.equal(count.count, saved.holderCount);
    const jsonResponse = await fetch(
      base + "/api/admin/export?id=" + saved.id + "&format=json",
      { headers: { cookie } },
    );
    assert.equal(jsonResponse.status, 200);
    const exported = await jsonResponse.json();
    assert.equal(exported.holders.length, saved.holderCount);
    assert.equal(exported.totalCounted, snapshot.data.total_counted);
    const csvResponse = await fetch(
      base + "/api/admin/export?id=" + saved.id + "&format=csv",
      { headers: { cookie } },
    );
    assert.equal(csvResponse.status, 200);
    const csv = await csvResponse.text();
    assert.equal(csv.split("\r\n").length, saved.holderCount + 1);
    assert.ok(csv.startsWith("wallet,amount,pct,rank"));
    assert.equal(
      (await fetch(base + "/api/admin/export?id=" + saved.id + "&format=json"))
        .status,
      403,
    );
    const positive = await check(project.slug, exported.holders[0].wallet);
    assert.equal(positive.status, 200);
    assert.equal(positive.data.eligible, true);
    assert.equal(positive.data.amount, exported.holders[0].amount);
    const negative = await check(
      project.slug,
      "1nc1nerator11111111111111111111111111111111",
    );
    assert.equal(negative.status, 200);
    assert.equal(negative.data.eligible, false);
    const invalid = await check(project.slug, "invalid-public-address");
    assert.equal(invalid.status, 400);
    const page = await fetch(base + "/p/" + project.slug);
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.ok(html.includes("Read-only by design"));
    assert.ok(html.includes(existing.data?.name ?? project.name));
    assert.ok(html.includes("Top holders"));
    const run = await db
      .from("snapshot_runs")
      .select("status,credits,requests")
      .eq("project_id", id)
      .order("started_at", { ascending: false })
      .limit(1)
      .single();
    assert.ifError(run.error);
    assert.equal(run.data.status, "complete");
    assert.equal(run.data.credits, exported.credits);
    const report = {
      slug: project.slug,
      address: project.address,
      snapshotId: saved.id,
      takenAt: snapshot.data.taken_at,
      holderCount: saved.holderCount,
      totalCounted: exported.totalCounted,
      traitCoverage: exported.traitCoverage,
      credits: exported.credits,
      requests: exported.requests,
      checks: [
        "lock",
        "persisted holder count",
        "CSV download",
        "JSON download",
        "logged-out denial",
        "eligible address",
        "excluded address",
        "invalid address",
        "public page",
        "usage accounting",
      ],
    };
    reports.push(report);
    console.log(JSON.stringify(report));
    await writeFile(
      "work/integration-results.json",
      JSON.stringify(reports, null, 2),
    );
  }
  await admin({ action: "logout" });
  console.log("PASS logout endpoint");
}
main().catch((e) => {
  let m = String(e.message);
  for (const k of [
    "HELIUS_API_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
    "ADMIN_PASSWORD",
  ])
    if (process.env[k]) m = m.split(process.env[k]).join("[redacted]");
  console.error(m);
  process.exitCode = 1;
});
