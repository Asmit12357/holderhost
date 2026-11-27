import test from "node:test";
import assert from "node:assert/strict";
import { runSnapshot } from "../src/lib/runs";
const wallet = "9999FVbjHioTcoJpoBiSjpxHW6xEn3witVuXKqBh2RFQ";
for (const failure of ["projects", "snapshot_runs"]) test(`published snapshot is not reported failed when ${failure} bookkeeping fails`, async (t) => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://fixture.supabase.co";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fixture-only";
  process.env.HELIUS_API_KEY = "fixture-only";
  let published = false, falselyFailed = false, released = false;
  const rpcResults = [100, { items: [] }, 101];
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.hostname === "mainnet.helius-rpc.com") return Response.json({ result: rpcResults.shift() });
    assert.equal(url.hostname, "fixture.supabase.co");
    const body = url.pathname.startsWith("/rest/") && typeof init?.body === "string" ? JSON.parse(init.body) : {};
    if (url.pathname.endsWith("/projects") && (!init?.method || init.method === "GET")) return Response.json({ id: "project", slug: "fixture", name: "Fixture", type: "nft", address: wallet, exclude_list: [], logo_url: null, eligibility_text: "Fixture" });
    if (url.pathname.includes("/rpc/")) return Response.json(true);
    if (url.pathname.endsWith("/snapshot_locks")) { released = true; return Response.json({}); }
    if (url.pathname.endsWith("/snapshots")) {
      if (body.status === "complete") published = true;
      return Response.json({ id: "snapshot" });
    }
    if (url.pathname.endsWith("/snapshot_runs") && init?.method === "POST") return Response.json({ id: "run" });
    if (published && (body.status === "failed" || body.last_error)) falselyFailed = true;
    if (published && url.pathname.endsWith(`/${failure}`)) return Response.json({ message: "bookkeeping unavailable" }, { status: 400 });
    return Response.json({});
  });
  const result = await runSnapshot({ id: "project", slug: "fixture", name: "Fixture", type: "nft", address: wallet, exclude_list: [], logo_url: null, eligibility_text: "Fixture" });
  assert.equal(result.id, "snapshot");
  assert.equal(published, true);
  assert.equal(falselyFailed, false);
  assert.equal(released, true);
  assert.match((result as { warning?: string }).warning || "", /published.*reconciliation/i);
});
