import type { Holder } from "@/lib/solana";
import Link from "next/link";
import { isAdmin } from "@/lib/auth";
import { projects, latest, db, checked } from "@/lib/db";
import { Login, ProjectForm, RunSnapshot, Logout, ExclusionEditor, RefreshSchedule } from "./panel";
export const dynamic = "force-dynamic";
export default async function Admin() {
  let authenticated = false;
  try {
    authenticated = await isAdmin();
  } catch {
    return (
      <div className="notice">
        Configure an ADMIN_PASSWORD of at least 16 characters.
      </div>
    );
  }
  if (!authenticated)
    return (
      <>
        <h1>Project studio.</h1>
        <p>Configure your community. Publish a clearer view.</p>
        <Login />
      </>
    );
  let rows;
  try {
    rows = await Promise.all(
      (await projects()).map(async (p) => {
        const snapshot = await latest(p.id);
        const holders = snapshot ? checked(await db().from("holders").select("wallet,amount,pct,rank").eq("snapshot_id", snapshot.id).order("rank").limit(20)) as Holder[] : [];
        return { ...p, snapshot, holders };
      }),
    );
  } catch {
    return (
      <div className="notice">
        Set Supabase environment variables and apply the migrations to start.
      </div>
    );
  }
  return (
    <>
      <div className="row">
        <h1>Project studio.</h1>
        <Logout />
      </div>
      <p>Snapshots and exports for your hosted communities.</p>
      <p><Link href="/admin/payments">Review payment submissions</Link></p>
      <ProjectForm />
      <h2>Your projects</h2>
      {rows.length === 0 ? (
        <p>No projects yet. Create your first project above.</p>
      ) : (
        rows.map((p) => (
          <section className="card" key={p.id}>
            <div className="eyebrow">{p.type.toUpperCase()}</div>
            <h2>
              <Link href={`/p/${p.slug}`}>{p.name}</Link>
            </h2>
            <p>
              <code>{p.address}</code>
            </p>
            {p.snapshot ? (
              <p>
                {p.snapshot.holder_count.toLocaleString()} holders ·{" "}
                {new Date(p.snapshot.taken_at).toISOString()} ·{" "}
                {p.snapshot.credits} estimated credits
              </p>
            ) : (
              <p>No completed snapshot yet.</p>
            )}
            {p.last_error && (
              <div role="status" className="notice">
                {p.last_error}
              </div>
            )}
            <RefreshSchedule project={p} />
            <RunSnapshot id={p.id} />
            {p.snapshot && <ExclusionEditor project={p} holders={p.holders} exclusions={p.snapshot.exclusions || []} />}
            {p.snapshot && (
              <div className="row">
                <a href={`/api/admin/export?id=${p.snapshot.id}&format=csv`}>
                  Download CSV
                </a>
                <a href={`/api/admin/export?id=${p.snapshot.id}&format=json`}>
                  Download JSON
                </a>
              </div>
            )}
          </section>
        ))
      )}
    </>
  );
}
