import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
export const metadata: Metadata = {
  title: "holderhost | Solana holder intelligence",
  description:
    "Hosted, read-only holder snapshots and eligibility tools for Solana communities.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <header>
          <Link href="/" className="brand">
            holder<span>host</span>
          </Link>
          <span className="badge">SOLANA / MAINNET</span>
          <Link href="/pay">Setup & hosting</Link>
          <Link href="/admin">Project admin</Link>
        </header>
        <main>{children}</main>
        <footer>
          <strong>Read-only by design.</strong> Public addresses only. No wallet
          connection, transaction signing, private keys, or asset transfers.
          <span>holderhost · Community clarity.</span>
        </footer>
      </body>
    </html>
  );
}
