/* eslint-disable @next/next/no-img-element -- Locally generated public-address QR data URI. */
import QRCode from "qrcode";
import { receivingAddress } from "@/lib/payments";
import { WalletAddress } from "@/components/snapshot-display";
import { PaymentForm } from "./payment-form";
export const dynamic = "force-dynamic";
export const metadata = { title: "Setup & hosting | Holderhost" };
export default async function PayPage() {
  const receiver = receivingAddress();
  const qr = receiver ? await QRCode.toDataURL(receiver, { width: 220, margin: 2, errorCorrectionLevel: "M" }) : null;
  return <>
    <section className="hero"><div className="eyebrow">HOLDERHOST / SETUP & HOSTING</div><h1>Your holder page, hosted.</h1><p>Solana holder snapshots, exports, and a branded public checker.</p></section>
    <div className="grid">
      <section className="card"><h2>Founding setup</h2><div className="metric">$30</div><p>First 5 clients, in exchange for a testimonial. Availability is checked when you request a quote.</p></section>
      <section className="card"><h2>Regular setup</h2><div className="metric">$119</div><p>One-time setup, including your first month of hosting.</p></section>
      <section className="card"><h2>Monthly hosting</h2><div className="metric">$35</div><p>₹2,999/month. Both setup plans include month 1. Manual monthly billing starts from month 2.</p><p>Optional: prepay 10 months, get 12 ($350 / ₹29,990). Arrange this manually after setup. No recurring billing is enabled.</p></section>
    </div>
    <section className="notice"><strong>Read-only by design.</strong> This page never connects a wallet, asks you to sign, or moves funds. It never asks for a seed phrase or private key. Make any payment independently in your own wallet; submit only its public transaction signature here.</section>
    <section className="card"><h2>{receiver ? "Solana address (SOL or USDC on Solana only)" : "Payments open soon"}</h2>
      {receiver && qr ? <><p><strong>Send only SOL or USDC on the Solana network. Other networks or tokens will be lost.</strong></p><p>Request a quote below before paying. The initial payment covers the setup fee only, including month 1; amounts are quoted in USD.</p><p style={{ overflowWrap: "anywhere" }}><code>{receiver}</code></p><WalletAddress wallet={receiver} /><div><img src={qr} width={220} height={220} alt="QR code containing only the public Solana receiving address" /></div><small>The QR contains the receiving address only; choose the asset and quoted amount in your own wallet.</small></> : <p>Payment details will appear here when payments open.</p>}
    </section>
    <PaymentForm enabled={!!receiver} />
  </>;
}
