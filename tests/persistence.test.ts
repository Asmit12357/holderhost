import test from "node:test";
import assert from "node:assert/strict";
import { persist } from "../src/lib/snapshots";
import { Rpc } from "../src/lib/solana";
const wallet = "9999FVbjHioTcoJpoBiSjpxHW6xEn3witVuXKqBh2RFQ";
const project = { id: "project", slug: "fixture", name: "Fixture", type: "nft" as const, address: wallet, exclude_list: [], logo_url: null, eligibility_text: "Fixture" };
for (const cleanupFails of [false, true]) test(`lost publication response preserves complete exports (cleanup unavailable: ${cleanupFails})`, async (t) => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://fixture.supabase.co";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fixture-only";
  process.env.HELIUS_API_KEY = "fixture-only";
  let status = "building", removed = false;
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    assert.equal(url.hostname, "fixture.supabase.co");
    const body = url.pathname.startsWith("/rest/") && typeof init?.body === "string" ? JSON.parse(init.body) : {};
    if (url.pathname === "/rest/v1/snapshots") {
      if (init?.method === "POST") return Response.json({ id: "snapshot" });
      if (body.status === "complete") { status = "complete"; return Response.json({ message: "response lost" }, { status: 503 }); }
      if (body.status === "failed") {
        if (cleanupFails) return Response.json({ message: "offline" }, { status: 503 });
        if (url.searchParams.get("status") === "eq.building" && status !== "building") return Response.json([]);
        status = "failed";
        return Response.json([{ id: "snapshot" }]);
      }
    }
    if (init?.method === "DELETE") { removed = true; return Response.json([]); }
    return Response.json({});
  });
  const results = [100, { items: [] }, 101];
  const rpc = new Rpc(async () => Response.json({ result: results.shift() }));
  await assert.rejects(persist(project, rpc), /Database operation failed/);
  assert.equal(status, "complete");
  assert.equal(removed, false);
});
