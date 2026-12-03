"use client";
import { useEffect, useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { formatAmount } from "@/lib/format";
import { useRouter } from "next/navigation";
export function Refresh() {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => router.refresh(), 60000);
    return () => clearInterval(id);
  }, [router]);
  return null;
}
export function Checker({ slug, ready }: { slug: string; ready: boolean }) {
  const [busy, setBusy] = useState(false),
    [result, setResult] = useState("");
  return (
    <form noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setResult("");
        const wallet = String(new FormData(e.currentTarget).get("wallet") || "").trim();
        try {
          if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(wallet)) throw new Error();
          new PublicKey(wallet);
        } catch { setResult("That doesn't look like a Solana address."); setBusy(false); return; }
        try {
          const response = await fetch(`/api/p/${slug}/check`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ wallet }),
          });
          const data = await response.json();
          setResult(
            response.ok
              ? data.excluded ? `Excluded address (${data.label})` : data.eligible
                ? `In the snapshot: ${formatAmount(data.amount)} (rank #${data.rank})`
                : "Not in the snapshot"
              : data.error,
          );
        } catch {
          setResult(
            "The checker is temporarily unavailable. Please try again.",
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      <label htmlFor="wallet">Public Solana address</label>
      <input
        id="wallet"
        name="wallet"
        autoComplete="off"
        spellCheck={false}
        maxLength={100}
        placeholder="Paste a public address"
        required
        disabled={!ready}
      />
      <button disabled={busy || !ready}>
        {busy ? "Checking snapshot…" : "Check eligibility"}
      </button>
      <p role="status" aria-live="polite">
        {result}
      </p>
      <small>
        This checks the stored snapshot. Your address is not sent to Helius.
      </small>
    </form>
  );
}
