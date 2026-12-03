import test from "node:test";
import assert from "node:assert/strict";
import { expectedRaw, validSignature, verifyPayment, USDC_MINT, type PaymentQuote, type ParsedPaymentTransaction } from "../src/lib/payment-verification";
import { createPaymentQuote, receivingAddress, checkStoredPayment } from "../src/lib/payments";
import { POST } from "../src/app/api/payments/route";
const signature = "1".repeat(64), receiver = "FGHuJXViZP7PR5qNUSx3DxJMeKogrYDxq1gnJ4jbW62H";
const quote: PaymentQuote = { id: "fixture", plan: "founding", asset: "SOL", receiver, usd_cents: 3000, expected_amount_raw: "200000000", sol_usd_price: "150.000000", price_at: "2026-11-28T00:00:00Z", created_at: "2026-11-28T00:00:00Z", expires_at: "2026-11-28T00:30:00Z" };
function sol(amount = 200000000): ParsedPaymentTransaction {
  return { blockTime: Date.parse("2026-11-28T00:10:00Z") / 1000, transaction: { signatures: [signature], message: { accountKeys: [{ pubkey: "payer", signer: true }, { pubkey: receiver, signer: false }], instructions: [{ programId: "11111111111111111111111111111111", parsed: { type: "transfer", info: { destination: receiver, source: "payer", lamports: amount } } }] } }, meta: { err: null, preBalances: [1000000000, 0], postBalances: [1000000000 - amount - 5000, amount], preTokenBalances: [], postTokenBalances: [] } };
}
function usdc(amount = "30000000"): ParsedPaymentTransaction {
  const tx = sol();
  tx.transaction.message.accountKeys.push({ pubkey: "recipient-ata", signer: false });
  tx.transaction.message.instructions = [];
  tx.meta!.postTokenBalances = [{ accountIndex: 2, mint: USDC_MINT, owner: receiver, uiTokenAmount: { amount, decimals: 6 } }];
  tx.meta!.innerInstructions = [{ instructions: [{ programId: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", parsed: { type: "transferChecked", info: { destination: "recipient-ata", source: "payer-ata", mint: USDC_MINT, tokenAmount: { amount, decimals: 6 } } } }] }];
  return tx;
}
const usdcQuote = { ...quote, asset: "USDC" as const, expected_amount_raw: "30000000", sol_usd_price: null, price_at: null };
test("payment arithmetic uses integer amounts and signatures decode to 64 bytes", () => {
  assert.equal(expectedRaw(3000, "USDC"), "30000000");
  assert.equal(expectedRaw(11900, "SOL", 150000000n), "793333334");
  assert.equal(validSignature(signature), true);
  assert.equal(validSignature("z".repeat(88)), false);
  assert.equal(validSignature("0".repeat(64)), false);
});
test("SOL accepts exact and inclusive 3% boundaries, rejects under/overpayment", () => {
  for (const value of [194000000, 200000000, 206000000]) assert.equal(verifyPayment(sol(value), quote, signature).verified, true);
  for (const value of [193999999, 206000001]) assert.equal(verifyPayment(sol(value), quote, signature).verified, false);
});
test("USDC accepts exact inner transfer to newly created recipient ATA only", () => {
  assert.equal(verifyPayment(usdc(), usdcQuote, signature).verified, true);
  for (const value of ["29999999", "30000001"]) assert.equal(verifyPayment(usdc(value), usdcQuote, signature).verified, false);
});
for (const scenario of ["failed", "old", "late", "wrong-signature", "wrong-recipient", "wrong-mint", "wrong-decimals", "wrong-program", "no-transfer", "changed-owner", "missing-balances", "outgoing"]) test(`payment stays pending: ${scenario}`, () => {
  const tx = usdc();
  if (scenario === "failed") tx.meta!.err = { InstructionError: [] };
  if (scenario === "old") tx.blockTime = Date.parse(quote.created_at) / 1000 - 61;
  if (scenario === "late") tx.blockTime = Date.parse(quote.expires_at) / 1000 + 1;
  if (scenario === "wrong-signature") tx.transaction.signatures[0] = "different";
  if (scenario === "wrong-recipient") tx.meta!.postTokenBalances![0].owner = "someone-else";
  if (scenario === "wrong-mint") tx.meta!.postTokenBalances![0].mint = "fake-usdc";
  if (scenario === "wrong-decimals") tx.meta!.postTokenBalances![0].uiTokenAmount.decimals = 9;
  if (scenario === "wrong-program") tx.meta!.innerInstructions![0].instructions[0].programId = "spoof";
  if (scenario === "no-transfer") tx.meta!.innerInstructions = [];
  if (scenario === "changed-owner") tx.meta!.preTokenBalances = [{ ...tx.meta!.postTokenBalances![0], owner: "different", uiTokenAmount: { amount: "0", decimals: 6 } }];
  if (scenario === "missing-balances") delete tx.meta!.preTokenBalances;
  if (scenario === "outgoing") tx.meta!.postTokenBalances![0].uiTokenAmount.amount = "29000000";
  assert.equal(verifyPayment(tx, usdcQuote, signature).verified, false);
});
test("SOL self-payment, unsafe balances, and null transactions remain pending", () => {
  const tx = sol(); tx.transaction.message.accountKeys[1].signer = true;
  assert.equal(verifyPayment(tx, quote, signature).verified, false);
  tx.transaction.message.accountKeys[1].signer = false; tx.meta!.preBalances[1] = Number.MAX_SAFE_INTEGER + 1;
  assert.equal(verifyPayment(tx, quote, signature).verified, false);
  assert.equal(verifyPayment(null, quote, signature).verified, false);
});
test("missing payment address disables quotes and makes no network requests", async t => {
  delete process.env.HOLDERHOST_PAY_ADDRESS;
  t.mock.method(globalThis, "fetch", async () => { throw new Error("Network must not run"); });
  assert.equal(receivingAddress(), null);
  await assert.rejects(createPaymentQuote("regular", "USDC"), /Payments open soon/);
  const response = await POST(new Request("https://fixture.test/api/payments", { method: "POST", headers: { host: "fixture.test", origin: "https://fixture.test" }, body: JSON.stringify({ action: "quote", plan: "regular", asset: "USDC" }) }));
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error, "Payments open soon");
});
test("SOL quotes reject stale prices and save fresh price snapshots", async t => {
  process.env.HOLDERHOST_PAY_ADDRESS = receiver;
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://fixture.supabase.co"; process.env.SUPABASE_SERVICE_ROLE_KEY = "fixture";
  let stale = true;
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).includes("coingecko")) return Response.json({ solana: { usd: 150, last_updated_at: Math.floor(Date.now() / 1000) - (stale ? 600 : 10) } });
    const data = JSON.parse(String(init?.body)); assert.equal(data.p_sol_price, "150.000000"); assert.equal(data.p_expected, "200000000"); assert.ok(data.p_price_at); return Response.json(quote);
  });
  await assert.rejects(createPaymentQuote("founding", "SOL"), /fresh SOL price/); stale = false;
  assert.equal((await createPaymentQuote("founding", "SOL")).expected_amount_raw, "200000000");
});
test("verification fetch uses finalized commitment and preserves pending on RPC failure", async t => {
  process.env.HELIUS_API_KEY = "fixture"; process.env.NEXT_PUBLIC_SUPABASE_URL = "https://fixture.supabase.co"; process.env.SUPABASE_SERVICE_ROLE_KEY = "fixture";
  let fail = false, status = "";
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const data = JSON.parse(String(init?.body));
    if (String(input).includes("helius")) { assert.equal(data.method, "getTransaction"); assert.equal(data.params[1].commitment, "finalized"); return Response.json(fail ? { error: { code: -1 } } : { result: sol() }); }
    status = data.status; return Response.json({});
  });
  await checkStoredPayment("fixture", quote, signature); assert.equal(status, "verified");
  fail = true; await checkStoredPayment("fixture", quote, signature); assert.equal(status, "pending");
});
test("a finalized SOL transfer to another address stays pending", () => {
  const tx = sol();
  const other = "11111111111111111111111111111112";
  tx.transaction.message.accountKeys[1].pubkey = other;
  tx.transaction.message.instructions[0].parsed!.info!.destination = other;
  assert.equal(verifyPayment(tx, quote, signature).verified, false);
});
