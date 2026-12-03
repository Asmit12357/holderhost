// Synthetic transport fixtures test behavior only; these are never presented as mainnet results.
import test from "node:test";
import assert from "node:assert/strict";
import {
  Rpc,
  aggregate,
  decimal,
  address,
  snapshotToken,
  snapshotNft,
  TOKEN,
  TOKEN_2022,
  BURN,
} from "../src/lib/solana";
const mint = "9999FVbjHioTcoJpoBiSjpxHW6xEn3witVuXKqBh2RFQ",
  collection = "3saAedkM9o5g1u5DCqsuMZuC4GRqPB4TuMkvSsSVvGQ3";
process.env.HELIUS_API_KEY = "unit-test-only";
function fixture(results: unknown[]) {
  const requests: { method: string; params: unknown }[] = [];
  const rpc = new Rpc(async (_url, init) => {
    const request = JSON.parse(String(init?.body));
    requests.push(request);
    if (request.method === "getMultipleAccounts") return Response.json({ result: { value: request.params[0].map(() => null) } });
    assert.ok(results.length, "Unexpected additional RPC call");
    return Response.json({ result: results.shift() });
  });
  return { rpc, requests };
}
test("exact decimals and aggregation above Number.MAX_SAFE_INTEGER", () => {
  assert.equal(decimal(900719925474099312345n, 9), "900719925474.099312345");
  const result = aggregate(
    new Map([
      [mint, 3n],
      [collection, 1n],
    ]),
    2,
  );
  assert.equal(result.totalCounted, "0.04");
  assert.equal(result.holders[0].pct, 75);
  assert.equal(result.holders[0].rank, 1);
  assert.deepEqual(aggregate(new Map(), 0), { holders: [], totalCounted: "0" });
});
test("address validation accepts public keys and rejects invalid input", () => {
  assert.equal(address(mint), mint);
  assert.throws(() => address("not a public key"));
});
for (const program of [TOKEN, TOKEN_2022])
  test(`pagination and owner aggregation for ${program}`, async () => {
    const account = (pubkey: string, owner: string, amount: string) => ({
      pubkey,
      account: {
        data: {
          parsed: {
            type: "account",
            info: { mint, owner, tokenAmount: { amount, decimals: 2 } },
          },
        },
      },
    });
    const { rpc, requests } = fixture([
      {
        context: { slot: 100 },
        value: {
          owner: program,
          data: { parsed: { type: "mint", info: { decimals: 2 } } },
        },
      },
      {
        accounts: [
          account("a", collection, "125"),
          account("burn", BURN[0], "900"),
        ],
        paginationKey: "next",
      },
      {
        accounts: [
          account("a", collection, "125"),
          account("b", collection, "75"),
          account("pool", mint, "700"),
        ],
        paginationKey: null,
      },
      110,
    ]);
    const result = await snapshotToken(mint, { client: rpc, pools: [mint] });
    assert.equal(result.holders.length, 1);
    assert.equal(result.holders[0].amount, "2.00");
    assert.equal(result.credits, 5);
    assert.equal(result.slot, 100);
    assert.equal(result.endSlot, 110);
    assert.equal(requests[2].method, "getProgramAccountsV2");
    const params = requests[1].params as [string, { filters: unknown[] }];
    assert.equal(params[1].filters.length, program === TOKEN ? 2 : 1);
  });
test("NFT pagination deduplicates assets and removes burns and exclusions", async () => {
  const asset = (id: string, owner: string, burnt = false) => ({
    id,
    ownership: { owner },
    burnt,
    content: {
      metadata: {
        attributes: [{ trait_type: "Test trait", value: "fixture" }],
      },
    },
  });
  const a = asset("a", mint);
  const { rpc } = fixture([
    100,
    {
      items: [
        a,
        asset("burn", BURN[0]),
        asset("excluded", collection),
        asset("burnt", mint, true),
      ],
    },
    { items: [a, asset("b", mint)] },
    { items: [] },
    110,
  ]);
  const result = await snapshotNft(collection, {
    client: rpc,
    exclude: [collection],
  });
  assert.equal(result.totalCounted, "2");
  assert.equal(result.holders.length, 1);
  assert.equal(result.rarity[0].frequency, 100);
  assert.equal(result.traitCoverage, 2);
});
test("repeated cursors fail instead of publishing a partial token snapshot", async () => {
  const { rpc } = fixture([
    {
      context: { slot: 100 },
      value: {
        owner: TOKEN,
        data: { parsed: { type: "mint", info: { decimals: 0 } } },
      },
    },
    { accounts: [], paginationKey: "same" },
    { accounts: [], paginationKey: "same" },
  ]);
  await assert.rejects(snapshotToken(mint, { client: rpc }), /repeated/);
});
test("429 retries honor backoff and count attempted credits", async () => {
  let calls = 0;
  const waits: number[] = [];
  const rpc = new Rpc(
    async () =>
      ++calls === 1
        ? new Response("", { status: 429, headers: { "retry-after": "1" } })
        : Response.json({ result: 100 }),
    async (ms) => {
      waits.push(ms);
    },
  );
  assert.equal(await rpc.call("getSlot", []), 100);
  assert.equal(rpc.credits, 2);
  assert.ok(waits[0] >= 1000);
});
test("retry limit stops repeated outages", async () => {
  const rpc = new Rpc(
    async () => new Response("", { status: 503 }),
    async () => {},
  );
  await assert.rejects(rpc.call("getSlot", []), /unavailable/);
  assert.equal(rpc.requests, 5);
});
test("write methods are refused before making a network request", async () => {
  const rpc = new Rpc(async () => {
    throw new Error("Must not call network");
  });
  await assert.rejects(rpc.call("sendTransaction", []), /Read-only/);
  await assert.rejects(rpc.call("requestAirdrop", []), /Read-only/);
});
test("malformed mint is rejected", async () => {
  const { rpc } = fixture([{ context: { slot: 100 }, value: null }]);
  await assert.rejects(snapshotToken(mint, { client: rpc }), /not an SPL/);
});

