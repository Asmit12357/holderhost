# holderhost

Hosted, read-only Solana holder tools built with Next.js App Router, TypeScript, Tailwind, Supabase, and Helius. Each client gets `/p/[slug]`: branded eligibility checking, holder breakdown, and NFT trait-frequency rarity. Service model: setup fee plus monthly hosting; invoicing and pricing are handled outside this app.

## Safety contract

Public addresses only. No wallet connection, seed phrase/private-key inputs, signing, claim buttons, transaction submission, or airdrop sending. A read-only notice appears in the root layout on every page, including errors. RPC methods are allowlisted. The public checker reads only completed Supabase snapshots; it never calls Helius. Service-role and Helius credentials remain server-side.

## Local setup

1. Install Node.js 22+ and run `npm ci` in this directory.
2. Copy `.env.example` to `.env.local`. Fill in `HELIUS_API_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and a unique `ADMIN_PASSWORD` of at least 16 characters. Never commit `.env.local` or paste secrets into chat. Rotating the admin password invalidates sessions.
3. Create a Supabase project. In its SQL editor run `supabase/migrations/001_initial.sql`, then `002_usage_limits.sql`, then `003_service_role_grants.sql`, then `004_exclusion_audit.sql`, then `005_refresh_schedule.sql`, then `006_payments.sql`. With Supabase CLI, link the project and run `supabase db push` instead.
4. The migrations create the private `snapshots` storage bucket, tables, indexes, and service-role-only limit functions. RLS is enabled with no anonymous policies. Do not make the bucket public or add broad anonymous policies.
5. Run `npm run dev`, open `http://localhost:3000/admin`, and sign in. Create a project from a collection address or SPL mint, preview holders, then run the first snapshot.
6. Visit `/p/your-slug`. Download CSV/JSON through the authenticated admin dashboard.

`POOL_WALLETS` is a comma-separated global pool-owner exclusion list. The project exclusion field accepts additional pool, treasury, burn, or other public wallet addresses. Use token-account **owner** addresses, not token-account addresses. The system and incinerator addresses are excluded automatically. Token snapshots resolve each holder authority with batched `getMultipleAccounts` (100 addresses, zero data payload). Recognized Raydium, Orca, Meteora and pump.fun/PumpSwap program-owned accounts are excluded before totals and shares. Raydium v4/CPMM and Meteora DAMM v2 shared authorities are derived from their official program seeds, covering system-owned/unallocated authorities without hardcoded wallet lists. Unknown programs, exchanges and team wallets still need client review and explicit exclusions. Off-curve owners are not blanket-excluded because legitimate smart wallets can also be PDAs.

## How snapshots work

- NFTs: paginated Helius DAS `getAssetsByGroup` includes compressed NFTs; burned assets and configured owners are excluded. Asset IDs are deduplicated; counted ownership aggregates into wallets.
- Tokens: verify the mint owner and decimals, then use `getProgramAccountsV2` with a mint memcmp filter. Both Token and Token-2022 are supported. Only the legacy program uses the 165-byte data-size filter, allowing Token-2022 extensions. Pagination follows the cursor even for short/empty filtered pages. A repeated cursor fails the run. V2 access is required; errors never trigger a potentially huge unpaginated fallback.
- Balances use BigInt, with decimal strings in storage and exports. Percentages use counted supply after exclusions and are truncated to six decimal places. Token-2022 withheld fees, confidential balances, interest/scaled UI extensions, staking and custodial beneficial ownership are not inferred; the app reports public base token-account balances.
- Start/end slots describe an observation window, not an atomic point-in-time ledger view. DAS indexing and ownership changes while paginating can affect results. This is not a historical proof.
- Exports and holder rows are written before the snapshot is marked complete. Incomplete/failed snapshots stay invisible. Failed storage attempts are cleaned up on a best-effort basis; the previous completed snapshot remains public.
- Eligibility is precisely a positive counted balance in the latest completed snapshot. Custom explanatory text does not define programmable rules.
- Public pages refresh from Supabase every minute. “Latest holder count” is the most recently published count, not a real-time on-chain count. Refresh snapshots in admin or opt a project into daily updates. Existing projects default to manual updates.
- Trait frequency uses DAS attributes, with a bounded metadata fallback through HTTPS `arweave.net` or `ipfs.io` only (including `ipfs://` normalization). Redirects, arbitrary hosts, oversized responses, and unavailable metadata are skipped. Coverage is shown. Rarity is inverse trait frequency across counted NFTs with available attributes; no metadata, market value, or missing traits are fabricated. JSON includes all trait frequencies; the page displays the 100 least frequent.

