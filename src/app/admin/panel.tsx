"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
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
        credits. Pool owners must be supplied explicitly.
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
