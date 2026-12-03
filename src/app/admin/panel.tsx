"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Project } from "@/lib/db";
import type { Holder, ExcludedHolder } from "@/lib/solana";
import { WalletAddress } from "@/components/snapshot-display";
import { formatAmount } from "@/lib/format";
export function RefreshSchedule({ project }: { project: Project }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  return <form onSubmit={async e => {
    e.preventDefault(); const schedule = new FormData(e.currentTarget).get("schedule");
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "schedule", id: project.id, schedule }) });
      const result = await response.json();
      setMessage(response.ok ? "Refresh schedule saved." : result.error); router.refresh();
    } catch { setMessage("Could not confirm schedule change. Refresh before retrying."); }
    finally { setBusy(false); }
  }}>
    <label htmlFor={`schedule-${project.id}`}>Snapshot schedule</label>
    <select id={`schedule-${project.id}`} name="schedule" defaultValue={project.refresh_schedule || "manual"} disabled={busy}>
      <option value="manual">Manual — on request</option><option value="daily">Daily — midnight UTC (within the hour)</option>
    </select>
    <small>Daily snapshots consume provider credits. Active runs and projects already refreshed today (UTC) are skipped.</small>
    <div><button disabled={busy}>{busy ? "Saving…" : "Save schedule"}</button></div><p role="status">{message}</p>
  </form>;
}
export function ExclusionEditor({ project, holders, exclusions }: { project: Project; holders: Holder[]; exclusions: ExcludedHolder[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  const [labels, setLabels] = useState<Record<string, string>>(project.exclusion_labels || {});
  const rows = [...holders, ...exclusions.filter(e => !holders.some(h => h.wallet === e.wallet))];
  return <details><summary>Review top 20 holders and exclusions</summary>
    <p>Each toggle saves the project rule and runs a new snapshot. Automatic pool and burn exclusions remain enforced. If a refresh fails, the public page keeps the previous snapshot and its original rules.</p>
    <div className="scroll"><table><thead><tr><th>Wallet</th><th>Balance</th><th>Label</th><th>Excluded</th></tr></thead><tbody>
      {rows.map(h => {
        const manual = project.exclude_list.includes(h.wallet);
        const audit = exclusions.find(e => e.wallet === h.wallet);
        const vault = audit?.label === "Protocol/program vault";
        const automatic = !!audit && (audit.label === "Marketplace escrow" || (audit.reason.startsWith("Owner account") || audit.reason.startsWith("Program-derived pool authority")) || audit.reason === "Standard burn address" || (!manual && audit.reason === "Project or global exclusion list"));
        return <tr key={h.wallet}><td><WalletAddress wallet={h.wallet} /></td><td>{formatAmount(h.amount)}</td><td>
          {automatic || vault ? audit?.label : <select aria-label={`Exclusion label for ${h.wallet}`} disabled={busy} value={labels[h.wallet] === "Excluded" ? "" : labels[h.wallet] || ""} onChange={e => setLabels({ ...labels, [h.wallet]: e.target.value })}>
            <option value="">Optional label</option>{["Pool", "Exchange", "Team", "Burn"].map(label => <option key={label}>{label}</option>)}
          </select>}
        </td><td><button type="button" disabled={busy || automatic} aria-pressed={manual || automatic} onClick={async () => {
          setBusy(true); setMessage("Saving exclusion and refreshing snapshot…");
          try {
            const response = await fetch("/api/admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "exclusion", id: project.id, wallet: h.wallet, excluded: !(manual || vault), label: vault ? "Count program vault" : labels[h.wallet] === "Count program vault" ? "" : labels[h.wallet] === "Excluded" ? "" : labels[h.wallet] || "" }) });
            const data = await response.json();
            setMessage(response.ok ? `Snapshot saved: ${data.holderCount.toLocaleString()} holders.${data.warning ? ` ${data.warning}` : ""}` : `${data.error} Check the saved rule; if it changed, rerun the snapshot after resolving the error.`);
          } catch { setMessage("Request interrupted. Refresh the page to check the rule and snapshot before retrying."); }
          finally { setBusy(false); router.refresh(); }
        }}>{automatic ? "Auto-excluded" : manual || vault ? "Include & refresh" : "Exclude & refresh"}</button></td></tr>;
      })}
    </tbody></table></div><p role="status">{message}</p>
  </details>;
}
export function Login() {
  const [error, setError] = useState("");
  const router = useRouter();
  return (
    <form
      className="card stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const password = new FormData(e.currentTarget).get("password");
        try {
          const r = await fetch("/api/admin", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "login", password }),
          });
          const d = await r.json();
          if (!r.ok) setError(d.error);
          else router.refresh();
        } catch {
          setError("Unable to sign in. Try again.");
        }
      }}
    >
      <h2>Admin access</h2>
      <label htmlFor="password">Admin password</label>
      <input
        id="password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
      />
      <button>Sign in</button>
      <p role="alert" className="error">
        {error}
      </p>
    </form>
  );
}
export function ProjectForm() {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const router = useRouter();
  async function submit(form: HTMLFormElement, action: string) {
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...Object.fromEntries(new FormData(form)),
          action,
        }),
      });
      const d = await r.json();
      setMessage(
        r.ok
          ? action === "preview"
            ? `${d.holderCount.toLocaleString()} holders · ${d.credits} estimated provider credits. ${d.message}`
            : "Project created. Run its first snapshot below."
          : d.error,
      );
      if (r.ok && action === "create") router.refresh();
    } catch {
      setMessage("Request interrupted. Check project status before retrying.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="card"
      onSubmit={(e) => {
        e.preventDefault();
        void submit(e.currentTarget, "create");
      }}
    >
      <h2>Create a project</h2>
      <label className="inline-toggle"><input type="checkbox" name="is_sample" /> Unofficial sample page (noindex)</label>
      <div className="grid">
        <div>
          <label htmlFor="name">Project name</label>
          <input id="name" name="name" maxLength={100} required />
          <label htmlFor="slug">Page slug</label>
          <input
            id="slug"
            name="slug"
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            maxLength={64}
            placeholder="your-community"
            required
          />
          <label htmlFor="logo">Logo URL (optional, HTTPS)</label>
          <input id="logo" name="logo" type="url" />
        </div>
        <div>
          <label htmlFor="type">Project type</label>
          <select id="type" name="type">
            <option value="nft">NFT collection</option>
            <option value="token">SPL token / Token-2022</option>
          </select>
          <label htmlFor="address">Collection address or token mint</label>
          <input id="address" name="address" required />
          <label htmlFor="exclusions">Excluded wallets / pool owners</label>
          <textarea
            id="exclusions"
            name="exclusions"
            placeholder="Public addresses separated by commas or spaces"
          />
        </div>
      </div>
      <label htmlFor="eligibility">
        Eligibility explanation (positive balance rule)
      </label>
      <textarea
        id="eligibility"
        name="eligibility"
        maxLength={1000}
        placeholder="Eligible when your address holds a positive counted balance in the snapshot."
      />
      <div className="row">
        <button
          type="button"
          disabled={busy}
          onClick={(e) => {
            const f = e.currentTarget.form;
            if (f) void submit(f, "preview");
          }}
        >
          Free holder-count preview
        </button>
        <button disabled={busy}>Create project</button>
      </div>
      <p className="muted">
        Preview is free to the client; Helius usage still consumes provider
        credits. Known program-owned pool wallets are detected automatically. Review other custodial wallets below.
      </p>
      <p role="status">
        {busy ? "Reading mainnet. This can take several minutes…" : message}
      </p>
    </form>
  );
}
export function RunSnapshot({ id }: { id: string }) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const router = useRouter();
  return (
    <>
      <button
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            const r = await fetch("/api/admin", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "snapshot", id }),
            });
            const d = await r.json();
            setMessage(
              r.ok
                ? `Saved ${d.holderCount.toLocaleString()} holders · ${d.credits} estimated credits${d.warning ? `. ${d.warning}` : ""}`
                : d.error,
            );
            router.refresh();
          } catch {
            setMessage(
              "Request interrupted. Refresh to check whether it completed.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Snapshot running…" : "Run snapshot"}
      </button>
      <p role="status">{message}</p>
    </>
  );
}
export function Logout() {
  const router = useRouter();
  return (
    <button
      onClick={async () => {
        await fetch("/api/admin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "logout" }),
        });
        router.refresh();
      }}
    >
      Sign out
    </button>
  );
}