## Usage, limits, and failures

Every RPC attempt, including retries, increments estimated provider credits: DAS 10, V2/standard RPC 1. These are conservative estimates, not an invoice; check current Helius pricing. Metadata gateway requests are not Helius credits. `MAX_SNAPSHOT_CREDITS` defaults to 2000. HTTP 429/5xx and RPC 429 retry with bounded exponential backoff. Raw provider errors and API URLs are never exposed.

Shared Postgres rate limits cover admin requests (30/min per client, 20/min globally after login), login (30/min globally), previews (3/5 minutes globally), snapshots (1/min per project), and the checker (60/min per client, 3000/min globally). They fail closed if Supabase is unavailable. Vercel's `x-vercel-forwarded-for` supplies the client key, which is hashed before storage; local development shares one key. Add Vercel firewall rules for volumetric traffic. A project lease prevents simultaneous snapshots and expires after 15 minutes after interruption.

`snapshot_runs` records previews, successes, failures, requests and estimated credits, updating usage before each RPC call. `snapshots` contains the published run's totals. A Helius failure sets a public status banner while preserving the last good result. If the hosting process is killed, a run can remain `running`; inspect old runs and leases, mark interrupted runs failed, and retry. Do not interpret `running` as a completed snapshot.

The synchronous endpoint has a 300-second Vercel maximum and a 210-second collection budget checked before RPC calls. Large collections/metadata scans can exceed this; they fail without publishing partial data. For workloads exceeding the deployment duration or memory limits, move the same engine to a durable background worker before onboarding those clients. Do not simply increase a plan beyond its supported limits.

Maintenance: periodically delete expired `rate_limits` rows, investigate old running jobs, and remove abandoned building/failed snapshot rows and orphaned private export objects. Keep completed snapshots according to the client retention policy. No retention job is scheduled automatically.

## Vercel deployment

1. Import `Asmit12357/holderhost` from GitHub into Vercel using the Next.js preset. The repository root is the project root.
2. Set the same environment variables in Vercel for Production (and separately for Preview if needed). Never expose the service-role key with a `NEXT_PUBLIC_` prefix.
3. Apply all six Supabase migrations before deployment. Use separate databases/keys for preview and production where possible.
4. Choose a Vercel plan/runtime supporting the route's `maxDuration = 300`; configure region near Supabase. Run `npm run build` locally before deploying.
5. Test login, create/preview, a complete snapshot, both exports, invalid/eligible/ineligible address lookups, and a failed refresh preserving the previous snapshot. Verify logged-out exports are denied.
6. Set the client domain if required, verify HTTPS, and agree a manual or daily refresh cadence. Setup fees and monthly hosting are invoiced externally.

GitHub repository: https://github.com/Asmit12357/holderhost (private). The original release is on `main`; audited changes and page polish are pushed to `fix/phase-1-bug-hunt`. Production is live at [holderhost.vercel.app](https://holderhost.vercel.app), with [admin](https://holderhost.vercel.app/admin). Vercel project `maximus20/holderhost` is connected to this repository. Production and Preview environment variables are configured. The working branch preview uses the same Supabase project. `.vercelignore` excludes local secrets, scratch reports, dependencies, and build output from CLI uploads.

