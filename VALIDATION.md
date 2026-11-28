# Validation record — updated 2026-11-22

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

A controlled provider-failure and recovery test passed: a local instance using an intentionally invalid Helius key received a real HTTP 401, displayed the failure banner, preserved the existing snapshot, and continued serving stored eligibility results. Restarting with the unchanged real credentials produced a new successful snapshot and cleared the banner (2026-11-21T14:46:21.817Z). This was a deliberate credential-failure test, not an actual Helius outage. No claim is made that the user-supplied SLERF label independently authenticates the mint's brand, or that pool lists have been reviewed for production clients.

## Publication

The private GitHub repository https://github.com/Asmit12357/holderhost contains the implementation on `main`. Production deployment completed on 2026-11-22 at https://holderhost.vercel.app, in Vercel project `maximus20/holderhost`. The Vercel production build passed. Deployment ID: `dpl_Eg75ktTsuAiQ56yqyC631XiTuAPE`. Setup and deployment instructions are in README.md.

Production HTTP smoke checks passed: homepage and both real-data project pages returned 200; admin login set HttpOnly and Secure cookies; stored positive-balance eligibility matched the exact exported amount; authenticated JSON export succeeded with matching holder counts; logged-out export returned 403; logout succeeded. These production checks reused the persisted mainnet snapshots and did not perform a new production snapshot run.

The live token project was visually checked at a 390 by 844 mobile viewport. The page had no horizontal overflow (document width 375, viewport 390). Submitting an actual stored holder through the browser displayed an eligible result with exact balance `138305487.958610700`. The temporary viewport override was reset afterward. The local NFT page was also inspected on mobile; full cross-browser/device coverage has not been performed.

## Public-page polish and exclusion validation (26–27 November 2026)

Implemented on `fix/phase-1-bug-hunt`. Schema migration 004 was applied successfully through the signed-in Supabase SQL editor. SLERF was named `SLERF` and marked `is_sample=true`. No manual exchange/team exclusions were invented.

Preview: https://holderhost-git-fix-phase-1-bug-hunt-maximus20.vercel.app/p/slerf-mainnet-check (existing Vercel sign-in protection). Verified deployment: `holderhost-ij3lhoojc-maximus20.vercel.app`. Production alias was not redeployed.

### Real SLERF snapshot

- Snapshot: `c404a755-40b7-422a-9fa1-b6f310a8e4b0` at `2026-11-26T04:51:21.597+00:00`.
- Counted holders: **2,092**.
- Counted supply: **923554011.205151876** (display: **923,554,011.21**).
- Top-10 share of counted supply: **41.071930%** (display: **41.07%**).
- Thirteen funded pool wallets excluded; excluded supply **76,434,674.123406122**. The system and incinerator addresses had zero balance.
- Run consumed 29 estimated credits and took 22.964 seconds. These are observations, not fixed expected values.

| Excluded public wallet | Exact excluded balance | Reason |
|---|---:|---|
| `11111111111111111111111111111111` | 0.000000000 | Standard burn address |
| `1nc1nerator11111111111111111111111111111111` | 0.000000000 | Standard burn address |
| `HLnpSz9h2S4hiLQ43rnSD9XkcUThA7B8hQMKmDaiTLcC` | 45708988.615930848 | Program-derived pool authority for Meteora DAMM v2 (cpamdpZCGKUy5JxQXB4dcpGPiikHawvSWAd6mEn1sGG) |
| `GqH6Je8bNuuCtG2hCnpCWCda9ELGNX9x49NqHXb6xNs2` | 2.264394501 | Owner account belongs to Meteora DLMM (LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo) |
| `EGjeFn9vEXEm7fuwK3d48TkNbPFHRakjrLcZTfYsGuir` | 9.786764276 | Owner account belongs to Orca Whirlpool (whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc) |
| `B4LwLm5N9XrY7ymL5psJifv2zysnNooPJnAt5NG6RBkE` | 1387.765962186 | Owner account belongs to Meteora DLMM (LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo) |
| `8cZgoNY3gQujc5h4x2TPg9oZyK3Z1ra2nMvn4nLbPWYE` | 78154.289972492 | Owner account belongs to Meteora DLMM (LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo) |
| `6RJePHREXq6SyyypWzdtA6ncLb2bx5BcYmpwaotT8BeR` | 30635239.591185832 | Owner account belongs to Orca Whirlpool (whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc) |
| `7MbPxRpAELUtVCoHdCanjPm933m5qC3kkdVAmSaHr4Y6` | 4311.181162103 | Owner account belongs to Meteora DLMM (LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo) |
| `Fbk3q4icPibrNREvWWJTFQ2wifXRFqNF4tTzJPDciJ1` | 4825.738396483 | Owner account belongs to Meteora DLMM (LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo) |
| `8XAogG6CHPpgRcYGw2y1Byg9nrh6eEHaTkVCZVyRkzFe` | 12.425593891 | Owner account belongs to Meteora DLMM (LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo) |
| `DnR7BpteGqFYq6cuqMQwqAaVEGnjM9mFysrTPXqJTnPy` | 0.784978515 | Owner account belongs to Meteora DLMM (LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo) |
| `84bxScwCL84xBLMpFCNbmCkAYn2TPt2XvmKXD2HzQQuv` | 1597.536518152 | Owner account belongs to Meteora DLMM (LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo) |
| `5tX3fsVLyuFS277LH4YX8a8mT9yz6F9J8qqjBi7n2TXW` | 141.168363142 | Owner account belongs to Orca Whirlpool (whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc) |
| `DFUKFvgMAgWjsk5uRtJ8imstF2EV4MwAuLSZHaj7iHgh` | 2.974183701 | Owner account belongs to Orca Whirlpool (whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc) |

