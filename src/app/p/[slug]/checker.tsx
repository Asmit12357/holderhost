"use client";
import { useEffect, useState } from "react";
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
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setResult("");
        const wallet = new FormData(e.currentTarget).get("wallet");
        try {
          const response = await fetch(`/api/p/${slug}/check`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ wallet }),
          });
          const data = await response.json();
          setResult(
            response.ok
              ? (data.eligible
                  ? `Eligible in the stored snapshot. Counted balance: ${data.amount}.`
                  : `Not eligible in the stored snapshot: no counted balance.`) +
                  ` Snapshot: ${new Date(data.takenAt).toISOString()}`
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
        minLength={32}
        maxLength={44}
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
