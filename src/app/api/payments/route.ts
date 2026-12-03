import { sameOrigin } from "@/lib/auth";
import { limit, clientKey, readJson, RateLimitError } from "@/lib/limits";
import { address } from "@/lib/solana";
import { db, checked } from "@/lib/db";
import { createPaymentQuote, checkStoredPayment, receivingAddress } from "@/lib/payments";
import { validSignature, type PaymentQuote } from "@/lib/payment-verification";
export const runtime = "nodejs";
export const maxDuration = 300;
export async function POST(req: Request) {
  try {
    sameOrigin(req);
    if (!receivingAddress()) return Response.json({ error: "Payments open soon" }, { status: 503 });
    await limit(`payments:${clientKey(req)}`, 6, 3600);
    await limit("payments:global", 60, 3600);
    const input = await readJson(req);
    if (input.action === "quote") return Response.json(await createPaymentQuote(input.plan, input.asset), { headers: { "Cache-Control": "no-store" } });
    if (input.action !== "submit") throw new Error("Unknown action.");
    const name = String(input.project_name || "").trim(), contact = String(input.contact || "").trim();
    const mint = address(String(input.mint_or_collection || ""));
    const signature = String(input.tx_signature || "").trim();
    if (!name || name.length > 100 || !/^(?:@)?[A-Za-z0-9_]{1,32}$/.test(contact) || !["X", "Telegram"].includes(input.contact_platform)) throw new Error("Enter a project name and an X or Telegram handle.");
    if (!validSignature(signature)) throw new Error("Enter a valid Solana transaction signature.");
    if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(String(input.quote_id))) throw new Error("Get a payment quote first.");
    const quote = checked(await db().from("payment_quotes").select("*").eq("id", input.quote_id).single()) as PaymentQuote;
    const { data, error } = await db().from("payments").insert({
      quote_id: quote.id, project_name: name, contact: `${input.contact_platform}: ${contact}`, plan: quote.plan,
      mint_or_collection: mint, tx_signature: signature, status: "pending", receiver: quote.receiver,
      asset: quote.asset, usd_cents: quote.usd_cents, expected_amount_raw: quote.expected_amount_raw,
      sol_usd_price: quote.sol_usd_price, price_at: quote.price_at, quoted_at: quote.created_at, quote_expires_at: quote.expires_at,
    }).select("id").single();
    if (error?.code === "23505") throw new Error("This quote or transaction has already been submitted. Please wait for manual confirmation.");
    if (error || !data) throw new Error("Submission could not be saved. Please try again.");
    // A saved pending submission survives provider timeouts and interrupted verification.
    try { await checkStoredPayment(data.id, quote, signature); } catch { console.error("payment_verification_pending", data.id); }
    return Response.json({ message: "Thanks. I'll confirm and set up your page within 24 hours." }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Submission failed." }, { status: error instanceof RateLimitError ? 429 : 400 });
  }
}