### Checks actually executed

- 63 deterministic tests passed; lint, TypeScript and production build passed. A preliminary build caught a nullable value in an ignored verification script; corrected and rebuilt successfully.
- Persisted CSV and JSON downloaded from private storage: 2,092 unique counted holders, exact BigInt total reconciliation, exclusion audit equality, and no excluded addresses among counted holders.
- Browser: title/sample badge, local timestamp, invalid-address message, excluded pool result, counted balance/rank, copy button, 10-to-100 expansion and excluded-wallet toggle verified.
- Built admin: logged-out rule change denied; authenticated holder review, optional labels and automatic exclusions rendered. HTTP-origin login was correctly rejected by the production HTTPS requirement; verified with HTTPS-origin semantics and logged out.
- Deployed preview: HTTP 200 page with expected title, real supply, concentration and trust notice. API: excluded pool HTTP 200, included holder HTTP 200 with exact amount and rank, invalid address HTTP 400.
- Program-owned accounts resolved in batches of 100. Shared authorities for Raydium v4/CPMM and Meteora DAMM v2 are derived from official seeds, because account ownership alone misses system-owned or unallocated PDAs.
- Unknown protocols and exchange/team beneficial ownership still require manual review. This is a non-atomic observation over live mainnet reads. Display rounding does not alter stored amounts or exports.

## Day 6 — 28 November 2026

- 92 automated tests passed, including 19 payment tests and sample noindex metadata. Payment cases cover exact USDC, SOL ±3% boundaries, wrong mint/recipient/program, failed/unavailable transactions, out-of-window payments, changed token owners, unsafe numeric values, stale prices, finalized RPC commitment and disabled configuration. The payment subset was rerun after adding the disabled-API assertion; all 19 passed.
- Lint, TypeScript and optimized Next.js builds passed. UTC timestamps were also checked through server rendering before hydration.
- All six migrations applied to isolated native PostgreSQL. Eight concurrent founding reservation attempts yielded exactly five reservations. Duplicate signature/quote constraints, releasing rejected reservations, concurrent verification capped at five, and denied anonymous table/RPC access passed.
- The production build ran against isolated PostgreSQL + PostgREST with explicitly mocked Helius responses. Verified the enabled payment page and QR generation, quote object serialization, valid submission persistence, unavailable transaction remaining pending, duplicate rejection, authenticated manual review, and no automatic project creation. Also verified admin sample creation, noindex, the exact non-affiliation banner and readable UTC timestamp. Test records existed only in the isolated database.
- The first integration attempt used a build containing the production NEXT_PUBLIC_SUPABASE_URL, so fixture credentials were rejected. Rebuilding with the isolated URL resolved the test-harness configuration. No production payments were created.
- Production read-only checks confirmed migration 006 tables exist, are readable with the server role, and contain zero rows; SLERF remains flagged as a sample.
- HOLDERHOST_PAY_ADDRESS is intentionally unset. Payment collection stays closed until the owner supplies the receiving address and redeploys. No funds were sent, no transactions signed, and no genuine paid submission was available for end-to-end mainnet payment verification. CoinGecko availability remains an external dependency for SOL quotes; stale/unavailable prices fail closed.
