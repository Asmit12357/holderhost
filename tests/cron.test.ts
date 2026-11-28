import test from "node:test";
import assert from "node:assert/strict";
import { cronAuthorized, dispatchDailySnapshots } from "../src/lib/cron";
import { runSnapshot, SnapshotSkipped } from "../src/lib/runs";
import { GET } from "../src/app/api/cron/snapshots/route";
import { POST } from "../src/app/api/cron/snapshots/[id]/route";
const project = { id: "00000000-0000-0000-0000-000000000001", slug: "fixture", name: "Fixture", type: "nft" as const, address: "9999FVbjHioTcoJpoBiSjpxHW6xEn3witVuXKqBh2RFQ", exclude_list: [], logo_url: null, eligibility_text: "Fixture", refresh_schedule: "daily" as const };
function env() {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://fixture.supabase.co";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fixture";
  process.env.CRON_SECRET = "fixture-cron-secret-at-least-32-characters";
  process.env.VERCEL_PROJECT_PRODUCTION_URL = "holderhost-fixture.vercel.app";
  process.env.HELIUS_API_KEY = "fixture";
}
test("both cron routes reject unauthenticated calls before database or provider access", async t => {
  env(); t.mock.method(globalThis, "fetch", async () => { throw new Error("Network must not run"); });
  for (const header of ["", "Bearer wrong", "Bearer undefined"]) {
    const request = new Request("https://fixture.test", { headers: { authorization: header } });
    assert.equal((await GET(request)).status, 401);
    assert.equal((await POST(request, { params: Promise.resolve({ id: project.id }) })).status, 401);
  }
  delete process.env.CRON_SECRET;
  assert.equal(cronAuthorized(new Request("https://fixture.test", { headers: { authorization: "Bearer undefined" } })), false);
});
for (const scenario of ["busy", "manual", "already-updated", "complete", "failed"]) test(`daily snapshot ${scenario}: lock, credit accounting and publication`, async t => {
  env(); let released = false, providerCalls = 0, insertedKind = "", published = false, completedCredits = 0, failedStatus = false;
  const results = [100, { items: [] }, 101];
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.hostname === "mainnet.helius-rpc.com") {
      providerCalls++;
      if (scenario === "failed") return Response.json({ error: { code: -1 } });
      return Response.json({ result: results.shift() });
    }
    assert.equal(url.hostname, "fixture.supabase.co");
    if (url.pathname.startsWith("/storage/v1/object/")) return Response.json({ Key: "fixture" });
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : {};
    if (url.pathname.endsWith("acquire_snapshot_lock")) return Response.json(scenario !== "busy");
    if (url.pathname.endsWith("take_rate_limit")) return Response.json(true);
    if (url.pathname.endsWith("/snapshot_locks")) { released = true; return Response.json({}); }
    if (url.pathname.endsWith("/projects") && (!init?.method || init.method === "GET")) return Response.json({ ...project, refresh_schedule: scenario === "manual" ? "manual" : "daily" });
    if (url.pathname.endsWith("/snapshots")) {
      if (!init?.method || init.method === "GET") { assert.equal(url.searchParams.get("status"), "eq.complete"); assert.ok(url.searchParams.has("taken_at")); return Response.json(scenario === "already-updated" ? { id: "existing" } : null); }
      if (body.status === "complete") published = true;
      return Response.json({ id: "snapshot" });
    }
    if (url.pathname.endsWith("/snapshot_runs")) {
      if (init?.method === "POST") { insertedKind = body.kind; return Response.json({ id: "run" }); }
      if (body.status === "complete") completedCredits = body.credits;
      if (body.status === "failed") { failedStatus = true; assert.equal(body.credits, 1); }
    }
    return Response.json({});
  });
  if (["busy", "manual", "already-updated"].includes(scenario)) {
    await assert.rejects(runSnapshot(project, undefined, { daily: true }), SnapshotSkipped);
    assert.equal(providerCalls, 0); assert.equal(insertedKind, ""); assert.equal(published, false);
  } else if (scenario === "failed") {
    await assert.rejects(runSnapshot(project, undefined, { daily: true }));
    assert.equal(failedStatus, true); assert.equal(published, false);
  } else {
    const result = await runSnapshot(project, undefined, { daily: true });
    assert.equal(result.id, "snapshot"); assert.equal(result.credits, 12);
    assert.equal(insertedKind, "daily"); assert.equal(completedCredits, 12); assert.equal(published, true);
  }
  assert.equal(released, scenario !== "busy");
});
test("dispatcher paginates daily projects and reports worker failures without hiding successes", async t => {
  env(); let pages = 0, workers = 0;
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.hostname === "fixture.supabase.co") {
      assert.equal(url.searchParams.get("refresh_schedule"), "eq.daily");
      pages++; if (pages === 2) assert.ok(url.searchParams.has("id"));
      return Response.json(pages === 1 ? Array.from({ length: 100 }, (_, i) => ({ id: `fixture-${i}` })) : []);
    }
    assert.equal(url.hostname, "holderhost-fixture.vercel.app");
    assert.equal(init?.redirect, "error");
    assert.equal(new Headers(init?.headers).get("authorization"), `Bearer ${process.env.CRON_SECRET}`);
    workers++; return workers === 1 ? Response.json({}, { status: 503 }) : Response.json({ status: "complete", credits: 12 });
  });
  const results = await dispatchDailySnapshots();
  assert.equal(pages, 2); assert.equal(workers, 100);
  assert.equal(results.filter(row => row.status === "failed").length, 1);
  assert.equal(results.filter(row => row.status === "complete").length, 99);
});
