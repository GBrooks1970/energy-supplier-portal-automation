# Annex: Validation Evidence, Dependency Audit, and Contract Matrix

[<- Back to Index](../00_CODE_REVIEW_Antigravity_Gemini_4_v1_20261214T1739Z.md) | [Next: Review Index ->](../00_CODE_REVIEW_Antigravity_Gemini_4_v1_20261214T1739Z.md)

**Reviewer:** AI assistant (Antigravity Gemini 4)  
**Date:** 2026-12-14T17:39Z  
**Reviewed Commit:** `8caff33bcf4fe5dee8534e08a16aaee697c5cc31` (`main` at `8caff33`)  
**Environment:** Windows (PowerShell), Node `v24.18.0`, npm `11.16.0`, .NET SDK `10.0.405`

---

## 1. Validation Commands Executed vs Skipped

### Executed (Read-Only / Non-Mutating)

| Check | Command | Exit Code | Empirical Result |
|---|---|---|---|
| TypeScript typecheck | `npm run typecheck` (`tsc --noEmit`) | `0` | Passed - 0 errors |
| OpenAPI 3.1 lint | `npm run lint:openapi` (`redocly lint openapi/energy-portal.v1.yaml`) | `0` | Passed - validated in 88 ms, 0 errors, 0 warnings |
| .NET 10 unit & integration tests | `npm run test:dotnet` (`dotnet test EnergyPortal.sln --configuration Release --verbosity minimal`) | `0` | Passed - 18 passed, 0 failed, 0 skipped (1 s) |
| Playwright test discovery (dry list) | `npx playwright test --list` | `0` | Passed - 42 tests discovered across 7 files and 6 projects |
| npm production audit | `npm audit --omit=dev` | `0` | Passed - `found 0 vulnerabilities` |
| npm full audit (incl. dev) | `npm audit` | `1` | Failed - 4 dev-only vulnerabilities (3 High, 1 Moderate) |
| NuGet vulnerability audit | `dotnet list EnergyPortal.sln package --vulnerable --include-transitive` | `0` | Passed - 0 vulnerable packages in `EnergyPortal.Api` and `EnergyPortal.Api.Tests` |
| npm outdated check | `npm outdated` | `1` | Reported 8 outdated packages (details below) |
| NuGet outdated check | `dotnet list EnergyPortal.sln package --outdated` | `0` | Reported 3 outdated test-project packages (details below) |
| Secret pattern scan | `git grep -n -i -E "(ghp_\|sk-\|AKIA\|BEGIN PRIVATE KEY\|client_secret\|api_key\|bearer )" -- ':!package-lock.json'` | `0` | 0 leaked secrets; all matches are synthetic `Bearer` header code/docs |
| GitHub PR / CI status check | `gh pr list --state all --limit 10` and `gh run list --limit 5` | `0` | PR #1 and PR #2 merged; PR #3 (`docs/energy-portal-backlog-v1`) open; last `main` run `46191631858` on `8caff33` succeeded in 1 m 42 s (2026-11-28); PR #3 run `49349029898` in progress at inspection time |

### Intentionally Skipped

- **`npm run build:web` (`vite build`):** Skipped to avoid writing build output into `src/EnergyPortal.Api/wwwroot/` (ignored by `.gitignore` but unnecessary for static review).
- **`npm run test:playwright` / `npm run verify` (live browser + ASP.NET `webServer`):** Skipped per lightweight review guidance so no live server or browser automation processes were started during this evidence-only review. The 42 Playwright tests were confirmed statically via `npx playwright test --list`, and the most recent `main` CI run on commit `8caff33` (`46191631858`) verified full `npm run verify` green on `ubuntu-latest`.
- **`k6 run perf/month-end-readings.k6.js`:** Skipped (requires live SUT server and local `k6` runtime; script inspected manually in full).

---

## 2. Dependency, Security, and Licence Audit

### npm Audit Findings (`package-lock.json`)

