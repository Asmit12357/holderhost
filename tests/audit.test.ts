import test from "node:test";
import assert from "node:assert/strict";
import { PublicKey } from "@solana/web3.js";
import { Rpc, snapshotToken, snapshotNft, csv, TOKEN_2022 } from "../src/lib/solana";
import { readJson, limit } from "../src/lib/limits";
import { validPassword, session } from "../src/lib/auth";
const key = (i: number) => { const b = Buffer.alloc(32); b.writeUInt32LE(i); b[31] = 1; return new PublicKey(b).toBase58(); };
const mint = key(1), owner = key(2);
process.env.HELIUS_API_KEY = "audit-fixture-only";
function rpcFor(results: unknown[]) {
  return new Rpc(async (_url, init) => { const req = JSON.parse(String(init?.body)); if (req.method === "getMultipleAccounts") return Response.json({ result: { value: req.params[0].map(() => null) } }); assert.ok(results.length); return Response.json({ result: results.shift() }); });
}
test("compressed NFT ownership uses owner, not delegate or shared Merkle tree", async () => {
  const asset = (id: string, wallet: string) => ({ id, ownership: { owner: wallet, delegate: key(9), delegated: true }, compression: { compressed: true, tree: key(10) }, grouping: [{ group_key: "collection", group_value: mint }] });
  const result = await snapshotNft(mint, { client: rpcFor([100, { items: [asset(key(20), owner), asset(key(21), owner), asset(key(22), key(3))] }, { items: [] }, 101]) });
  assert.equal(result.nftCount, 3);
  assert.equal(result.holders.length, 2);
  assert.equal(result.holders[0].wallet, owner);
  assert.equal(result.holders[0].amount, "2");
});
test("Token-2022 frozen accounts and extensions retain exact public base amounts", async () => {
  const result = await snapshotToken(mint, { client: rpcFor([
    { context: { slot: 100 }, value: { owner: TOKEN_2022, data: { parsed: { type: "mint", info: { decimals: 9 } } } } },
    { accounts: [], paginationKey: "filtered-page" },
    { accounts: [{ pubkey: key(4), account: { data: { parsed: { type: "account", info: { mint, owner, state: "frozen", extensions: [{ extension: "transferFeeAmount", state: { withheldAmount: "17" } }], tokenAmount: { amount: "18446744073709551615", decimals: 9, uiAmount: null } } } } } }], paginationKey: null }, 101,
  ]) });
  assert.equal(result.holders[0].amount, "18446744073.709551615");
  assert.equal(result.holders[0].pct, 100);
  assert.equal(JSON.parse(JSON.stringify(result)).totalCounted, result.holders[0].amount);
  assert.equal(csv(result), `wallet,amount,pct,rank\r\n${owner},18446744073.709551615,100,1`);
});
test("20,000 token accounts paginate and export without loss", async (t) => {
  let page = 0;
  const start = performance.now(), before = process.memoryUsage().heapUsed;
  const rpc = new Rpc(async (_url, init) => {
    const request = JSON.parse(String(init?.body));
    if (request.method === "getAccountInfo") return Response.json({ result: { context: { slot: 100 }, value: { owner: TOKEN_2022, data: { parsed: { type: "mint", info: { decimals: 0 } } } } } });
    if (request.method === "getSlot") return Response.json({ result: 101 });
    if (request.method === "getMultipleAccounts") return Response.json({ result: { value: request.params[0].map(() => null) } });
    assert.equal(request.method, "getProgramAccountsV2");
    assert.equal(request.params[1].paginationKey, page ? `page-${page}` : undefined);
    const offset = page++ * 1000;
    return Response.json({ result: { accounts: Array.from({ length: 1000 }, (_, i) => ({ pubkey: key(offset + i + 100), account: { data: { parsed: { type: "account", info: { mint, owner: key(offset + i + 30000), tokenAmount: { amount: "1", decimals: 0 } } } } } })), paginationKey: page < 20 ? `page-${page}` : null } });
  });
  const result = await snapshotToken(mint, { client: rpc });
  assert.equal(result.holders.length, 20000);
  assert.equal(result.totalCounted, "20000");
  assert.equal(new Set(result.holders.map(h => h.wallet)).size, 20000);
  assert.equal(csv(result).split("\r\n").length, 20001);
  assert.equal(result.holders.at(-1)?.rank, 20000);
  assert.equal(result.requests, 222);
  t.diagnostic(`Synthetic scan: ${Math.round(performance.now() - start)} ms; heap delta ${Math.round((process.memoryUsage().heapUsed - before) / 1048576)} MiB (not peak memory)`);
});
test("bounded JSON input rejects oversized streamed requests and nonobjects", async () => {
  for (const body of ["[]", "null", JSON.stringify({ wallet: "x".repeat(16000) })]) {
    await assert.rejects(readJson(new Request("https://fixture.test", { method: "POST", body })));
  }
  assert.deepEqual(await readJson(new Request("https://fixture.test", { method: "POST", body: '{"wallet":"public"}' })), { wallet: "public" });
});
test("rate limits fail closed when database is unavailable", async (t) => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://fixture.supabase.co";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fixture-only";
  t.mock.method(globalThis, "fetch", async () => Response.json({ message: "offline" }, { status: 503 }));
  await assert.rejects(limit("fixture", 1, 60), /Database operation failed/);
});
test("password checking rejects wrong secrets and rotation changes session signatures", () => {
  process.env.ADMIN_PASSWORD = "first-fixture-password";
  assert.equal(validPassword("wrong"), false);
  assert.equal(validPassword("first-fixture-password"), true);
  const old = session();
  process.env.ADMIN_PASSWORD = "second-fixture-password";
  assert.notEqual(session().split(".")[1], old.split(".")[1]);
});
