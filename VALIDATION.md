# Validation record — 2026-11-21

## Local implementation checks

- ESLint: passed with no warnings on the completed implementation.
- TypeScript: passed.
- Next.js production build: passed; home page is static, admin and project/API routes are dynamic.
- Unit tests: 13 passed, 0 failed. Covers both token programs, owner aggregation, exact amounts, pagination, duplicate prevention, burn/pool/user exclusions, NFT traits, retries, and refusal of write RPC methods. Fixtures are synthetic and are not claimed as on-chain observations.
- Local HTTP checks: home 200 with read-only notice; admin 200 with password login; unauthenticated export 403.
- Browser: homepage and admin login visually inspected. Read-only notice confirmed on the login page. An initial browser connection failure was resolved by retrying after the local server was ready.

## Mainnet validation

Real Helius mainnet validation passed on 2026-11-21 using the configured local credentials. No secret values are included in this report.

| Input | Completed (UTC) | Holders | Total counted | Decimals | Slots | Estimated credits |
| --- | --- | ---: | --- | ---: | --- | ---: |
| Okay Bears | 2026-11-21T06:45:16.339Z | 3780 | 9858 | 0 | 472043000–472043152 | 112 |
| SLERF (user-supplied mint) | 2026-11-21T06:45:23.981Z | 2110 | 999988685.328557998 | 9 | 472043154–472043188 | 7 |

Okay Bears collection: `3saAedkM9o5g1u5DCqsuMZuC4GRqPB4TuMkvSsSVvGQ3`. Trait coverage was 9,858 of 9,858 counted NFTs, across 13 RPC attempts.

SLERF input mint: `9999FVbjHioTcoJpoBiSjpxHW6xEn3witVuXKqBh2RFQ`. The run used 7 RPC attempts. The project label comes from the requested input; this check does not independently authenticate a token brand.

These are live observations over slot ranges, not atomic historical proofs. Counts reflect configured exclusions at run time. Client-specific pool exclusions still require review. Machine-readable reports remain in ignored `work/`; no holder rows were seeded in Supabase.

## Supabase and end-to-end verification

Both initial migrations were applied. Real queries then exposed PostgreSQL `42501` permission errors: the server role bypasses RLS but did not have table grants on this new Supabase project. The owner applied the explicit grant now captured in `003_service_role_grants.sql`. All six tables subsequently returned successful responses. The `snapshots` storage bucket is private.

The updated admin password meets the length requirement. Real local login returned HTTP 200 with a session cookie, and the authenticated dashboard rendered correctly. No passwords, API keys, or cookie values were logged or committed.

Two clearly labeled validation projects were created in the configured database. These records and their real mainnet snapshots are retained for review:

| Project path | Snapshot time (UTC) | Stored holders | Counted balance | Estimated credits |
| --- | --- | ---: | --- | ---: |
| `/p/okay-bears-mainnet-check` | 2026-11-21T14:37:37.693+00:00 | 3778 | 9858 | 112 |
| `/p/slerf-mainnet-check` | 2026-11-21T14:39:16.755+00:00 | 2108 | 999988685.328557998 | 7 |

For both projects the following checks passed against the running local app and configured Supabase project:

- Snapshot lock acquisition succeeds once, rejects concurrent acquisition, and releases correctly.
- Snapshot status is complete and persisted holder-row count matches the export.
- Authenticated CSV and JSON downloads return 200; JSON counts/totals and CSV row counts match storage.
- Logged-out export requests return 403.
- A stored positive-balance wallet is eligible with the correct exact amount; the excluded incinerator address is not eligible; invalid address input returns 400.
- Public project pages return 200 with project names, top-holder content, and the read-only notice.
- Snapshot-run status, estimated credits, and request counts match the exported results.
- Logout returns success.

The free token preview returned 2,108 holders and 7 estimated credits, and the stored snapshot count remained unchanged.

A separate concurrent database rate-limit test allowed exactly two requests and blocked the third for a limit of two. Supabase returned 206 for counted HEAD queries; the integration assertion now accepts both successful 200 and 206 responses.

The reproducible integration command is `npm run test:integration` with the local app running on port 3010. It uses real mainnet data and intentionally retains the two labeled projects and snapshots. Machine-readable reports remain under ignored `work/`.

Remaining verification limits: project pages containing real data and mobile layouts were not visually inspected because the browser connection timed out. A provider-outage banner and recovery sequence have not been exercised end to end; retry/refusal behavior is covered by unit tests. No claim is made that the user-supplied SLERF label independently authenticates the mint's brand, or that pool lists have been reviewed for production clients.

## Publication

The private GitHub repository https://github.com/Asmit12357/holderhost contains the implementation on `main`. No Vercel deployment was performed. Setup and deployment instructions are in README.md.