- **Production dependencies (`npm audit --omit=dev`):** `0` vulnerabilities (`react@19.3.1`, `react-dom@19.3.1`).
- **Development dependencies (`npm audit`):** `4` vulnerabilities (`3 High`, `1 Moderate`):
  - `@faker-js/faker <=10.4.0` - **High** - `GHSA-qxc2-j82w-r537` (arbitrary code execution via `helpers.fake`), transitive under `@redocly/respect-core <=2.51.0` -> `@redocly/cli <=2.33.2` (locked at `1.34.24`).
  - `@redocly/respect-core <=2.51.0` - **High** - depends on vulnerable `@faker-js/faker`.
  - `@redocly/cli <=2.33.2` - **High** - depends on vulnerable `@redocly/respect-core` and `glob`.
  - `glob <=14.0.5` - **Moderate** - `GHSA-c6wh-w8c3-cv3g` (absolute `ignore` pattern bypass when `root`/`cwd` path contains braces).
  - Recommended fix reported by npm: breaking major upgrade to `@redocly/cli@2.92.0`.

### Lockfile Freshness Snapshot

| Ecosystem | Package | Declared / Requested | Locked / Resolved | Latest | Notes |
|---|---|---|---|---|---|
| npm (prod) | `react` | `^19.1.0` | `19.3.1` | `19.3.1` | Current; 0 advisories |
| npm (prod) | `react-dom` | `^19.1.0` | `19.3.1` | `19.3.1` | Current; 0 advisories |
| npm (dev) | `@redocly/cli` | `^1.34.5` | `1.34.24` | `2.92.0` | Security-driven major upgrade (Risk 5) |
| npm (dev) | `@playwright/test` | `^1.52.0` | `1.65.1` | `1.66.0` | Minor behind |
| npm (dev) | `@vitejs/plugin-react` | `^4.4.1` | `4.7.0` | `6.3.1` | Major behind (non-security) |
| npm (dev) | `vite` | `^6.3.5` | `6.4.6` | `8.4.3` | Major behind (non-security) |
| npm (dev) | `typescript` | `^5.8.3` | `5.9.3` | `7.0.2` | Major behind (non-security) |
| npm (dev) | `js-yaml` | `^4.1.0` | `4.3.2` | `5.6.0` | Major behind (non-security) |
| npm (dev) | `@types/node` | `^22.15.0` | `22.20.5` | `26.6.12` | Major behind (non-security) |
| npm (dev) | `@types/react` | `^19.1.2` | `19.3.1` | `19.3.4` | Patch behind |
| npm (dev) | `yaml` | `^2.9.1` | `2.9.1` | `2.9.1` | Unused in repo (Risk 10) |
| NuGet (test) | `Microsoft.AspNetCore.Mvc.Testing` | `10.0.0` | `10.0.0` | `11.0.1` | Keep on `10.x` while TFM is `net10.0` |
| NuGet (test) | `Microsoft.NET.Test.Sdk` | `17.13.0` | `17.13.0` | `18.13.0` | Major behind (non-security) |
| NuGet (test) | `xunit.runner.visualstudio` | `3.0.2` | `3.0.2` | `4.0.2` | Major behind (non-security) |
| NuGet (test) | `xunit` | `2.9.3` | `2.9.3` | `2.9.3` | Current on xUnit v2 line |

### Security Surfaces and Licence

- **Committed secrets:** None detected. Synthetic local demo accounts (`alice.green@example.uk` / `GreenEnergy!2026`, `bob.wind@example.uk` / `WindPower!2026`) are intentional deterministic test data, though [App.tsx](../../../src/EnergyPortal.Web/App.tsx) (lines 130-131) pre-fills Alice's credentials without an explicit UI "Synthetic demo credentials" disclaimer.
- **Injection / input / transport surfaces:**
  - Multipart photo validation ([SolarPhotoValidator.cs](../../../src/EnergyPortal.Api/SolarPhotoValidator.cs)) safely restricts MIME, size (`<= 2 MiB`), magic bytes, and `Path.GetFileName` (mitigating path traversal).
  - React JSX auto-escaping protects against reflected XSS in rendered values (`photoFileName`, `tariffName`, error messages).
  - Open risks: global wildcard CORS (`Program.cs:6-10`) exposes local `/api/test/*` to cross-origin browser requests (Risk 2); unchecked solar integer multiplication allows arithmetic overflow (Risk 1); `localStorage` tokens are unrevoked on sign-out and `solarSummary` leaks across sessions (Risk 6).
