import "server-only";
import { address, decimal, Rpc } from "./solana";
import { db, checked } from "./db";
import { expectedRaw, verifyPayment, type PaymentQuote, type ParsedPaymentTransaction } from "./payment-verification";
export function receivingAddress() {
  if (!process.env.HOLDERHOST_PAY_ADDRESS?.trim()) return null;
  try { return address(process.env.HOLDERHOST_PAY_ADDRESS); } catch { return null; }
}
export async function createPaymentQuote(plan: string, asset: string) {
  const receiver = receivingAddress();
  if (!receiver) throw new Error("Payments open soon");
  if (plan !== "founding" && plan !== "regular") throw new Error("Choose a setup plan.");
  if (asset !== "USDC" && asset !== "SOL") throw new Error("Choose USDC or SOL.");
  let priceMicros: bigint | undefined, priceAt: string | null = null;
  if (asset === "SOL") {
    try {
      const response = await fetch("https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd&include_last_updated_at=true", { cache: "no-store", signal: AbortSignal.timeout(10000), redirect: "error" });
      if (!response.ok) throw new Error();
      const { solana } = await response.json();
      const age = Date.now() - solana.last_updated_at * 1000;
      if (!Number.isFinite(solana.usd) || solana.usd <= 0 || !Number.isFinite(age) || age < -60000 || age > 300000) throw new Error();
      const micros = Math.round(solana.usd * 1000000);
      if (!Number.isSafeInteger(micros) || micros <= 0) throw new Error();
      priceMicros = BigInt(micros); priceAt = new Date(solana.last_updated_at * 1000).toISOString();
    } catch { throw new Error("A fresh SOL price is unavailable. Choose USDC or try later."); }
  }
  const cents = plan === "founding" ? 3000 : 11900;
  const { data, error } = await db().rpc("reserve_payment_quote", {
    p_plan: plan, p_asset: asset, p_receiver: receiver, p_usd_cents: cents,
    p_expected: expectedRaw(cents, asset, priceMicros), p_sol_price: priceMicros ? decimal(priceMicros, 6) : null, p_price_at: priceAt,
  }).single();
  if (error || !data) throw new Error("Could not reserve this plan. Founding places may be reserved; choose regular setup or try later.");
  return data as PaymentQuote;
}
export async function checkStoredPayment(id: string, quote: PaymentQuote, signature: string) {
  let verification = { verified: false, reason: "Provider unavailable; manual review required." };
  try {
    const tx = await new Rpc().call<ParsedPaymentTransaction | null>("getTransaction", [signature, { encoding: "jsonParsed", commitment: "finalized", maxSupportedTransactionVersion: 0 }]);
    verification = quote.receiver === receivingAddress()
      ? verifyPayment(tx, quote, signature)
      : { verified: false, reason: "The receiving address has changed. Manual review required." };
  } catch { /* Save the submission even when provider verification is unavailable. */ }
  checked(await db().from("payments").update({ status: verification.verified ? "verified" : "pending", verification_note: verification.reason }).eq("id", id).eq("status", "pending"));
}
