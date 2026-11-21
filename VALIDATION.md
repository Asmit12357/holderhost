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

## Supabase configuration check

The configured server secret authenticates successfully. However, actual REST column queries return `PGRST205` for all six application tables, the bucket list is empty, and `take_rate_limit` returns `PGRST202`. Both schema migrations still need to be applied. An initial HEAD-only diagnostic reported success because it checked a missing response error without checking HTTP status; follow-up GET queries established the schema is absent.

The updated admin password meets the required 16-character minimum. A local login attempt reaches the database-backed rate limiter and is blocked by the missing migrations; no session is issued. A localhost/127.0.0.1 origin-check mismatch found during this check was fixed, with regression tests for valid hosts, cross-site origins, mismatched ports, and missing headers. No credential values were printed or committed.

Database permissions, distributed rate-limit execution, persistence, storage exports, the authenticated dashboard, eligibility lookups against stored snapshots, and provider-failure banners still need end-to-end verification after migrations. Project pages containing real data and mobile layouts have not been visually verified.

## Publication

The private GitHub repository https://github.com/Asmit12357/holderhost contains the implementation on `main`. No Vercel deployment was performed. Setup and deployment instructions are in README.md.