- **Declared licence:** MIT License present in [LICENSE](../../../LICENSE) (Copyright (c) 2026 Gary Brooks, added in commit `8caff33`) and matched in [openapi/energy-portal.v1.yaml](../../../openapi/energy-portal.v1.yaml) (lines 10-12). [package.json](../../../package.json) sets `"private": true` with no `"license"` field (acceptable for a private root package, though adding `"license": "MIT"` aligns it with `LICENSE`).

---

## 3. OpenAPI Schema and Endpoint Coverage Matrix

| Endpoint | Methods | xUnit Tested | Playwright API Tested | Ajv Schema Checked | Notable Drift / Gap |
|---|---|---|---|---|---|
| `/health` | `GET` | Yes | Yes (`@smoke`) | **No** (`HealthResponse`) | OpenAPI declares unreachable `'400'`; test hardcodes `environment: 'Testing'` |
| `/api/auth/login` | `POST` | Yes | Indirect (fixture) | **No** (`LoginResponse`) | No Playwright negative login API or UI test |
| `/api/accounts/{accountId}` | `GET` | Yes | Yes (`@smoke`) | Yes (`AccountSummary`) | OpenAPI omits `503`/`504` from `tariff-lookup` fault |
| `/api/accounts/{accountId}/readings` | `GET`, `POST` | Yes | Yes | Yes (`ReadingListResponse`, `MeterReading`) | OpenAPI omits `504`; 6-digit rollover throws HTTP 500; no `gas` test |
| `/api/accounts/{accountId}/statements` | `GET` | Yes | Yes (`@smoke`) | Yes (`StatementListResponse`) | None beyond open `additionalProperties` |
| `/api/accounts/{accountId}/payments` | `POST` | Yes | Yes | Yes (`PaymentReceipt`) | Min/max bounds and token length untested; `403` untested |
| `/api/quotes` | `POST` | Yes | Yes | Yes (`QuoteResponse`) | `hasEv`/`hasHeatPump` dead inputs; OpenAPI omits `504` |
| `/api/accounts/{accountId}/tariff-switch` | `POST` | Yes | **No** | **No** (on switch route) | Omitted from `phase2-api.spec.ts`; drops regional standing charge |
| `/api/accounts/{accountId}/usage` | `GET` | Yes | Yes | Yes (`UsageAnalyticsResponse`) | `422` invalid granularity tested in xUnit only |
| `/api/accounts/{accountId}/direct-debit` | `GET`, `PUT` | Yes | Yes | Yes (`DirectDebitArrangement`) | `422` ProblemDetails not Ajv-checked; `PUT` `403` untested |
| `/api/accounts/{accountId}/solar-export` | `GET` | Yes | Yes | Yes (`SolarExportSummary`) | None beyond open `additionalProperties` |
| `/api/accounts/{accountId}/solar-export/submissions` | `POST` | Yes | Yes | Yes (`SolarExportSubmission`) | OpenAPI omits `504` and upper bounds; JPEG/WebP/empty/oversized untested |
| `/api/test/reset` | `POST` | Yes | Yes (fixture/smoke) | **No** (`TestControlResponse`) | Called by `@smoke`, contradicting read-only README claim |
| `/api/test/faults` | `GET`, `POST`, `DELETE` | Yes | Yes | **No** (`FaultRule`, `FaultListResponse`, `TestControlResponse`) | `malformed-json` returns valid 503 JSON; wildcard CORS applies |

---

[<- Previous: Migration Plans](../07_MIGRATION_PLANS.md) | [Back to Index](../00_CODE_REVIEW_Antigravity_Gemini_4_v1_20261214T1739Z.md)
