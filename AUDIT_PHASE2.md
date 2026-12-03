# Phase 2 audit - 2026-11-22

## Scope and result

Reviewed collection and RPC code, metadata hydration, Token/Token-2022 parsing, compressed NFT ownership, aggregation and exports, snapshot persistence, run tracking, locks, limits, admin/public routes, authentication, UI consumers, migrations, environment handling, dependencies and validation scripts. Baseline: 19 passing tests. Final: 34 passing tests. Four confirmed bugs were reproduced and fixed separately on `fix/phase-1-bug-hunt`; each fix was pushed before continuing. Production main was not changed.

| Commit | Root cause and fix | Files |
| --- | --- | --- |
| 3155333 | Cleanup could demote a committed snapshot or delete its exports after a lost publication response. Cleanup now requires a confirmed conditional transition from building to failed. Uncertain state preserves exports. | src/lib/snapshots.ts, tests/persistence.test.ts, package.json |
| 2335423 | Successful HTTP update with zero matching rows was reported as publication. Publication now requires the expected returned ID and an unpublished row. | src/lib/snapshots.ts, tests/persistence.test.ts |
| 63b6bad | Metadata workers ignored the snapshot deadline and kept launching requests. Workers now check the shared deadline before taking more work. | src/lib/solana.ts, tests/solana.test.ts |
| f58bd3e | A bookkeeping failure after confirmed publication entered the generic failure path. The confirmed snapshot now returns with a reconciliation warning, shown in admin, without falsely marking the run failed. | src/lib/runs.ts, src/app/admin/panel.tsx, tests/runs.test.ts |

## Executed checks

- Regressions failed before their fixes and passed afterward. Temporary test-authoring syntax/helper/type issues were corrected before commits.
- `npm test`: 34 passing, zero failures at final execution. Server-only module tests run with the react-server condition.
- Lint, TypeScript and diff whitespace checks passed for each fix. Production build passed with all server fixes; the final one-line admin warning rendering was subsequently linted/typechecked.
- `npm audit --json`: zero reported vulnerabilities. This is advisory matching, not proof of dependency safety.
- Failure injection uses the actual Supabase client with mocked HTTP; no production database was mutated. Tests cover committed publication with a lost response, unavailable cleanup, zero-row publication, holder insert failure, JSON upload failure, successful publication, and failed project/run bookkeeping after publication.
- Deterministic compressed NFT fixture confirms owner aggregation rather than delegate or shared tree aggregation.
- Token-2022 fixture covers an empty filtered page with a continuation cursor, frozen account, transfer-fee extension, null uiAmount, and exact maximum-u64 public base balance. CSV/JSON preserve the decimal string.
- Synthetic 20,000-account scan: all 20 pages and 20,000 owners retained; 20,001 CSV lines, 22 RPC calls, correct total/ranks. Local runs took about 3.0-3.3 seconds with 31-35 MiB heap delta. This is not peak RSS, real RPC latency, database persistence throughput, or a Vercel capacity limit.
- Synthetic 1,000-item metadata test previously launched all 1,000 requests after fake time exceeded the budget; now launches only five under that test clock. In-flight requests retain their existing four-second timeout.
- Input object/size checks, database rate-limit failure-closed behavior, wrong-password rejection, password-rotation signature changes, and existing origin/read-only RPC tests passed.
- No mainnet load test, key disclosure, transaction signing, or asset movement occurred.

## Remaining deployment risks

- No fresh live Supabase integration, database-process crash, network partition, RLS role simulation, or concurrent SQL stress test was performed. Mocked HTTP tests do not establish those guarantees.
- Storage and Postgres are not one distributed transaction. Interrupted or ambiguous runs may leave orphaned exports, building rows, stale project errors, or running run records. Inspect completed snapshots before retrying; reconcile those records and lease expiry operationally. No automatic reconciliation worker exists.
- Aggregate maps, deduplication sets, trait maps, CSV and JSON are retained in memory. No measured maximum safe collection size exists. Large jobs can exceed the synchronous runtime or memory budget; use a durable worker before promising large-client SLAs.
- RPC scans span slots and are not atomic ownership proofs. Indexer omissions cannot be independently detected without another source or chain verification. Compressed NFT tests do not verify Merkle proofs or current mainnet indexer behavior.
- Token-2022 support is public base balances, not confidential balances, interest/scaled UI amounts, withheld fees or beneficial ownership. Confidential-only holders cannot be reliably classified. Do not onboard such projects as complete holder analytics. Solana explains the public/encrypted balance distinction at https://solana.com/docs/tokens/extensions/confidential-transfer/integration-guide.
- Percentages intentionally use counted balances after exclusions, not mint supply. Pool-owner lists need client review. Historical counts are observations, not assertions.
- Shared admin password, global throttles, lack of per-admin audit identity, and absent automated retention are limitations for multi-client operations. No full browser penetration test or new UI end-to-end run was performed.

## Readiness

Suitable for a controlled pilot only after reviewing and merging the audit branch, running live staging integration/failure tests, and assigning reconciliation/refresh ownership. Not yet validated for broad paid-client deployment or large collections. No production deployment was performed in this phase.
