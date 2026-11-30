import test from "node:test";
import assert from "node:assert/strict";
import { PublicKey } from "@solana/web3.js";
import { Rpc, snapshotToken, TOKEN, TOKEN_2022, BURN, csv } from "../src/lib/solana";
import { POOL_PROGRAMS, poolAuthorities } from "../src/lib/pool-programs";
import { formatAmount } from "../src/lib/format";
import { editExclusion } from "../src/lib/exclusion-edit";
const key = (i: number) => { const bytes = new Uint8Array(32); bytes[0] = i; bytes[31] = 1; return new PublicKey(bytes).toBase58(); };
const mint = key(1), wallet = key(2), team = key(3), pool = key(4), absent = key(5);
process.env.HELIUS_API_KEY = "fixture-only";
process.env.POOL_WALLETS = "";
for (const tokenProgram of [TOKEN, TOKEN_2022]) for (const [program, name] of Object.entries(POOL_PROGRAMS)) {
  test(`${name}: exclude by owner account program before aggregation (${tokenProgram})`, async () => {
    const rpc = new Rpc(async (_url, init) => {
      const request = JSON.parse(String(init?.body));
      if (request.method === "getAccountInfo") return Response.json({ result: { context: { slot: 100 }, value: { owner: tokenProgram, data: { parsed: { type: "mint", info: { decimals: 2 } } } } } });
      if (request.method === "getSlot") return Response.json({ result: 101 });
      if (request.method === "getMultipleAccounts") {
        assert.deepEqual(request.params[1].dataSlice, { offset: 0, length: 0 });
        return Response.json({ result: { value: request.params[0].map((owner: string) => owner === pool ? { owner: program } : null) } });
      }
      assert.equal(request.method, "getProgramAccountsV2");
      return Response.json({ result: { paginationKey: null, accounts: [[wallet, "100"], [wallet, "200"], [team, "500"], [pool, "1000"], [BURN[1], "2000"]].map(([owner, amount], i) => ({ pubkey: key(i + 10), account: { data: { parsed: { type: "account", info: { mint, owner, tokenAmount: { amount, decimals: 2 } } } } } })) } });
    });
    const snapshot = await snapshotToken(mint, { client: rpc, exclude: [team, absent], labels: { [team]: "Team" } });
    assert.equal(snapshot.totalCounted, "3.00");
    assert.deepEqual(snapshot.holders, [{ wallet, amount: "3.00", pct: 100, rank: 1 }]);
    assert.equal(snapshot.exclusions?.find(e => e.wallet === pool)?.label, "Pool");
    assert.match(snapshot.exclusions?.find(e => e.wallet === pool)?.reason || "", new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.equal(snapshot.exclusions?.find(e => e.wallet === team)?.label, "Team");
    assert.equal(snapshot.exclusions?.find(e => e.wallet === absent)?.amount, "0.00");
    assert.equal(csv(snapshot).split("\r\n").length, 2);
    assert.equal(JSON.parse(JSON.stringify(snapshot)).exclusions.length, 5);
  });
}
test("an incomplete program-owner lookup never produces a successful snapshot", async () => {
  const rpc = new Rpc(async (_url, init) => {
    const { method } = JSON.parse(String(init?.body));
    if (method === "getAccountInfo") return Response.json({ result: { context: { slot: 100 }, value: { owner: TOKEN, data: { parsed: { type: "mint", info: { decimals: 0 } } } } } });
    if (method === "getProgramAccountsV2") return Response.json({ result: { paginationKey: null, accounts: [{ pubkey: key(10), account: { data: { parsed: { type: "account", info: { mint, owner: wallet, tokenAmount: { amount: "1", decimals: 0 } } } } } }] } });
    return Response.json({ result: { value: [] } });
  });
  await assert.rejects(snapshotToken(mint, { client: rpc }), /Incomplete pool detection/);
});
test("system-owned pool authorities are identified by program derivation", async () => {
  const authorities = await poolAuthorities();
  assert.equal(authorities.get("HLnpSz9h2S4hiLQ43rnSD9XkcUThA7B8hQMKmDaiTLcC"), "cpamdpZCGKUy5JxQXB4dcpGPiikHawvSWAd6mEn1sGG");
  const rpc = new Rpc(async (_url, init) => {
    const { method, params } = JSON.parse(String(init?.body));
    if (method === "getAccountInfo") return Response.json({ result: { context: { slot: 100 }, value: { owner: TOKEN, data: { parsed: { type: "mint", info: { decimals: 0 } } } } } });
    if (method === "getSlot") return Response.json({ result: 101 });
    if (method === "getMultipleAccounts") return Response.json({ result: { value: params[0].map(() => ({ owner: BURN[0] })) } });
    return Response.json({ result: { paginationKey: null, accounts: [...authorities.keys(), wallet].map((owner, i) => ({ pubkey: key(i + 10), account: { data: { parsed: { type: "account", info: { mint, owner, tokenAmount: { amount: "10", decimals: 0 } } } } } })) } });
  });
  const snapshot = await snapshotToken(mint, { client: rpc });
  assert.equal(snapshot.holders.length, 1);
  assert.equal(snapshot.totalCounted, "10");
  for (const authority of authorities.keys()) assert.match(snapshot.exclusions?.find(e => e.wallet === authority)?.reason || "", /Program-derived pool authority/);
});
test("display formatting never rounds large balances through a JavaScript number", () => {
  assert.equal(formatAmount("999988685.330000"), "999,988,685.33");
  assert.equal(formatAmount("900719925474099312345.999"), "900,719,925,474,099,312,346");
  assert.equal(formatAmount("1000.000"), "1,000");
  assert.equal(formatAmount("0.001"), "0");
});
test("admin exclusion edits deduplicate rules and preserve other labels", () => {
  const project = { id: "fixture", slug: "fixture", name: "Fixture", type: "token" as const, address: mint, exclude_list: [team], exclusion_labels: { [team]: "Team" }, logo_url: null, eligibility_text: "Fixture" };
  const changed = editExclusion(project, { wallet, excluded: true, label: "Exchange" });
  assert.deepEqual(changed.exclude_list, [team, wallet]);
  assert.equal(changed.exclusion_labels[team], "Team");
  assert.equal(changed.exclusion_labels[wallet], "Exchange");
  assert.equal(editExclusion({ ...project, ...changed }, { wallet, excluded: false, label: "" }).exclude_list.length, 1);
  assert.throws(() => editExclusion(project, { wallet: BURN[1], excluded: false, label: "" }), /always excluded/);
});

for (const tokenProgram of [TOKEN, TOKEN_2022]) {
  test("resolve nested authorities and count a self-owned token account: " + tokenProgram, async () => {
    const self = "Bvj4gAfpvv7zRdF6mz7XXp2soTsGuvGrYXs1bzEYvmsn";
    const rpc = new Rpc(async (_url, init) => {
      const { method, params } = JSON.parse(String(init?.body));
      if (method === "getAccountInfo") return Response.json({result:{context:{slot:100},value:{owner:tokenProgram,data:{parsed:{type:"mint",info:{decimals:0}}}}}});
      if (method === "getSlot") return Response.json({result:101});
      if (method === "getMultipleAccounts") return Response.json({result:{value:params[0].map(() => ({owner:tokenProgram,data:{parsed:{type:"account",info:{owner:self}}}}))}});
      return Response.json({result:{paginationKey:null,accounts:[self,wallet].map((owner,i)=>({pubkey:key(20+i),account:{data:{parsed:{type:"account",info:{mint,owner,tokenAmount:{amount:"75",decimals:0}}}}}}))}});
    });
    const result = await snapshotToken(mint,{client:rpc});
    assert.deepEqual(result.holders.map(h=>[h.wallet,h.amount]),[[self,"150"]]);
    assert.ok(!result.exclusions?.some(e=>e.wallet===self || e.wallet===wallet));
  });
}
