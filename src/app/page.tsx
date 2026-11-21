import Link from "next/link";
export default function Home() {
  return (
    <>
      <section className="hero">
        <div className="eyebrow">HOLDER INTELLIGENCE, HOSTED.</div>
        <h1>
          Your community.
          <br />
          <span style={{ color: "var(--accent)" }}>A clearer picture.</span>
        </h1>
        <p>
          Holder snapshots, branded eligibility checks, and collection insights
          for Solana NFT and token projects.
        </p>
        <Link className="button" href="/admin">
          Set up a project
        </Link>
      </section>
      <div className="grid">
        {[
          [
            "Capture your holders",
            "Owner-level snapshots with precise balances and downloadable CSV / JSON.",
          ],
          [
            "Give answers, safely",
            "A public address checker powered by your stored snapshot. No connection needed.",
          ],
          [
            "Understand your community",
            "NFT trait frequencies or token holder concentration, on your branded project page.",
          ],
        ].map(([title, body]) => (
          <section className="card" key={title}>
            <h2>{title}</h2>
            <p>{body}</p>
          </section>
        ))}
      </div>
      <section className="card">
        <div className="eyebrow">SIMPLE SERVICE MODEL</div>
        <h2>One setup. Ongoing hosting.</h2>
        <p>
          A setup fee covers project configuration and a first snapshot. Monthly
          hosting keeps your branded page available. Pricing and refresh cadence
          are agreed per client.
        </p>
      </section>
    </>
  );
}