test("RPC retries stop when the snapshot deadline expires", async (t) => {
  let now = 0;
  t.mock.method(Date, "now", () => now);
  let calls = 0;
  const rpc = new Rpc(async () => {
    calls++;
    return new Response("", { status: 429 });
  }, async () => { now = 210001; });
  await assert.rejects(rpc.call("getSlot", []), /time budget/);
  assert.equal(calls, 1);
  assert.equal(rpc.credits, 1);
});

test("invalid NFT metadata does not crash scans or inflate trait coverage", async () => {
  const { rpc } = fixture([100, { items: [
    { id: "valid", ownership: { owner: mint }, content: { metadata: { attributes: [null, { trait_type: "Color", value: "Blue" }] } } },
    { id: "invalid", ownership: { owner: mint }, content: { metadata: { attributes: [{ trait_type: 42, value: {} }] } } },
    { id: "wrong-shape", ownership: { owner: mint }, content: { metadata: { attributes: "not an array" } } },
  ] }, { items: [] }, 110]);
  const result = await snapshotNft(collection, { client: rpc });
  assert.equal(result.nftCount, 3);
  assert.equal(result.holders[0].amount, "3");
  assert.equal(result.traitCoverage, 1);
  assert.deepEqual(result.rarity, [{ trait: "Color", value: "Blue", count: 1, frequency: 100, rarity: 1 }]);
});

test("RPC decode errors never expose provider response contents", async () => {
  for (const response of [
    new Response("private-provider-marker is not JSON"),
    new Response(new ReadableStream({ start(controller) { controller.error(new Error("private-provider-marker body stream failed")); } })),
  ]) {
    const rpc = new Rpc(async () => response);
    await assert.rejects(rpc.call("getSlot", []), (error: Error) => {
      assert.equal(error.message, "Helius returned an unreadable response. Please retry later.");
      return true;
    });
  }
});

test("RPC error codes cannot disclose arbitrary provider text", async () => {
  const rpc = new Rpc(async () => Response.json({ error: { code: "private-provider-marker", message: "private-provider-marker" } }));
  await assert.rejects(rpc.call("getSlot", []), (error: Error) => {
    assert.equal(error.message, "Helius RPC failed (code unknown).");
    return true;
  });
});

test("malformed raw token balances fail instead of publishing incorrect totals", async () => {
  for (const amount of [9007199254740992, "-1", "", "0x10", "18446744073709551616"]) {
    const { rpc } = fixture([
      { context: { slot: 100 }, value: { owner: TOKEN_2022, data: { parsed: { type: "mint", info: { decimals: 9 } } } } },
      { accounts: [{ pubkey: "account", account: { data: { parsed: { type: "account", info: { mint, owner: collection, tokenAmount: { amount, decimals: 9 } } } } } }], paginationKey: null },
      110,
    ]);
    await assert.rejects(snapshotToken(mint, { client: rpc }), /Invalid raw token amount/);
  }
});

test("missing record identifiers cannot silently collapse holder data", async () => {
  const nft = fixture([100, { items: [
    { ownership: { owner: mint } }, { ownership: { owner: collection } },
  ] }, { items: [] }, 110]);
  await assert.rejects(snapshotNft(collection, { client: nft.rpc }), /identifier/);
  const token = fixture([
    { context: { slot: 100 }, value: { owner: TOKEN, data: { parsed: { type: "mint", info: { decimals: 0 } } } } },
    { accounts: [mint, collection].map(owner => ({ account: { data: { parsed: { type: "account", info: { mint, owner, tokenAmount: { amount: "1", decimals: 0 } } } } } })), paginationKey: null }, 110,
  ]);
  await assert.rejects(snapshotToken(mint, { client: token.rpc }), /identifier/);
});

test("metadata hydration stops launching work after the snapshot deadline", async (t) => {
  let now = 0, calls = 0;
  t.mock.method(Date, "now", () => now);
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    now += 50000;
    return Response.json({ attributes: [{ trait_type: "Color", value: "Blue" }] });
  });
  const { rpc } = fixture([100, { items: Array.from({ length: 1000 }, (_, i) => ({
    id: `asset-${i}`, ownership: { owner: mint }, content: { json_uri: `https://arweave.net/fixture-${i}` },
  })) }]);
  await assert.rejects(snapshotNft(collection, { client: rpc }), /time budget/);
  assert.ok(calls <= 5, `Started ${calls} metadata requests despite the deadline`);
});

test("a malformed token page cannot end a snapshot successfully", async () => {
  const mintInfo = {
    context: { slot: 100 },
    value: { owner: TOKEN_2022, data: { parsed: { type: "mint", info: { decimals: 0 } } } },
  };
  for (const cursor of [undefined, "", false, 0, {}, "   "]) {
    const { rpc } = fixture([
      mintInfo,
      { accounts: [], paginationKey: "more" },
      { accounts: [], paginationKey: cursor },
      110,
    ]);
    await assert.rejects(snapshotToken(mint, { client: rpc }), /invalid pagination cursor/i);
  }
});
