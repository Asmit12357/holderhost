import Link from "next/link";
import { isAdmin } from "@/lib/auth";
import { checked, db } from "@/lib/db";
import { Login } from "../panel";
import { ReviewPayment } from "./review";
import { localDate } from "@/lib/time";
export const dynamic = "force-dynamic";
export const metadata = { title: "Payment review | Holderhost", robots: { index: false, follow: false } };
export default async function PaymentsAdmin() {
  if (!(await isAdmin())) return <Login />;
  let rows;
  try { rows = checked(await db().from("payments").select("id,project_name,contact,plan,mint_or_collection,tx_signature,status,created_at,verification_note,asset,usd_cents,sol_usd_price").order("created_at", { ascending: false }).limit(100)); }
  catch { return <div className="notice">Apply migration 006 and check Supabase configuration to review payments.</div>; }
  return <><h1>Payment review</h1><Link href="/admin">Back to projects</Link><p>Latest 100 submissions. Verified means the transfer matched; confirm the contact and project manually before setup. No action here creates a project or starts a snapshot.</p>{!rows?.length && <p>No payments submitted.</p>}{rows?.map(row => <section className="card" key={row.id}>
    <h2>{row.project_name}</h2><p>{row.contact} · {row.plan} · ${(row.usd_cents / 100).toFixed(2)} · {row.asset}</p><p>{localDate(row.created_at, "UTC")} UTC · <strong>{row.status}</strong></p><p>{row.verification_note}</p><p style={{ overflowWrap: "anywhere" }}>Project address: {row.mint_or_collection}</p><a href={`https://solscan.io/tx/${row.tx_signature}`} target="_blank" rel="noopener noreferrer">Inspect transaction on Solscan</a>{row.sol_usd_price && <p>Saved SOL price: ${row.sol_usd_price}</p>}<ReviewPayment id={row.id} />
  </section>)}</>;
}
