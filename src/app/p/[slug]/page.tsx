/* eslint-disable @next/next/no-img-element -- Client-supplied HTTPS logos load directly without a server image proxy. */
import { notFound } from "next/navigation";
import { db, checked, latest, type Project } from "@/lib/db";
import type { Holder, Trait } from "@/lib/solana";
import { Checker, Refresh } from "./checker";
export const dynamic = "force-dynamic";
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
            .limit(25),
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
        <p>Your community, in view.</p>
        <small>
          <code>{project.address}</code>
        </small>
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
          <small>Page refreshes every minute from stored data.</small>
        </section>
        <section className="card">
          <div className="eyebrow">
            {project.type === "nft" ? "COUNTED NFTS" : "COUNTED TOKENS"}
          </div>
          <div
            className="metric"
            style={{ fontSize: 28, overflowWrap: "anywhere" }}
          >
            {snapshot?.total_counted ?? "—"}
          </div>
          <small>After configured wallet exclusions.</small>
        </section>
        <section className="card">
          <div className="eyebrow">LAST SNAPSHOT</div>
          <p>
            {snapshot
              ? new Date(snapshot.taken_at).toISOString()
              : "Awaiting first snapshot"}
          </p>
          <small>
            {snapshot
              ? `Observed slots ${snapshot.slot}–${snapshot.end_slot}. Live reads are not atomic.`
              : "No live balance checks are made for visitors."}
          </small>
        </section>
      </div>
      <div className="grid">
        <section className="card">
          <div className="eyebrow">ELIGIBILITY CHECKER</div>
          <h2>Are you in the snapshot?</h2>
          <p>{project.eligibility_text}</p>
          <p>
            <small>
              Rule: a positive counted balance qualifies. Excluded addresses do
              not qualify. This is an informational result.
            </small>
          </p>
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
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Public address</th>
                  <th>Balance</th>
                  <th>Share</th>
                </tr>
              </thead>
              <tbody>
                {holders.map((h) => (
                  <tr key={h.wallet}>
                    <td>{h.rank}</td>
                    <td className="address">{h.wallet}</td>
                    <td>{h.amount}</td>
                    <td>{Number(h.pct).toFixed(4)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {holders.length === 0 && (
              <p>No counted holders in this snapshot.</p>
            )}
          </div>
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