Real mainnet validation pages: [Okay Bears](https://holderhost.vercel.app/p/okay-bears-mainnet-check) and [SLERF](https://holderhost.vercel.app/p/slerf-mainnet-check). These are labeled validation projects, not official project services.

## Validation

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run test:mainnet
```

Unit tests use explicitly synthetic transport fixtures to exercise retry, pagination, exact arithmetic, exclusions, and the read-only RPC allowlist. They are not mainnet evidence and do not populate the app.

`test:mainnet` loads `.env.local`, reads the actual requested Okay Bears collection `3saAedkM9o5g1u5DCqsuMZuC4GRqPB4TuMkvSsSVvGQ3` and SLERF mint `9999FVbjHioTcoJpoBiSjpxHW6xEn3witVuXKqBh2RFQ`, and writes timestamped observations under ignored `work/`. It consumes Helius credits. Missing credentials cause an explicit failure; no fabricated result files are written. Zero counted holders cause validation to fail for investigation. Use the admin flow to separately verify persistence, storage downloads, and public lookups against these snapshots.

To run the real end-to-end test, apply all six migrations, start the app with `npm run dev -- --hostname 127.0.0.1 --port 3010`, then run `npm run test:integration` in a second terminal. This creates or reuses two clearly labeled validation projects (`okay-bears-mainnet-check` and `slerf-mainnet-check`) and saves real mainnet snapshots in Supabase. It consumes provider credits and leaves those validation records available for review. It verifies login, the dashboard, snapshot locking, persistence, both exports, logged-out denial, eligibility cases, public pages, and usage accounting. Reports are saved under ignored `work/`. Existing slugs with mismatched mint/collection settings are rejected.

See `VALIDATION.md` for checks actually performed in this workspace.

## Per-client checklist

- Confirm Solana mainnet, project name, unique slug, logo HTTPS URL, collection/mint address, and NFT/token type.
- Verify pool-owner, burn, treasury, staking, and custom exclusions with the client.
- Agree the positive-balance eligibility wording, snapshot limitations, and refresh cadence.
- Agree setup fee, monthly hosting, metadata coverage expectations, retention, and provider credit budget.
- Preview the holder count; inspect actual mainnet results, decimals, and exclusions.
- Run a snapshot, compare totals and spot-check owner balances, then download both formats.
- Verify the public page on mobile and desktop, branding, read-only notice, timestamp, valid and invalid address cases, and trait coverage or concentration.
- Verify authentication, blocked logged-out downloads, limits, and failed-refresh behavior.
- Record deployment/domain, support contact, refresh owner, renewal date, and next manual refresh.

## References

- [Helius getAssetsByGroup](https://www.helius.dev/docs/api-reference/das/getassetsbygroup)
- [Helius getProgramAccountsV2](https://www.helius.dev/docs/api-reference/rpc/http/getprogramaccountsv2)
- [Helius credit pricing](https://www.helius.dev/docs/billing/credits)

## Exclusion review and public pages

The admin page shows the top 20 counted holders plus stored exclusions. Choose an optional Pool, Exchange, Team or Burn label, then toggle exclusion to save the rule and start a snapshot. Rule edits and snapshots share a project lock; the existing per-minute snapshot limit still applies. If a refresh fails, the previous published snapshot and its original audit remain public; fix the issue and rerun. Automatic exclusions cannot be overridden by the UI.

Migration 004 adds `projects.is_sample`, `exclusion_labels`, `update_schedule`, and `snapshots.exclusions`. Set `is_sample=true` for demonstration projects. The legacy `update_schedule` field is retained; the public next-update text now uses `refresh_schedule` from migration 005. Existing snapshots lack exclusion audits until refreshed. New JSON exports include excluded balances, labels and reasons; CSV contains only counted holders with exact decimal amounts. Display rounding never changes exports.

Public checks validate a base58 32-byte key and query only the latest completed stored snapshot. The public page displays 10 holders initially, up to 100 on expansion, and optionally excluded rows. All shares and top-10 concentration use counted supply after exclusions. Zero-balance configured exclusions remain searchable and visible in the audit; the exclusion headline counts every listed address, including zero-balance exclusions.

Program seed references: [Raydium v4](https://github.com/raydium-io/raydium-amm/blob/master/program/src/processor.rs), [Raydium CPMM](https://github.com/raydium-io/raydium-cp-swap/blob/master/programs/cp-swap/src/lib.rs), [Meteora DAMM v2](https://github.com/MeteoraAg/damm-v2/blob/main/programs/cp-amm/src/const_pda.rs). New protocols or authority schemes may require registry updates; an off-curve address alone is never evidence of a pool.

## Daily snapshots

Migration 005 adds `projects.refresh_schedule` (`manual` or `daily`), defaulting to manual. In admin, save Daily to opt a project in. Set a random `CRON_SECRET` of at least 32 characters in the Production environment before enabling it. Never prefix it with `NEXT_PUBLIC_`.

`vercel.json` schedules the authenticated `/api/cron/snapshots` route at 00:00 UTC daily, on production deployments only. The public page shows the next scheduled time in the viewer’s local timezone. Vercel Hobby can start the invocation within the following hour; this is a scheduled window, not a completion guarantee.

The dispatcher uses the Vercel system environment variable `VERCEL_PROJECT_PRODUCTION_URL` to call one protected worker per project. Keep automatic system environment variables enabled. Workers share the manual snapshot lock, skip active jobs and projects with a completed snapshot since midnight UTC, and preserve the last complete snapshot on failure. Each actual run records `kind=daily`, requests and estimated credits in `snapshot_runs`; skips log zero credits. Monitor Vercel daily_snapshot logs and failed/running database records. Failed dispatches return HTTP 503; do not assume automatic retries.

Each worker retains the existing credit and runtime budgets. Daily projects run concurrently: check aggregate Helius capacity and Vercel concurrency before enabling many clients. Large workloads still need a durable queue.

## Setup payments (Day 6)

`/pay` offers founding setup ($30 for the first five clients in exchange for a testimonial), regular setup ($119), and hosting at $35 / ₹2,999 per month. Setup includes the first month; manual billing starts in month 2. The optional prepay-10/get-12 hosting offer is arranged manually after setup. There is no recurring billing.

Set `HOLDERHOST_PAY_ADDRESS` to your public Solana mainnet receiving address in `.env.local` and Vercel Production, then redeploy. Empty or invalid configuration shows “Payments open soon” and disables the form and payment API. The QR contains the address only. There is no wallet connection, signing or transfer capability.

Apply migration 006 before opening payments. It creates private `payments` and `payment_quotes` tables, service-role-only grants, unique transaction/quote constraints and serialized founding-place reservations. Quotes expire after 30 minutes; pending or verified founding submissions hold a place until reviewed. Reject invalid submissions promptly in `/admin/payments` to release places. The database also caps verified founding submissions at five under concurrent updates.

Customers obtain a quote before paying independently, keep the page open, and submit their transaction signature afterward. The initial quote is only the setup fee. Exact native Solana USDC is checked by mint, owner, incoming SPL transfer and net recipient balance increase. SOL uses a saved CoinGecko USD price (at most five minutes old) and integer lamports with ±3% tolerance. Unavailable or stale pricing disables SOL quotes; USDC does not require a price feed. Quote details, including price/time and receiving address, are copied into the payment row. Transactions must fall within the saved quote window.

Submissions are saved pending before the Helius finalized `getTransaction` check. Failed transactions, missing metadata, amount/asset mismatches, timeouts and ambiguous balance movements remain pending. Duplicate signatures cannot buy two setups. The verification never creates a project, starts a snapshot or contacts a client. Use `/admin/payments` for the latest 100 submissions and manual status changes; inspect older records in Supabase. A matched public transaction is not proof that the submitting contact controlled its sender: confirm identity and project details manually before setup.

The public payment API requires same-origin requests and database-backed limits of six requests per client per hour and 60 globally per hour. Both quote requests and submissions count. Public/anonymous database access is blocked by RLS and grants. Retain payment/contact records only as needed for client operations and review abuse and expired quote rows periodically.

Admin project creation now includes an unofficial-sample checkbox. Sample pages include the full non-affiliation banner and `noindex, nofollow`; existing snapshot exclusions/checker logic is unchanged. Public snapshot dates render readable UTC immediately and switch to local time plus relative age after hydration.

Verification references: [Solana getTransaction](https://solana.com/docs/rpc/http/gettransaction), [Solana transaction JSON structures](https://solana.com/docs/rpc/json-structures), [Circle Solana USDC](https://www.circle.com/multi-chain-usdc/solana), [CoinGecko price freshness](https://support.coingecko.com/articles/7785031254-how-can-i-determine-if-the-pricing-data-for-the-coin-is-outdated-or-stale).
