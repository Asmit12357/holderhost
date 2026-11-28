/* eslint-disable @next/next/no-img-element -- Client-supplied HTTPS logos load directly without a server image proxy. */
import { notFound } from "next/navigation";
import { db, checked, latest, type Project } from "@/lib/db";
import type { Holder, Trait, ExcludedHolder } from "@/lib/solana";
import { Checker, Refresh } from "./checker";
import { nextDailyUpdate } from "@/lib/time";
import { formatAmount } from "@/lib/format";
import { WalletAddress, SnapshotTime, HolderTable, ExclusionList, NextUpdate } from "@/components/snapshot-display";
export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const project = checked(await db().from("projects").select("name,eligibility_text").eq("slug", slug).maybeSingle());
    return project ? { title: project.name, description: project.eligibility_text } : { title: "Project not found" };
  } catch { return { title: "Holderhost" }; }
}
export default async function ProjectPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  let project: Project | null,
    snapshot,
    holders: Holder[] = [];
  try {
    project = checked(
      await db().from("projects").select("*").eq("slug", slug).maybeSingle(),
    ) as Project | null;
    if (project) {
      snapshot = await latest(project.id);
      if (snapshot)
        holders = checked(
          await db()
            .from("holders")
            .select("wallet,amount,pct,rank")
            .eq("snapshot_id", snapshot.id)
            .order("rank")
            .limit(100),
        ) as Holder[];
    }
  } catch {
    return (
      <>
        <h1>Temporarily unavailable.</h1>
        <div className="notice" role="status">
          Project data could not be loaded. Please try again shortly.
        </div>
      </>
    );
  }
  if (!project) notFound();
  // This dynamic server page captures the request time and serializes it for hydration.
  // eslint-disable-next-line react-hooks/purity -- Request-time server value, not a client render clock.
  const initialNext = nextDailyUpdate(Date.now(), snapshot?.taken_at);
  const rarity = snapshot?.rarity as
    | { traits?: Trait[]; coverage?: number; total?: number }
    | undefined;
  const topTen = holders
    .slice(0, 10)
    .reduce((sum, h) => sum + Number(h.pct), 0);
  return (
    <>
      <Refresh />
      <section className="hero">
        <div className="eyebrow">
          {project.type === "nft" ? "NFT COLLECTION" : "TOKEN COMMUNITY"} /
          SOLANA
        </div>
        <div className="row">
          {project.logo_url && (
            <img
              className="logo"
              src={project.logo_url}
              alt={`${project.name} logo`}
              referrerPolicy="no-referrer"
            />
          )}
          <h1>{project.name}</h1>
        </div>
        {project.is_sample && <span className="sample-badge">Unofficial test page</span>}
        <p>{project.eligibility_text}</p>
        <p><NextUpdate schedule={project.refresh_schedule} takenAt={snapshot?.taken_at} initialNext={initialNext} /></p>
        <WalletAddress wallet={project.address} />
      </section>
      {project.last_error && (
        <div className="notice" role="status">
          Latest refresh failed. {project.last_error}{" "}
          {snapshot
            ? "The last completed snapshot remains available."
            : "No snapshot has been published yet."}
        </div>
      )}
      {!snapshot && (
        <div className="notice">
          The first holder snapshot has not been published. Check back soon.
        </div>
      )}
      <div className="grid">
        <section className="card">
          <div className="eyebrow">LATEST HOLDER COUNT</div>
          <div className="metric">
            {snapshot ? snapshot.holder_count.toLocaleString() : "—"}
          </div>
          <small>Showing the latest completed snapshot.</small>
        </section>
        <section className="card">
          <div className="eyebrow">
            {project.type === "nft" ? "COUNTED NFTS" : "COUNTED TOKENS"}
          </div>
          <div
            className="metric"
            style={{ fontSize: 28, overflowWrap: "anywhere" }}
          >
            {snapshot ? formatAmount(snapshot.total_counted) : "—"}
          </div>
          <small>After configured wallet exclusions.</small>
        </section>
        <section className="card">
          <div className="eyebrow">LAST SNAPSHOT</div>
          <p>
            {snapshot
              ? <SnapshotTime value={snapshot.taken_at} />
              : "Awaiting first snapshot"}
          </p>
          {snapshot && <details className="snapshot-info"><summary aria-label="Snapshot timing information">ⓘ Snapshot details</summary><small>Observed slots {snapshot.slot}–{snapshot.end_slot}. Live reads are not atomic.</small></details>}
        </section>
      </div>
      {snapshot && <ExclusionList exclusions={(snapshot.exclusions || []) as ExcludedHolder[]} />}
      <div className="grid">
        <section className="card">
          <div className="eyebrow">ELIGIBILITY CHECKER</div>
          <h2>Are you in the snapshot?</h2>
          <p>
            <small>
              Rule: a positive counted balance qualifies. Excluded addresses do
              not qualify. This is an informational result.
            </small>
          </p>
          <div className="trust-card"><strong>Read-only by design.</strong> This page only checks a public wallet address. It never asks for a seed phrase or private key, never connects a wallet, and can&apos;t move funds.</div>
          <Checker slug={slug} ready={!!snapshot} />
        </section>
        <section className="card">
          <div className="eyebrow">HOLDER BREAKDOWN</div>
          <h2>Community concentration</h2>
          <div className="metric">
            {snapshot ? `${topTen.toFixed(2)}%` : "—"}
          </div>
          <p>Share held by the top 10 counted wallets.</p>
          <p>
            Percentages use the total counted balance after exclusions, not the
            total mint supply. Custodial wallets can represent many people.
          </p>
        </section>
      </div>
      <section className="card">
        <h2>Top holders</h2>
        {snapshot ? (
          <HolderTable holders={holders} exclusions={(snapshot.exclusions || []) as ExcludedHolder[]} />
        ) : (
          <p>Holder data will appear after the first snapshot.</p>
        )}
      </section>
      {project.type === "nft" && (
        <section className="card">
          <h2>Trait-frequency rarity</h2>
          <p>
            {rarity?.coverage || 0} of {rarity?.total || 0} counted NFTs have
            traits in the provider response. Frequency uses only NFTs with
            supplied traits; rarity is the inverse frequency. This is not a
            market-value ranking.
          </p>
          {rarity?.traits?.length ? (
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>Trait</th>
                    <th>Value</th>
                    <th>NFTs</th>
                    <th>Frequency</th>
                    <th>Rarity score</th>
                  </tr>
                </thead>
                <tbody>
                  {rarity.traits.slice(0, 100).map((t) => (
                    <tr key={JSON.stringify([t.trait, t.value])}>
                      <td>{t.trait}</td>
                      <td>{t.value}</td>
                      <td>{t.count}</td>
                      <td>{t.frequency.toFixed(2)}%</td>
                      <td>{t.rarity.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <small>
                Showing up to 100 least frequent traits. Full results are in the
                JSON export.
              </small>
            </div>
          ) : (
            <p>
              No trait data is available in the stored snapshot. Missing
              metadata is never guessed.
            </p>
          )}
        </section>
      )}
    </>
  );
}
