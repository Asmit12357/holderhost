"use client";
import { useEffect, useState } from "react";
import { snapshotTime, nextDailyUpdate, localDate } from "@/lib/time";
import { formatAmount } from "@/lib/format";
import type { Holder, ExcludedHolder } from "@/lib/solana";

export function WalletAddress({ wallet }: { wallet: string }) {
  const [status, setStatus] = useState("");
  return <span className="wallet-address">
    <a href={`https://solscan.io/account/${wallet}`} target="_blank" rel="noopener noreferrer" title={wallet}>{wallet.slice(0, 4)}…{wallet.slice(-4)}</a>
    <button type="button" className="copy-button" aria-label={`Copy ${wallet}`} onClick={async () => {
      try { await navigator.clipboard.writeText(wallet); setStatus("Copied"); }
      catch { setStatus("Copy unavailable"); }
    }}>{status || "Copy"}</button>
    <span className="sr-only" role="status">{status}</span>
  </span>;
}

export function SnapshotTime({ value }: { value: string }) {
  const [text, setText] = useState(`${localDate(value, "UTC")} UTC`);
  useEffect(() => {
    const update = () => {
      setText(snapshotTime(value, Date.now()));
    };
    update(); const timer = setInterval(update, 60000);
    return () => clearInterval(timer);
  }, [value]);
  return <time dateTime={value}>{text}</time>;
}

export function NextUpdate({ schedule, takenAt, initialNext }: { schedule?: "manual" | "daily"; takenAt?: string; initialNext: string }) {
  const [text, setText] = useState(`${localDate(initialNext, "UTC")} UTC`);
  useEffect(() => {
    const update = () => setText(localDate(nextDailyUpdate(Date.now(), takenAt)));
    update(); const timer = setInterval(update, 60000);
    return () => clearInterval(timer);
  }, [takenAt]);
  return <span>Next update: {schedule === "daily" ? <>{text} <small>(daily; starts within the following hour)</small></> : "on request"}</span>;
}

export function HolderTable({ holders, exclusions }: { holders: Holder[]; exclusions: ExcludedHolder[] }) {
  const [expanded, setExpanded] = useState(false), [showExcluded, setShowExcluded] = useState(false);
  return <>
    <label className="inline-toggle"><input type="checkbox" checked={showExcluded} onChange={e => setShowExcluded(e.target.checked)} /> Show excluded wallets</label>
    <div className="scroll"><table>
      <thead><tr><th>Rank</th><th>Public address</th><th>Balance</th><th>Share</th></tr></thead>
      <tbody>{holders.slice(0, expanded ? 100 : 10).map(h => <tr key={h.wallet}>
        <td>#{h.rank}</td><td><WalletAddress wallet={h.wallet} /></td><td className="numeric">{formatAmount(h.amount)}</td><td className="numeric">{Number(h.pct).toFixed(2)}%</td>
      </tr>)}
      {showExcluded && exclusions.map(h => <tr key={`excluded-${h.wallet}`} className="excluded-row">
        <td><span className="sample-badge">{h.label}</span></td><td><WalletAddress wallet={h.wallet} /></td><td className="numeric">{formatAmount(h.amount)}</td><td title="Excluded from counted supply">Excluded</td>
      </tr>)}</tbody>
    </table></div>
    {!holders.length && <p>No counted holders in this snapshot.</p>}
    {holders.length > 10 && <button type="button" onClick={() => setExpanded(!expanded)}>{expanded ? "Show less" : `Show more (${holders.length})`}</button>}
    <p><small>Up to 100 counted holders. Shares use counted supply after exclusions.</small></p>
  </>;
}

export function ExclusionList({ exclusions }: { exclusions: ExcludedHolder[] }) {
  return <details className="exclusion-list"><summary>{exclusions.length.toLocaleString()} wallets excluded</summary>
    <p>Exclusions can also include team or other project-listed wallets. Zero-balance exclusions are listed for transparency. Shares use counted supply.</p>
    {exclusions.length ? <ul>{exclusions.map(h => <li key={h.wallet}><WalletAddress wallet={h.wallet} /> <strong>{h.label}</strong> · {formatAmount(h.amount)}<br /><small>{h.reason}</small></li>)}</ul> : <p>No exclusion audit was stored for this snapshot. Run a new snapshot to publish it.</p>}
  </details>;
}
