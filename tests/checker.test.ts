import test from "node:test";
import assert from "node:assert/strict";
import { POST } from "../src/app/api/p/[slug]/check/route";
const wallet = "9999FVbjHioTcoJpoBiSjpxHW6xEn3witVuXKqBh2RFQ";
for (const outcome of ["holder", "absent", "excluded", "invalid", "empty", "evm"]) test(`checker uses stored snapshot only: ${outcome}`, async (t) => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://fixture.supabase.co";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fixture-only";
  let holderQueries = 0;
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    assert.equal(url.hostname, "fixture.supabase.co", "Visitor search must not call Helius");
    if (url.pathname.includes("/rpc/")) return Response.json(true);
    if (url.pathname.endsWith("/projects")) return Response.json({ id: "project" });
    if (url.pathname.endsWith("/snapshots")) return Response.json({ id: "snapshot", taken_at: "2026-01-01T00:00:00Z", exclusions: outcome === "excluded" ? [{ wallet, amount: "10", label: "Pool", reason: "fixture" }] : [] });
    if (url.pathname.endsWith("/holders")) { holderQueries++; assert.equal(url.searchParams.get("snapshot_id"), "eq.snapshot"); return Response.json(outcome === "holder" ? { amount: "123.45", rank: 7 } : null); }
    throw new Error("Unexpected query");
  });
  const response = await POST(new Request("https://holderhost.test/api/p/fixture/check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ wallet: outcome === "invalid" ? "abc" : outcome === "empty" ? "" : outcome === "evm" ? "0x" + "ab".repeat(20) : wallet }) }), { params: Promise.resolve({ slug: "fixture" }) });
  const body = await response.json();
  if (["invalid", "empty", "evm"].includes(outcome)) { assert.equal(response.status, 400); assert.equal(body.error, "That doesn't look like a Solana address."); }
  else {
    assert.equal(response.status, 200);
    assert.equal(body.eligible, outcome === "holder");
    if (outcome === "holder") { assert.equal(body.amount, "123.45"); assert.equal(body.rank, 7); }
    if (outcome === "excluded") { assert.equal(body.excluded, true); assert.equal(body.label, "Pool"); }
  }
  assert.equal(holderQueries, ["holder", "absent"].includes(outcome) ? 1 : 0);
});
