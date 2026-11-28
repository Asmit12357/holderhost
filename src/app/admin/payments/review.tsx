"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
export function ReviewPayment({ id }: { id: string }) {
  const [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  const router = useRouter();
  async function review(status: string) {
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "payment-review", id, status }) });
      const result = await response.json();
      setMessage(response.ok ? `Saved: ${result.status}.` : result.error); router.refresh();
    } catch { setMessage("Could not confirm the change. Refresh before retrying."); }
    finally { setBusy(false); }
  }
  return <><div className="row">{["verified", "rejected", "pending"].map(status => <button type="button" disabled={busy} key={status} onClick={() => void review(status)}>Mark {status}</button>)}</div><p role="status">{message}</p></>;
}
