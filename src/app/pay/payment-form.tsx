"use client";
import { useState } from "react";
import type { PaymentQuote } from "@/lib/payment-verification";
import { USDC_MINT } from "@/lib/payment-verification";
import { decimal } from "@/lib/solana";
import { localDate } from "@/lib/time";
export function PaymentForm({ enabled }: { enabled: boolean }) {
  const [quote, setQuote] = useState<PaymentQuote | null>(null), [busy, setBusy] = useState(false), [message, setMessage] = useState(""), [done, setDone] = useState(false);
  async function send(form: HTMLFormElement, action: "quote" | "submit") {
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/payments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...Object.fromEntries(new FormData(form)), action, quote_id: quote?.id }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Please try again.");
      if (action === "quote") setQuote(result); else { setDone(true); setMessage(result.message); }
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not confirm submission. Please try again."); }
    finally { setBusy(false); }
  }
  return <form className="card" onSubmit={e => { e.preventDefault(); void send(e.currentTarget, "submit"); }}>
    <h2>Project details</h2><fieldset disabled={!enabled || busy || done} style={{ border: 0, padding: 0 }}>
      <label htmlFor="project_name">Project name</label><input id="project_name" name="project_name" required maxLength={100} />
      <label htmlFor="contact_platform">Contact platform</label><select id="contact_platform" name="contact_platform"><option>X</option><option>Telegram</option></select>
      <label htmlFor="contact">Your handle</label><input id="contact" name="contact" placeholder="@yourhandle" pattern="@?[A-Za-z0-9_]{1,32}" required maxLength={33} />
      <label htmlFor="mint_or_collection">Token mint or collection address</label><input id="mint_or_collection" name="mint_or_collection" required maxLength={44} />
      <label htmlFor="plan">Setup plan</label><select id="plan" name="plan" disabled={!!quote}><option value="founding">Founding — $30, testimonial agreed</option><option value="regular">Regular — $119</option></select>
      <label htmlFor="asset">Payment asset</label><select id="asset" name="asset" disabled={!!quote}><option>USDC</option><option>SOL</option></select>
      {!quote && <button type="button" onClick={e => { if (e.currentTarget.form?.reportValidity()) void send(e.currentTarget.form, "quote"); }}>Get payment amount</button>}
      {quote && <section className="notice"><strong>Send {decimal(BigInt(quote.expected_amount_raw), quote.asset === "USDC" ? 6 : 9)} {quote.asset}</strong><p>To: <code style={{ overflowWrap: "anywhere" }}>{quote.receiver}</code></p><p>Quote valid until {localDate(quote.expires_at)}. Submit your signature even if confirmation takes longer.</p>{quote.asset === "SOL" ? <p>Saved SOL price: ${quote.sol_usd_price}. A ±3% tolerance applies.</p> : <p style={{ overflowWrap: "anywhere" }}>Use exact USDC amount. Mainnet mint: <code>{USDC_MINT}</code>.</p>}<button type="button" onClick={() => setQuote(null)}>Change plan or get a new quote (only before paying)</button></section>}
      <label htmlFor="tx_signature">Transaction signature — after you pay</label><input id="tx_signature" name="tx_signature" required={!!quote} maxLength={88} disabled={!quote} />
      <button disabled={!quote}>Submit payment details</button>
    </fieldset><p role="status">{busy ? "Checking…" : message}</p>
  </form>;
}
