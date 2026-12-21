---
version: 1
created: 2026-12-15T20:24Z
updated: 2026-12-21T16:33Z
project: energy-supplier-portal-automation
type: implementation-plan
item: ESP-MAINT-01
status: implemented
approved: "2026-12-16"
approved-by: Gary Brooks
merge-authority: owner
delivered: "2026-12-21"
delivered-by: Antigravity under Gary Brooks authority
pull-request: https://github.com/GBrooks1970/energy-supplier-portal-automation/pull/5
merge-commit: d789e7d3f65756a08b0dfdabd6b33b99d6a3ebb5
language: en-GB
---

# Implementation plan: ESP-MAINT-01 - Review remediation, security hardening, and governance adoption

**Goal.** Execute one consolidated Tranche 1 maintenance cycle under approved portfolio umbrella plan `XPS-01 v1` (Decisions D1, D2, D6, and 2026-12-14 owner interview decisions A3 and A4) to resolve `ESP-MAINT-01` in [docs/backlog.md](../backlog.md) and remediate the triaged findings (`Risks 1-10`) from the merged [Antigravity Gemini 4 v1 code review](../../.review/CODE_REVIEW_Antigravity_Gemini_4_v1_20261214T1739Z/01_EXECUTIVE_SUMMARY.md), hardening domain arithmetic, fault injection, local-only CORS, OpenAPI 3.1 / Ajv 2020-12 contracts, CI and weekly dependency auditing, React state management, Playwright test reliability, and public-repository governance.

  - **In scope:**
    - **Domain arithmetic, meter rollover, and boundary validation (`Risk 1`, HIGH; owner decision A4-1):** Support 6-digit meter rollover (`1_000_000` modulus) alongside 5-digit rollover (`100_000` modulus) in `BillingCalculator.cs` and `EnergyStore.cs` with zero unhandled HTTP 500 paths, enforce upper bounds (`<= 999_999` kWh) and `checked` arithmetic on Solar FiT and billing calculations so 32-bit integer wrap cannot occur, and reject backdated readings (`readingDate < previous.ReadingDate`) with `422 READING_DATE_BEFORE_PREVIOUS`.
    - **Honest `malformed-json` fault injection and CORS tightening (`Risk 2`, HIGH; owner decision A4-2):** Change `"malformed-json"` in `FaultStore.cs` to return genuinely unparseable body bytes (`502 Bad Gateway`, `Content-Type: application/json`, truncated JSON body), prove `JSON.parse` failure and graceful SPA degradation in `tests/resilience/fault-resilience.spec.ts` and xUnit, and replace global wildcard CORS (`AllowAnyOrigin()`) in `Program.cs` with explicit local-loopback dev/test origins plus non-loopback `Origin` rejection on `/api/test/*` in `LocalOnlyGuard.cs`.
    - **Public-repository hygiene and lifecycle governance adoption (`Risk 3`, HIGH; owner decision A4-3):** Redact local Windows workstation paths (`d:\_CLAUDE_COWORK\...`, `E:\_DockerData`) and stale `(private)` visibility labels in the two committed walkthroughs under `docs/walkthroughs/` via an explicit dated repair note authorised under A4; expand `README.md` with prerequisites, individual lane commands, synthetic demo credentials, honest disclosure of Chromium-backed `mobile-iphone` emulation, and a standalone `## Development Workflow` section; add `docs/templates/implementation-plan.template.md` and `docs/project-contract.md`; update `docs/backlog.md` (v2) to record all triaged findings and formally park/close the optional Toxiproxy Docker profile (per A4).
    - **OpenAPI 3.1 contract alignment and strict `Ajv2020` validation (`Risk 4`, MEDIUM; owner decision A4-4):** Remove dead `QuoteRequest.hasEv` and `QuoteRequest.hasHeatPump` from `openapi/energy-portal.v1.yaml`, `Models.cs`, and tests (per A4); close component schemas (`additionalProperties: false` and `unevaluatedProperties: false` on `FaultRule`); add `maximum: 999999` on solar inputs and `pattern` constraints on `quarter` and `photoSha256`; align `502`/`503`/`504`/`409` responses across faultable/idempotent routes; remove unreachable `400` on `/health`; update `info.summary` and `info.version`; re-enable `security-defined` in `redocly.yaml` with explicit `security: []` on public/test routes; upgrade `tests/contracts/openapiValidator.ts` to `Ajv2020` (`ajv/dist/2020`) with operation-level status, `Content-Type`, and schema checks covering all 23 schemas and `POST /tariff-switch`.
    - **Dev-toolchain audit repair, CI hardening, and weekly scheduled audit (`ESP-MAINT-01` / `Risk 5`, MEDIUM; `Risk 10`, LOW; owner decisions D6 and A4-5):** Upgrade `@redocly/cli` (`^1.34.5` locked `1.34.24` -> `^2.93.0`) to clear all 4 dev-only `npm audit` advisories (3 High, 1 Moderate), remove unused `yaml` (`^2.9.1`) from `package.json`, add `"license": "MIT"`, add a fail-closed NuGet audit evaluator (`scripts/check-dotnet-audit.mjs`) plus unit negative control, harden `.github/workflows/ci.yml` (`permissions`, `concurrency`, `timeout-minutes`, 40-character SHA-pinned actions, audit gates, non-failure-only report upload and summary), and add `.github/workflows/dependency-audit.yml` + `docs/dependency-audit-policy.md` (weekly Monday 06:00 UTC schedule auditing npm and `.NET` NuGet).
    - **React state fixes, test-suite quality, idempotency, regional tariff parity, and VAT documentation (`Risks 6-8`, MEDIUM; targeted `Risk 9`, LOW; owner decision A4-6):** Fix `handleSignOut()` cross-account state leak (keyed dashboard reset + best-effort `POST /api/auth/logout`), decouple `usageGranularity` from `loadAccountData` to eliminate the 7-request fetch cascade and Direct Debit input clobbering, add `Number.isNaN` guards in `handleUpdateDirectDebit`, replace `Date.now()` idempotency keys with `crypto.randomUUID()`, add per-panel safe JSON parsing and dynamic solar defaults; make `@smoke` genuinely read-only (`readOnlySession` without `POST /api/test/reset`), await full dashboard hydration in `authenticatedPage` before `S2` axe runs, align `S6`/`S7` a11y test coverage with titles, inject `.NET` `TimeProvider` (with deterministic test clock) and centralise shared test fixtures/constants, scope `PortalPage` banner locators per card, enforce `409 Conflict` idempotency payload-fingerprint checks, preserve regional standing charge and off-peak rate on `POST /tariff-switch`, document UK 5% VAT truncation vs monthly half-up rounding, and close key uncovered test branches (gas readings, HTTP/UI rollover, JPEG/WebP/empty/oversized solar photos, payment bounds, negative credit formatting, and UI sign-in/sign-out).
  - **Excluded:**
    - Optional Toxiproxy Docker Compose profile (formally parked and closed in `docs/backlog.md` per owner decision A4).
    - Adding Playwright WebKit browser installation or CI jobs (`mobile-iphone` remains Chromium viewport/UA emulation and is disclosed honestly in `README.md` per A4).
    - Non-security major toolchain upgrades (`vite` 8, `typescript` 7, `@vitejs/plugin-react` 6, `js-yaml` 5, `@types/node` 26, `Microsoft.NET.Test.Sdk` 18, `xunit.runner.visualstudio` 4).
    - Modifying immutable `.review/` artefacts.
    - Autonomous PR merging (owner retains explicit merge authority for every PR).
  - **Acceptance criteria:**
    - `npm audit --omit=dev`, `npm audit --audit-level=high`, full `npm audit`, and fail-closed `node scripts/check-dotnet-audit.mjs` all exit `0` with `0` reported vulnerabilities.
    - `npm run verify` exits `0` locally and in PR CI on Node `24` and `.NET 10`, executing `typecheck`, `lint:openapi` (under `@redocly/cli` 2.x with `security-defined` enabled), `build:web`, `test:dotnet` (expanded xUnit suite, 0 warnings/skips), `test:playwright` (all 6 projects, expanded suite, 0 skips), and audit/negative-control checks.
    - `npm run test:smoke` executes zero calls to `POST /api/test/reset` and passes against both `Testing` and non-`Testing` environment names.
    - Every mandatory failing negative control in the Verification section fails deterministically on its injected fault and passes cleanly on the repaired codebase.
    - Both `.github/workflows/ci.yml` and `.github/workflows/dependency-audit.yml` pass on the PR; after owner-authorised merge, `main` CI passes and paired handover `v2` is recorded in the parent support repository.

## Evidence gathered before planning

All checks below ran read-only on 2026-12-15 against `energy-supplier-portal-automation` `main` at `d06e5fcf8fe32be271909707939a5eb0bd1c2325` (`d06e5fc`) on Windows with Node `v24.18.0`, npm `11.16.0`, and `.NET SDK 10.0.405`. No repository files, lockfiles, dependencies, or Git refs were mutated during evidence gathering.

| Finding | Consequence for the plan |
|---|---|
| `git status` confirmed clean `main` up to date with `origin/main` at `d06e5fc` (PR #3 `docs/backlog.md` merged at `a1f622d`, CI run `49396512177` green; PR #4 `Antigravity_Gemini_4_v1` review merged at `d06e5fc`, CI run `49396652437` green); `gh pr list --state open` returned `[]`. | Clean starting baseline. The missing `docs/backlog.md` portion of Risk 3 is already resolved on `main`, and `registry.yml` is already updated to `status: active` (PR #155). |
| Live read-only `npm audit --omit=dev --package-lock-only` exited `0` (`found 0 vulnerabilities`; `react@19.3.1`, `react-dom@19.3.1`). Live `npm audit --package-lock-only` exited `1` with `4 vulnerabilities (1 moderate, 3 high)`: `@faker-js/faker` (`7.6.0`, `<=10.4.0`, High, `GHSA-qxc2-j82w-r537`), `@redocly/respect-core` (`1.34.24`, `<=2.51.0`, High), `@redocly/cli` (`1.34.24`, `<=2.33.2`, High), and `glob` (`7.2.3`, `<=14.0.5`, Moderate, `GHSA-c6wh-w8c3-cv3g`). npm reports fix via `@redocly/cli@2.93.0`. | Upgrade `@redocly/cli` to `^2.93.0`, remove unused `yaml@2.9.1` (`package.json` L33), verify `redocly.yaml` with 2.x, and enforce `npm audit` in both `ci.yml` and weekly `dependency-audit.yml`. |
| Live read-only `dotnet list EnergyPortal.sln package --vulnerable --include-transitive` exited `0` with `0` vulnerable packages in `EnergyPortal.Api` and `EnergyPortal.Api.Tests`. Note that `dotnet list ... --vulnerable` exits `0` even when vulnerabilities exist unless JSON output is parsed. | Add a small fail-closed script (`scripts/check-dotnet-audit.mjs`) parsing `dotnet list ... --format json` (modelled on Sudoku's DR-048 audit pattern) with a negative-control test proving non-zero exit on a simulated vulnerable package. |
| Verified `src/EnergyPortal.Api/BillingCalculator.cs` L12-28 (`MeterDialModulus = 100_000`; throws `InvalidOperationException` when `previousKwh >= 100_000`), `EnergyStore.cs` L242-282 (accepts `valueKwh <= 999_999`; clamps backdated `periodDays = Math.Max(1, ...)`), and `EnergyStore.cs` L588-615 (unchecked 32-bit `int` multiplication with no upper bound on `generationKwh`/`exportKwh`). Existing xUnit test `DomainAndResilienceTests.cs` L48-52 asserts 5-digit rollover `99_950 -> 50 = 100`. | Implement dial-tier rollover (`100_000` for 5-digit `< 100_000`, `1_000_000` for 6-digit `100_000..999_999`, see Q-1), reject `parsedDate < prevDate` with `422 READING_DATE_BEFORE_PREVIOUS`, enforce `<= 999_999` solar ceiling, and wrap monetary arithmetic in `checked` blocks. |
| Verified `src/EnergyPortal.Api/FaultStore.cs` L127-132 (`"malformed-json"` emits valid 503 `ProblemDetails`) and `Program.cs` L6-10 (`AllowAnyOrigin().AllowAnyHeader().AllowAnyMethod()` globally across `/api/test/*`). | Return truncated unparseable JSON (`502 Bad Gateway`, `application/json`, `"{malformed-json-truncated"`) for `"malformed-json"`, tighten CORS to explicit loopback dev/test origins, and reject non-loopback `Origin` headers inside `LocalOnlyGuard.cs`. |
| Verified `openapi/energy-portal.v1.yaml` (989 lines): zero `additionalProperties`, dead `QuoteRequest.hasEv`/`hasHeatPump` (L785-790, `Models.cs` L59-60, unused in `QuoteCalculator.cs`), unreachable `400` on `/health` (L51-52), missing `502`/`503`/`504` on faultable routes, stale `info.summary` `(Phase 0 / MVP)` (L5), `redocly.yaml` L5 `security-defined: off`. Verified `node_modules/ajv/dist/2020.js` (`ajv@8.20.0`) exists locally. | Reconcile OpenAPI 3.1 contract, close schemas (`additionalProperties: false`; `unevaluatedProperties: false` on `FaultRule`), remove `hasEv`/`hasHeatPump`, re-enable `security-defined` with explicit `security: []`, and upgrade `openapiValidator.ts` to `Ajv2020` with full operation-level checks. |
| Verified `src/EnergyPortal.Web/App.tsx` (1,086 lines): `handleSignOut` L286-295 omits `solarSummary`, `quoteResult`, and all banners; `loadAccountData` L203-257 depends on `usageGranularity`, firing 7 HTTP requests and clobbering Direct Debit edits on tab click; `handleUpdateDirectDebit` L456-457 lacks `Number.isNaN` guard; `Date.now()` idempotency keys at L145/152/182/337/381/520; hardcoded Alice solar defaults L179-180. | Extract typed API/format helpers (`src/EnergyPortal.Web/api.ts`), isolate authenticated state inside `<AuthenticatedDashboard key={session.accountId} />` with server-side `POST /api/auth/logout`, separate `loadUsage` from `loadAccountData`, add `Number.isNaN` guards, per-panel JSON error handling, `crypto.randomUUID()`, and dynamic solar defaults. |
| Verified `tests/fixtures/portalFixtures.ts` (`customerSession` calls `POST /api/test/reset` for `@smoke`; `authenticatedPage` waits only for `Account overview` heading), `tests/e2e/health.smoke.spec.ts` (hardcodes `environment: 'Testing'`, unguarded fault teardown), `tests/a11y/accessibility.spec.ts` (`S6` never authenticates; `S7` scans error state only), `playwright.config.ts` (`reuseExistingServer: !process.env.CI`, Chromium-backed `mobile-iphone`), and 6 files hardcoding `'2026-11-24'`. | Add `readOnlySession` fixtures for `@smoke`, await hydrated dashboard signals in `authenticatedPage`, align `S6`/`S7` + add populated solar table scan, inject `.NET` `TimeProvider` with `ENERGY_PORTAL_FIXED_UTC`, scope `PortalPage` card banners, make `reuseExistingServer` opt-in, and disclose Chromium `mobile-iphone` emulation in `README.md`. |
| Verified `docs/walkthroughs/2026-11-24_*.md` (L4-5, L50, L54) and `2026-11-25_*.md` (L4-5) contain `d:\_CLAUDE_COWORK\...`, `E:\_DockerData`, and `(private)`. Verified `tools/ci/check_lifecycle.py` requires `## Development Workflow` referencing `docs/backlog.md` and `docs/implementation-plans/_index.md`. Resolved exact 40-char GitHub Actions commit SHAs live via `gh api` on 2026-12-15. | Apply A4-authorised redactions with explicit dated repair notes, adopt full standalone `Development Workflow` + `docs/templates/implementation-plan.template.md` + `docs/project-contract.md`, and pin all CI and weekly audit actions to verified 40-char SHAs. |

## Proposed design

### 1. Domain arithmetic, rollover, idempotency, regional tariffs, and time determinism (`Risks 1, 7, 8`)

- **Meter rollover and backdated readings (`src/EnergyPortal.Api/BillingCalculator.cs`, `EnergyStore.cs`):**
  - Replace single `MeterDialModulus = 100_000` with explicit `FiveDigitDialModulus = 100_000` and `SixDigitDialModulus = 1_000_000` (keeping `MaxMeterReadingKwh = 999_999`).
  - Under Q-1 Option (a) (recommended): when `currentKwh < previousKwh` and `isRollover` is `true`, use `FiveDigitDialModulus` when `previousKwh < FiveDigitDialModulus` (preserving existing 5-digit UK meter behaviour `99_950 -> 50 = 100 kWh`) and `SixDigitDialModulus` when `previousKwh >= FiveDigitDialModulus && previousKwh < SixDigitDialModulus` (handling 6-digit rollover cleanly, e.g. `999_950 -> 50 = 100 kWh` and `120_000 -> 50 = 880_050 kWh`). Validate bounds in `EnergyStore.SubmitReading` before calling `BillingCalculator` so `InvalidOperationException` can never escape as HTTP 500; return `422 INVALID_ROLLOVER` if a rollover request violates dial bounds.
  - *Alternative considered:* Unconditional `1_000_000` modulus for all readings (Q-1 Option b). Simpler formula, but changes `99_950 -> 50` from `100 kWh` to `900_100 kWh` and breaks the documented 5-digit rollover expectation.
  - Reject backdated readings where `parsedDate < prevDate` with `422` (`READING_DATE_BEFORE_PREVIOUS`), preserving `periodDays = Math.Max(1, parsedDate.DayNumber - prevDate.DayNumber)` for same-day or forward dates.
- **Solar FiT ceiling and overflow-proof arithmetic (`BillingCalculator.cs`, `EnergyStore.cs`):**
  - Enforce `0 <= generationKwh <= 999_999` and `0 <= exportKwh <= 999_999` in `EnergyStore.SubmitSolarExport` (returning `422 INVALID_READING_FORMAT`), matching new OpenAPI `maximum: 999999` bounds.
  - Perform all billing and FiT monetary multiplications and additions inside `checked { ... }` blocks (with explicit overflow guard returning `422 ARITHMETIC_OVERFLOW` if an impossible extreme balance combination ever exceeded `int.MaxValue`).
  - Document the UK 5% domestic VAT rounding rule explicitly in `BillingCalculator.cs`, `QuoteCalculator.cs`, and `openapi/energy-portal.v1.yaml`: invoice VAT truncates down to whole pence (`(subtotalPence * 5) / 100`, aligned with HMRC VAT Notice 700 section 17.5), whereas indicative monthly quote estimates use integer half-up rounding (`(annualPence + 6) / 12`).
- **Idempotency payload fingerprinting (`EnergyStore.cs`, `Program.cs`):**
  - Store `(string PayloadFingerprint, TResponse Response)` in `_readingIdempotency`, `_paymentIdempotency`, and `_solarIdempotency`, computing a deterministic SHA-256 hex fingerprint over canonical request fields (including `photo.Sha256Hex` for solar submissions).
  - Matching key + matching fingerprint returns the cached `201` response; matching key + different fingerprint returns `409 Conflict` (`IDEMPOTENCY_KEY_CONFLICT`, `application/problem+json`).
  - Keep `SolarPhotoValidator.ValidateAsync` before `SubmitSolarExport` so `photo.Sha256Hex` participates in the payload fingerprint (preventing silent acceptance if a caller retries the same `Idempotency-Key` with a different meter photo), and document that validation order explicitly.
- **Regional tariff switch parity (`Models.cs`, `QuoteCalculator.cs`, `EnergyStore.cs`):**
  - Store `Postcode` (defaulting Alice to `"M1 1AE"` with `0p` adjustment so seeded `60p/day` and `GBP 89.10` math remain unchanged, and Bob to `"SW1A 1AA"`) and `OffPeakRatePence` on `EnergyAccountState` and `AccountSummary`.
  - Add optional `string? Postcode = null` on `TariffSwitchRequest` (validated with `UkPostcodeRegex` when supplied, returning `422 INVALID_POSTCODE` if malformed). `QuoteCalculator.LookupTariff(tariffCode, postcode)` applies the exact same `ResolveRegion` standing-charge adjustment (`+2p` South West, `-3p` London, `0p` elsewhere) and off-peak unit rate (`9p` Smart EV, `14p` Heat Pump, `24p` Fixed) used by `QuoteCalculator.Calculate`.
  - When `App.tsx` switches from a calculated quote card, it passes `postcode: quoteResult.postcode`, ensuring quote-to-account parity to the penny.
- **Deterministic clock via `.NET` `TimeProvider` (`EnergyStore.cs`, `FaultStore.cs`, `Program.cs`):**
  - Inject `TimeProvider` (registered in `Program.cs`: reads optional `ENERGY_PORTAL_FIXED_UTC` ISO-8601 UTC timestamp ONLY in `Testing`/`Development`, falling back to `TimeProvider.System` otherwise) into `EnergyStore`, `FaultStore`, and `/health`.
  - Configure `ENERGY_PORTAL_FIXED_UTC: '2026-11-24T12:00:00Z'` in `playwright.config.ts` `webServer.env` and xUnit `WebApplicationFactory` helpers, and centralise `TEST_READING_DATE = '2026-11-24'` in `tests/fixtures/testData.ts` so wall-clock dates never break future-date checks or 30-day billing tests.

### 2. Genuine `malformed-json` fault, token logout, and local-only CORS (`Risks 2, 6`)

- **Genuine malformed payload (`src/EnergyPortal.Api/FaultStore.cs`):**
  - Replace lines 127-132 (`Results.Problem` 503) with `Results.Text("{malformed-json-truncated", "application/json", statusCode: StatusCodes.Status502BadGateway)`.
  - This emits `502 Bad Gateway` with `Content-Type: application/json` and an unparseable truncated JSON body so any consumer invoking `JSON.parse` or `res.json()` throws a genuine `SyntaxError`.
- **Token revocation (`EnergyStore.cs`, `Program.cs`):**
  - Add `RevokeToken(string? authorizationHeader)` removing the bearer token from `_tokens`, exposed as `POST /api/auth/logout` returning `204 No Content` (requiring valid Bearer auth, returning `401` otherwise).
- **Tightened CORS and `LocalOnlyGuard` (`Program.cs`, `LocalOnlyGuard.cs`):**
  - Remove global `AllowAnyOrigin().AllowAnyHeader().AllowAnyMethod()`.
  - Register named CORS policy `"LocalDevCors"` allowing ONLY explicit local loopback origins (`http://localhost:5173`, `http://127.0.0.1:5173`, `http://localhost:5085`, `http://127.0.0.1:5085`) with explicit methods (`GET`, `POST`, `PUT`, `DELETE`) and headers (`Authorization`, `Content-Type`, `Idempotency-Key`), enabled only when `!app.Environment.IsProduction()` on non-test routes (or disabling CORS explicitly on `testGroup` with `.DisableCors()`).
  - In `LocalOnlyGuard.IsAllowed`, additionally inspect `context.Request.Headers.Origin`: if an `Origin` header is present, require it to parse as an `http` loopback URI (`localhost`, `127.0.0.1`, `[::1]`); reject any third-party `Origin` (e.g. `https://evil.example`) with `403 TEST_CONTROL_FORBIDDEN`.
  - *Security note:* Closes cross-origin browser access to `/api/test/*` from third-party tabs while keeping local Vite (`5173`), API static serving (`5085`), and Playwright API/browser requests working seamlessly.

### 3. OpenAPI 3.1 contract and strict `Ajv2020` validation (`Risk 4`)

- **Contract alignment (`openapi/energy-portal.v1.yaml`, `redocly.yaml`):**
  - Update `info.summary` to `Contract-first API for the Energy Supplier Portal SUT` and `info.version` to `1.0.0`; document 5-/6-digit meter rollover and UK 5% VAT truncation rules in `info.description` and schema descriptions.
  - Remove `hasEv` and `hasHeatPump` from `QuoteRequest` (per owner decision A4).
  - Add `offPeakRatePence` (`type: integer`, `minimum: 1`) to `AccountSummary`, optional `postcode` to `TariffSwitchRequest`, `POST /api/auth/logout`, and `409 Conflict` (`ConflictProblem` referencing `ProblemDetails`) on `POST /readings`, `POST /payments`, and `POST /solar-export/submissions`.
  - Add `BadGatewayMalformedResponse` (`502`) and align `503`/`504` on all faultable operations (`GET /api/accounts/{accountId}`, `POST /readings`, `POST /payments`, `POST /quotes`, `POST /solar-export/submissions`). Remove unreachable `400` from `GET /health`.
  - Add `additionalProperties: false` to every object schema, explicitly declaring optional `target` and `instance` properties on `ProblemDetails`, and using `unevaluatedProperties: false` on `FaultRule` (which composes `FaultRuleRequest` via `allOf`, avoiding the JSON Schema `additionalProperties: false` inside `allOf` trap). Add `maximum: 999999` on solar `generationKwh`/`exportKwh`, `pattern: '^\d{4}-Q[1-4]$'` on `quarter`, and `pattern: '^[a-f0-9]{64}$'` on `photoSha256`.
  - In `redocly.yaml`, remove `security-defined: off` (re-enabling Redocly's `security-defined` rule) and add explicit `security: []` on `/health`, `/api/auth/login`, `/api/quotes`, and `/api/test/*`.
- **Strict `Ajv2020` operation validator (`tests/contracts/openapiValidator.ts`):**
  - Migrate to `import Ajv2020 from 'ajv/dist/2020'` with `allErrors: true` and `strict: true` (registering OpenAPI-only annotation keyword `example` cleanly via `ajv.addKeyword('example')` rather than disabling `strict`).
  - Preserve `assertMatchesSchema(schemaName, payload)` and add `assertMatchesOperationResponse(method, pathTemplate, status, contentType, payload)` checking that: (a) the status code is declared on that operation in `openapi/energy-portal.v1.yaml`, (b) the response media type matches the declared content type (`application/json` or `application/problem+json`), and (c) the payload validates against the operation's schema `$ref`.
  - Cover all 23 component schemas across Playwright API tests (adding `HealthResponse`, `LoginResponse`, `FaultRule`, `FaultListResponse`, `TestControlResponse`, `POST /tariff-switch`, and `ProblemDetails` on Phase 2/3 errors).

### 4. React SPA state and resilience repairs (`Risk 6`)

- **Shared typed helper module (`src/EnergyPortal.Web/api.ts`) and keyed dashboard boundary (`src/EnergyPortal.Web/App.tsx`):**
  - Under Q-2 Option (a) (recommended): extract `src/EnergyPortal.Web/api.ts` holding shared TypeScript interfaces, `formatGbp`, `newIdempotencyKey` (using `crypto.randomUUID()` with safe fallback), and `parseJsonSafe<T>(res)` (returning `{ ok: true, data } | { ok: false, malformed: true }`).
  - Split authenticated view state inside `App.tsx` into `<AuthenticatedDashboard key={session.accountId} session={session} onSignOut={handleSignOut} />`. Because React unmounts and remounts `AuthenticatedDashboard` on sign-out or user switch, `solarSummary`, `quoteResult`, and every status/error banner are structurally guaranteed never to leak across accounts (Alice -> Bob).
  - In `handleSignOut()`, send best-effort `POST /api/auth/logout` with the current bearer token, remove `SESSION_KEY` from `localStorage`, and reset session and login errors cleanly.
  - Decouple `loadUsage`: remove `usageGranularity` from `loadAccountData`'s dependency array; run `loadAccountData(session)` only on mount / post-mutation refresh, and run `loadUsage(session, usageGranularity)` inside its own `useEffect([session, usageGranularity])` (removing the duplicate manual `loadUsage` call in the tab `onClick`). Clicking `Day`, `Week`, or `Month` then issues exactly 1 `GET /usage` request and never clobbers unsaved `ddPounds`/`ddDay` edits.
  - Replace the single swallowing `try/catch` in `loadAccountData` with independent per-endpoint safe parsing (`parseJsonSafe`) so a malformed or failed response on `/accounts/{id}` (or any secondary panel) displays an accessible `role="alert"` fallback banner while healthy panels continue rendering.
  - Guard `handleUpdateDirectDebit` with `Number.isNaN` / `Number.isFinite` checks on both `ddPounds` and `ddDay` before sending JSON.
  - Initialise `solarGenKwh` / `solarExpKwh` dynamically from `solarSummary.lastGenerationKwh` / `lastExportKwh` on initial load (instead of hardcoded Alice `'4300'`/`'1950'`), reset the file `<input>` ref after successful upload, update the rollover checkbox label to `"Verified meter rollover (5- or 6-digit dial)"`, display synthetic demo credentials note on the login card, and pass `postcode` when switching tariff from a quote result.

### 5. Playwright suite reliability, `@smoke`, and coverage upgrades (`Risks 7, 9`)

- **Read-only `@smoke` and deterministic fixtures (`tests/fixtures/portalFixtures.ts`, `tests/fixtures/testData.ts`):**
  - Add `readOnlySession`, `readOnlyAuthedRequest`, and `readOnlyAuthenticatedPage` fixtures that authenticate via `POST /api/auth/login` WITHOUT calling `POST /api/test/reset`. Use them in `@smoke` tests (`energy-api.spec.ts` L5, `portal-journeys.spec.ts` L5).
  - In `health.smoke.spec.ts`: keep `@smoke` read-only (validate `HealthResponse` schema without hardcoding `environment: 'Testing'`); wrap the fault-lifecycle test in `faultController` so mid-test failures cannot leak active faults.
  - In `authenticatedPage` and `readOnlyAuthenticatedPage`: wait until `[data-testid="current-balance"]` does not contain `'Unavailable'` and `[data-testid="usage-summary"]`, `[data-testid="dd-current"]`, and `[data-testid="solar-summary"]` are visible before yielding `page` (eliminating the `S2` axe hydration race).
  - In `playwright.config.ts`: change `reuseExistingServer` to `process.env.PLAYWRIGHT_REUSE_SERVER === '1'` and pass `ENERGY_PORTAL_FIXED_UTC: '2026-11-24T12:00:00Z'` to `webServer.env`.
  - In `tests/pages/PortalPage.ts`: add card-scoped `sectionStatus(sectionHeading)` and `sectionAlert(sectionHeading)` helpers alongside updated rollover label lookup, and exercise `PortalPage.signIn` in UI login/sign-out tests (no longer dead code).
- **Honest accessibility coverage (`tests/a11y/accessibility.spec.ts`):**
  - Rename `S6` to `S6: Public tariff quote results have zero WCAG A/AA violations`.
  - Add `S8: Authenticated Solar Export submission table and Direct Debit update have zero WCAG A/AA violations` (submitting a valid PNG photo and switching usage tab before scanning) while keeping `S7` focused honestly on the invalid-photo alert state (8 states total, zero waivers).
- **Targeted high-value test additions (`Risks 1, 2, 4, 6, 8, 9`):**
  - xUnit (`tests/EnergyPortal.Api.Tests/`): 5-digit and 6-digit rollover (unit + HTTP), backdated reading `422`, solar `> 999_999` `422`, checked arithmetic, UK VAT truncation non-divisible boundaries (`19p`, `20p`, `39p`, `40p`), `malformed-json` `502` unparseable JSON assertion, non-loopback `Origin` `403` and CORS origin allow-list checks, `POST /api/auth/logout` revocation, `409 Conflict` idempotency payload mismatch across readings/payments/solar, regional South West (`60p/day`) and London (`55p/day`) tariff switch parity, gas reading submission, JPEG/WebP/empty/oversized solar photos, `INVALID_QUARTER`, and payment bounds (`< 100p`, `> 500_000p`).
  - Playwright (`tests/`): contract-validator negative controls (`tests/api/contract-validator.spec.ts`), `POST /tariff-switch` + cross-account `403` + `409` idempotency + 6-digit rollover + gas reading + JPEG/WebP/empty/oversized solar checks, `malformed-json` raw `JSON.parse` throw + UI fallback, usage tab single-request network count assertion + unsaved Direct Debit preservation, `NaN` Direct Debit validation, UI sign-in (invalid + valid) and Alice -> Bob sign-out zero-leak check, negative credit balance rendering (`-GBP`), and fail-closed `scripts/check-dotnet-audit.mjs` negative control.

### 6. Dependency audit, CI supply-chain hardening, and governance (`Risks 3, 5, 10`, D6)

- **Package and audit toolchain (`package.json`, `package-lock.json`, `scripts/check-dotnet-audit.mjs`):**
  - Upgrade `@redocly/cli` to `^2.93.0`, remove unused `"yaml": "^2.9.1"`, add `"license": "MIT"`, and add npm script `"audit:dotnet": "node scripts/check-dotnet-audit.mjs"` plus `"audit:deps": "npm audit --omit=dev && npm audit --audit-level=high && npm run audit:dotnet"`.
  - `scripts/check-dotnet-audit.mjs`: runs `dotnet list EnergyPortal.sln package --vulnerable --include-transitive --format json` (also accepting `--input <file>` for deterministic negative-control testing), validates JSON structure and >= 2 projects (`EnergyPortal.Api`, `EnergyPortal.Api.Tests`), writes optional `--report <path>` JSON evidence, and exits `1` if any top-level or transitive vulnerability is present or if JSON is malformed/missing.
- **Verified 40-character GitHub Actions commit SHAs (resolved live via `gh api` on 2026-12-15, aligned with Sudoku):**
  - `actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7` (with `persist-credentials: false`)
  - `actions/setup-dotnet@26b0ec14cb23fa6904739307f278c14f94c95bf1 # v5`
  - `actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7`
  - `actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9 # v7`
- **Hardened CI (`.github/workflows/ci.yml`):**
  - Top-level `permissions: { contents: read }`, `concurrency: { group: ci-${{ github.workflow }}-${{ github.ref }}, cancel-in-progress: ${{ github.event_name == 'pull_request' }} }`, `timeout-minutes: 15`, SHA-pinned actions.
  - Run fast static/audit/unit steps (`npm run audit:deps`, `npm run typecheck`, `npm run lint:openapi`, `npm run build:web`, `npm run test:dotnet`) BEFORE `npx playwright install --with-deps chromium` and `npm run test:playwright`.
  - Upload `playwright-report/` with `if: ${{ !cancelled() }}` (`retention-days: 14`) and write a concise `$GITHUB_STEP_SUMMARY`.
- **Weekly scheduled dependency audit (`.github/workflows/dependency-audit.yml`, `docs/dependency-audit-policy.md`; Decision D6):**
  - Triggers: `schedule: [{ cron: '0 6 * * 1' }]` (Mondays 06:00 UTC), `workflow_dispatch`, and `pull_request` filtered on `.github/workflows/dependency-audit.yml`, `package.json`, `package-lock.json`, `**/*.csproj`, `scripts/check-dotnet-audit.mjs`.
  - Strict `permissions: { contents: read }`, `concurrency: { group: dependency-audit-${{ github.ref }}, cancel-in-progress: false }`, `timeout-minutes: 10`, SHA-pinned actions, Node 24, `.NET 10.0.x`.
  - Runs `npm ci`, `dotnet restore EnergyPortal.sln`, `npm audit --omit=dev`, `npm audit --audit-level=high`, captures `npm-audit.json` and `nuget-audit.json` (via `node scripts/check-dotnet-audit.mjs --report ...`), fails closed on any vulnerability, and uploads JSON artefacts (`retention-days: 7`, `if: always()`).
- **Governance, walkthrough redaction, and `README.md` (`Risk 3`):**
  - Redact local workstation paths (`d:\_CLAUDE_COWORK\...`, `E:\_DockerData`) and stale `(private)` labels in both `docs/walkthroughs/` files with a dated repair note citing owner decision A4 (2026-12-14).
  - Add `docs/templates/implementation-plan.template.md` (copied from portfolio template with `project: energy-supplier-portal-automation`) and `docs/project-contract.md` (pinning `npm run verify` and standing project norms).
  - Expand `README.md` with prerequisites, local dev and per-lane commands, synthetic credentials table, Chromium-backed `mobile-iphone` disclosure, accurate `k6` read-surge description (per Q-3), and standalone `## Development Workflow` referencing `docs/backlog.md`, `docs/implementation-plans/_index.md`, and `docs/templates/implementation-plan.template.md`.

### 7. Risks and mitigations

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Upgrading `@redocly/cli` from `1.34.24` to `2.93.0` changes default lint rule severity or CLI flags in `redocly.yaml`. | Medium | Medium | Run `npm run lint:openapi` immediately after upgrading and adjust `redocly.yaml` rule names cleanly while keeping `security-defined` active and zero warnings. |
| Enabling `strict: true` on `Ajv2020` rejects OpenAPI 3.1 keywords (`example`, `format: binary`) or `allOf` + `additionalProperties: false` on `FaultRule`. | Medium | Low | Register `example` annotation keyword explicitly in `openapiValidator.ts`, keep binary request validation separate from JSON response schemas, and use `unevaluatedProperties: false` on `FaultRule`. |
| Changing `malformed-json` to `502` truncated JSON or restricting CORS could break existing local Playwright/Vite flows if origins differ. | Low | Medium | Explicitly allow both `localhost` and `127.0.0.1` on ports `5173` and `5085`, test Vite build + API serving + all 6 Playwright projects end to end, and verify cross-origin `https://evil.example` is rejected. |
| Adding `offPeakRatePence` to `AccountSummary` or changing Alice's regional postcode could disturb existing ledger assertions (`GBP 89.10`). | Low | Medium | Seed Alice with `Postcode = "M1 1AE"` (`0p` adjustment, keeping `60p/day` and `GBP 89.10` untouched) and pass `postcode` on quote-initiated switches; update `AccountSummary` across C#, OpenAPI, React, and tests atomically. |

## Steps

Implementation begins ONLY after explicit owner approval of `ESP-MAINT-01 v1` (including Decisions Q-1 to Q-4) and recording that approval on the working branch first.

1. **Record approval and update backlog (first commit on branch `maint/esp-maint-01-review-remediation` from `origin/main` at `d06e5fc`):**
   - Update this plan's frontmatter (`status: approved`, `approved: "<UTC date>"`, `approved-by`, `merge-authority: owner`), append the owner's decision verbatim under `## Owner authorisation`, update `docs/implementation-plans/_index.md`, copy `docs/templates/implementation-plan.template.md`, and update `docs/backlog.md` (v2) to triage Risks 1-10 into `ESP-MAINT-01` and formally park/close the optional Toxiproxy Docker profile (per A4). Commit planning and backlog records before any code edit.
   - Transition plan frontmatter to `status: in-progress`, `delivered: in-progress` when implementation starts.
2. **Update OpenAPI 3.1 contract and Redocly configuration first (`Risk 4`, `Risk 1`, `Risk 2`, `Risk 8`):**
   - Edit `openapi/energy-portal.v1.yaml`: update `info.summary` and `info.version` (`1.0.0`), document rollover and VAT truncation rules, remove `QuoteRequest.hasEv` and `hasHeatPump`, add `offPeakRatePence` to `AccountSummary`, add optional `postcode` to `TariffSwitchRequest`, add `POST /api/auth/logout`, add `502`/`503`/`504`/`409` responses across faultable/idempotent operations, remove unreachable `400` on `/health`, close all object schemas (`additionalProperties: false`; `unevaluatedProperties: false` on `FaultRule`), add solar `maximum: 999999` and regex `pattern` on `quarter`/`photoSha256`, and add explicit `security: []` on public/test operations.
   - Edit `redocly.yaml`: remove `security-defined: off`.
3. **Upgrade `@redocly/cli`, remove unused `yaml`, and add fail-closed NuGet audit script (`Risk 5`, `Risk 10`):**
   - Edit `package.json`: bump `@redocly/cli` to `^2.93.0`, remove unused `"yaml": "^2.9.1"`, add `"license": "MIT"`, add `"audit:dotnet"` and `"audit:deps"` scripts. Regenerate `package-lock.json` cleanly via `npm install`.
   - Create `scripts/check-dotnet-audit.mjs` (fail-closed parser of `dotnet list EnergyPortal.sln package --vulnerable --include-transitive --format json`, with `--input` and `--report` flags).
   - Verify `npm audit --omit=dev`, `npm audit --audit-level=high`, full `npm audit`, `npm run audit:dotnet`, and `npm run lint:openapi` all exit `0`.
4. **Harden `.NET 10` API domain logic, fault injection, logout, CORS, and `TimeProvider` (`Risks 1, 2, 4, 6, 7, 8`):**
   - Edit `src/EnergyPortal.Api/Models.cs`: remove `HasEv`/`HasHeatPump` from `QuoteRequest`, add `OffPeakRatePence` to `AccountSummary`, add optional `Postcode` to `TariffSwitchRequest`.
   - Edit `src/EnergyPortal.Api/BillingCalculator.cs`: add dial-tier 5-/6-digit rollover constants and `checked` monetary arithmetic, documenting UK 5% VAT truncation.
   - Edit `src/EnergyPortal.Api/QuoteCalculator.cs`: thread postcode region adjustment and off-peak rate into `LookupTariff`, keeping regional parity with `Calculate`.
   - Edit `src/EnergyPortal.Api/EnergyStore.cs`: inject `TimeProvider`, validate rollover bounds cleanly before calculation (zero HTTP 500), reject backdated `readingDate < prevDate` (`422 READING_DATE_BEFORE_PREVIOUS`), enforce `<= 999_999` solar ceiling and `checked` arithmetic, add SHA-256 idempotency payload fingerprinting (`409 IDEMPOTENCY_KEY_CONFLICT`), store `Postcode` and `OffPeakRatePence`, and add `RevokeToken`.
   - Edit `src/EnergyPortal.Api/FaultStore.cs`: inject `TimeProvider` and change `"malformed-json"` to return `502 Bad Gateway` truncated invalid JSON (`"{malformed-json-truncated"`).
   - Edit `src/EnergyPortal.Api/LocalOnlyGuard.cs`: reject non-loopback `Origin` headers with `403 TEST_CONTROL_FORBIDDEN`.
   - Edit `src/EnergyPortal.Api/Program.cs`: register `TimeProvider` (supporting optional `ENERGY_PORTAL_FIXED_UTC` in non-Production), replace wildcard CORS with `"LocalDevCors"` restricted to explicit loopback origins and disable CORS on `/api/test/*`, map `POST /api/auth/logout`, and keep all existing endpoints clean.
5. **Expand `.NET 10` xUnit test suite (`tests/EnergyPortal.Api.Tests/`):**
   - Update `Phase2DomainTests.cs` (remove `HasEv: true`; add regional South West/London tariff switch parity checks), `DomainAndResilienceTests.cs` (add 5-/6-digit rollover unit + HTTP, backdated `422`, VAT truncation boundaries, `409` idempotency mismatch, `malformed-json` `502` unparseable JSON check, gas reading, payment bounds), `LocalOnlyGuardAndHealthTests.cs` (add CORS allow-list and third-party `Origin` `403` tests, `POST /api/auth/logout` test), and `Phase3SolarFitTests.cs` (add oversized `> 999_999` `422`, `409` idempotency payload mismatch, JPEG/WebP/empty/`> 2 MiB`/`INVALID_QUARTER` tests). Run `npm run test:dotnet` and verify 0 warnings and 100% pass.
6. **Repair React SPA state, resilience, and UX (`src/EnergyPortal.Web/`):**
   - Create `src/EnergyPortal.Web/api.ts` (`parseJsonSafe`, `formatGbp`, `newIdempotencyKey`, updated interfaces including `offPeakRatePence`).
   - Update `src/EnergyPortal.Web/App.tsx`: isolate authenticated state in keyed `<AuthenticatedDashboard key={session.accountId} />`, call `POST /api/auth/logout` on sign-out, decouple `loadUsage` into its own `useEffect([session, usageGranularity])`, add per-panel `parseJsonSafe` error alerts, guard `handleUpdateDirectDebit` against `NaN`, initialise solar inputs from `solarSummary` and clear file input on success, pass `postcode` on quote-driven tariff switch, update rollover checkbox label, and display a synthetic demo credentials note on the login card.
   - Run `npm run typecheck` and `npm run build:web`.
7. **Upgrade `Ajv2020` contract validator and Playwright test suites (`Risks 2, 4, 6, 7, 8, 9`):**
   - Update `tests/contracts/openapiValidator.ts` to `Ajv2020` (`strict: true`) with `assertMatchesOperationResponse`.
   - Create `tests/fixtures/testData.ts` (centralised `TEST_READING_DATE`, synthetic credentials, PNG/JPEG/WebP buffers).
   - Update `tests/fixtures/portalFixtures.ts` (add `readOnlySession` / `readOnlyAuthedRequest` / `readOnlyAuthenticatedPage`; await hydrated dashboard signals in `authenticatedPage`), `playwright.config.ts` (`ENERGY_PORTAL_FIXED_UTC`, opt-in `PLAYWRIGHT_REUSE_SERVER`), and `tests/pages/PortalPage.ts` (scoped `sectionStatus`/`sectionAlert`, updated rollover label).
   - Add `tests/api/contract-validator.spec.ts` (negative controls for `Ajv2020` validator and `scripts/check-dotnet-audit.mjs`).
   - Update `tests/e2e/health.smoke.spec.ts`, `tests/api/energy-api.spec.ts`, `tests/api/phase2-api.spec.ts`, `tests/api/phase3-solar-api.spec.ts`, `tests/e2e/portal-journeys.spec.ts`, `tests/resilience/fault-resilience.spec.ts`, and `tests/a11y/accessibility.spec.ts` to cover all repaired behaviours, all 23 schemas, read-only `@smoke`, usage tab 1-request check + unsaved Direct Debit preservation, Alice -> Bob sign-out isolation, UI login/logout, negative credit formatting, and 8 honest WCAG states.
8. **Harden CI and add weekly scheduled dependency-audit workflow (`Risk 5`, D6):**
   - Update `.github/workflows/ci.yml` with `permissions: { contents: read }`, PR-only `cancel-in-progress`, `timeout-minutes: 15`, 40-char SHA-pinned actions, `persist-credentials: false`, early `npm run audit:deps` + static/unit checks before Chromium install, `!cancelled()` report upload, and `$GITHUB_STEP_SUMMARY`.
   - Create `.github/workflows/dependency-audit.yml` and `docs/dependency-audit-policy.md`.
9. **Reconcile governance docs, walkthrough hygiene, and implementation log (`Risk 3`, `Risk 7`, `Risk 9`):**
   - Apply A4-authorised local-path and `(private)` redactions with dated repair notes to `docs/walkthroughs/2026-11-24_phases-0-to-2-mvp-and-expansion.md` and `docs/walkthroughs/2026-11-25_phase-3-solar-fit-and-photo-validation.md`.
   - Create `docs/project-contract.md` and expand `README.md` (prerequisites, per-lane commands, synthetic credentials, Chromium `mobile-iphone` disclosure, `k6` note per Q-3, and standalone `## Development Workflow`).
   - Write a dated implementation log in `docs/implementation-logs/2026-12-XX_esp-maint-01-review-remediation.md`.
   - Run full `npm run audit:deps`, `npm run verify`, `npm run test:smoke`, and all mandatory failing negative controls; open one scoped PR targeting `main` and STOP for owner merge review.
10. **Post-merge acceptance and parent-repo handover refresh (after explicit owner merge authority):**
    - Verify `main` CI (`verify` + `Dependency audit`) passes on the exact merge SHA.
    - Close `ESP-MAINT-01` in `docs/backlog.md`, append `## Outcome` here and update `docs/implementation-plans/_index.md` via finalisation commit/PR as authorised.
    - In parent support repo `test-automation-portfolio` (separate root branch/PR per `XPS-01` D2): write paired handover `v2` (`session-notes/energy-supplier-portal-automation_session-notes_v2_*.{md,html}`), regenerate `session-notes/manifest.json`, and add `energy-supplier-portal-automation: README.md` to `tools/ci/lifecycle-adoption.yml` verified by `tools/ci/check_lifecycle.py`. If Q-4 is approved, prune the 4 confirmed-merged remote topic branches as a separate ops step.

## Verification

### Positive verification checks

- `npm ci` followed by `npm audit --omit=dev`, `npm audit --audit-level=high`, full `npm audit`, and `npm run audit:dotnet` -> all exit `0` with `0` vulnerabilities across npm and NuGet.
- `npm run verify` -> exits `0` cleanly on Node `24` and `.NET 10`:
  - `npm run typecheck` (`tsc --noEmit`, 0 errors)
  - `npm run lint:openapi` (`@redocly/cli` 2.x with `security-defined` active, 0 errors, 0 warnings)
  - `npm run build:web` (clean Vite build into `src/EnergyPortal.Api/wwwroot/`)
  - `npm run test:dotnet` (0 compiler warnings with `TreatWarningsAsErrors`, all baseline + new xUnit tests pass, 0 skipped)
  - `npm run test:playwright` (all 6 projects pass, 0 skipped, including 8 zero-waiver WCAG A+AA states)
- `npm run test:smoke` -> passes with verified zero calls to `POST /api/test/reset`.
- Hosted GitHub Actions on the PR: both `verify` (`.github/workflows/ci.yml`) and `Dependency audit` (`.github/workflows/dependency-audit.yml`, triggered by workflow/package path filter) complete green with uploaded artefacts and step summary.

### Mandatory failing negative controls

| Control target | Controlled fault injected | Expected failing result |
|---|---|---|
| `Risk 1` 6-digit rollover, backdated date, & solar ceiling | Submit (a) backdated `readingDate: '2026-10-20'` (`< 2026-10-25`), (b) `generationKwh: 1_000_000`, and (c) lower reading without `isRollover: true` | API MUST return `422 application/problem+json` (`READING_DATE_BEFORE_PREVIOUS`, `INVALID_READING_FORMAT`, `READING_TOO_LOW`) with zero HTTP 500s and zero ledger wrap. |
| `Risk 2` Genuine `malformed-json` & CORS origin guard | (a) Inject `tariff-lookup` `malformed-json` and pass raw response text to `JSON.parse`; (b) send `POST /api/test/reset` with `Origin: https://evil.example` | (a) `JSON.parse` MUST throw `SyntaxError` while UI displays safe fallback banner and still renders `RD-001`; (b) `/api/test/reset` MUST return `403 TEST_CONTROL_FORBIDDEN` with no wildcard `Access-Control-Allow-Origin: *`. |
| `Risk 4` `Ajv2020` strict contract validator | Feed `assertMatchesOperationResponse` (a) payload with an unexpected extra property `undocumentedField: 1`, (b) wrong `Content-Type: text/plain`, (c) invalid `quarter: '2026-Q9'`, and (d) invalid `photoSha256: 'not-hex'` | `tests/api/contract-validator.spec.ts` MUST fail/throw on every one of the 4 negative fixtures. |
| `Risk 5` / Theme 2 fail-closed NuGet audit parser | Run `node scripts/check-dotnet-audit.mjs --input <temp-fixture>` with (a) a simulated vulnerable package entry and (b) malformed/empty JSON | Script MUST exit non-zero on both fixtures rather than failing open with exit `0`. |
| `Risk 6` React sign-out isolation & 1-request usage tab | (a) Sign in as Alice, verify `FIT-UK-900101`, sign out, sign in as Bob; (b) edit Direct Debit input without saving and click `Week` usage tab while counting HTTP requests | (a) Old Alice token MUST return `401` after logout and Bob's UI MUST never render `FIT-UK-900101`; (b) clicking `Week` MUST trigger exactly 1 `GET /usage` request and preserve the unsaved Direct Debit input. |
| `Risk 7` Read-only `@smoke` boundary | Run `@smoke` tests against a server/route interceptor that fails any request to `/api/test/reset` | `@smoke` suite MUST pass without issuing a single `POST /api/test/reset` call; re-introducing `customerSession` into `@smoke` fails the guard. |
| `Risk 8` Idempotency conflict | Send two `POST /readings` (or `/payments` / `/solar-export/submissions`) with identical `Idempotency-Key` but different payload values | Second request MUST return `409 Conflict` (`IDEMPOTENCY_KEY_CONFLICT`) rather than silently returning the first receipt. |

## Delivery

- **Target repository (`energy-supplier-portal-automation`):** One topic branch `maint/esp-maint-01-review-remediation` branched from `origin/main` (`d06e5fc`) and one consolidated pull request (per `XPS-01` D1), structured in clean scoped commits (approval + plan/index/backlog commit first; OpenAPI + Redocly + audit upgrade; `.NET 10` API + xUnit tests; React SPA; `Ajv2020` + Playwright suites; CI + weekly audit workflow; walkthrough redaction + governance docs).
- **Parent support repository (`test-automation-portfolio`):** After `ESP-MAINT-01` merges and `main` CI completes green, one separate root branch/PR adding paired handover `v2` (`session-notes/energy-supplier-portal-automation_session-notes_v2_*.{md,html}`), regenerating `session-notes/manifest.json` (per `XPS-01` D2), and adding `energy-supplier-portal-automation: README.md` to `tools/ci/lifecycle-adoption.yml`.
- **Merge authority:** Owner (`Gary Brooks`) reviews and explicitly authorises every merge separately. No autonomous merges.

## Rollback

- **Before merge:** Close or withdraw the PR and delete branch `maint/esp-maint-01-review-remediation`; `main` (`d06e5fc`) remains untouched.
- **After merge:** Open a reviewed revert PR (`git revert -m 1 <merge-sha>`) or revert an isolated commit (for example, the `@redocly/cli` 2.x lockfile commit if an unexpected upstream regression surfaces) while preserving security and contract fixes. Re-run `npm ci`, `npm run audit:deps`, `npm run verify`, and `main` CI to confirm recovery. Never weaken `LocalOnlyGuard`, `Ajv2020` validation, or dependency audit gates to force a green build.

## Decisions put to the owner

Owner decisions D1, D2, D6, A3, and A4 (1-6) from `XPS-01 v1` and the 2026-12-14 interview are already incorporated above. Please review `ESP-MAINT-01 v1` and confirm overall approval alongside the four bounded implementation choices below:

  - **Plan approval (`ESP-MAINT-01 v1`):** Approve this exact child plan version (`v1`) to execute one consolidated Tranche 1 maintenance PR on `energy-supplier-portal-automation`, with separate owner merge authority retained for every PR?
  - **Q-1 (Dial-tier vs unconditional 6-digit rollover under Risk 1):** Use dial-tier rollover (`100_000` modulus for 5-digit `< 100_000`, keeping the existing `99_950 -> 50 = 100 kWh` test intact, AND `1_000_000` modulus for 6-digit `100_000..999_999`, handling `999_950 -> 50 = 100 kWh` and `120_000 -> 50 = 880_050 kWh` cleanly) **(Recommended)**, OR switch unconditionally to `1_000_000` modulus for all readings (retiring the 5-digit `99_950 -> 50 = 100 kWh` expectation)?
  - **Q-2 (`App.tsx` refactoring depth under Risk 6):** Extract typed `src/EnergyPortal.Web/api.ts` plus a keyed `<AuthenticatedDashboard key={session.accountId} />` boundary fixing all state, fetch-cascade, `NaN`, and error-handling bugs proportionately **(Recommended)**, OR split `App.tsx` into 10 separate card component files inside the same PR?
  - **Q-3 (`perf/month-end-readings.k6.js` scope under Risk 9):** Keep `perf/month-end-readings.k6.js` unchanged and accurately document it in `README.md` as an optional read-surge smoke script **(Recommended)**, OR extend it with write traffic (`POST /readings`) in this PR?
  - **Q-4 (Optional stale merged remote branch pruning):** After `ESP-MAINT-01` merges, prune the 4 already-merged remote topic branches (`docs/energy-portal-backlog-v1`, `feat/phase2-quotes-usage-dd`, `feat/phase3-solar-fit`, `review/energy-supplier-portal-automation-antigravity-gemini-4-v1`) as a separate post-merge ops step **(Recommended)**, OR leave historical remote refs in place?

| Decision | Options | Recommended | Owner's answer |
|---|---|---|---|
| **Plan approval (`ESP-MAINT-01 v1`)** | (a) Approve `ESP-MAINT-01 v1` as proposed; (b) Revise scope or design; (c) Decline / defer. | **(a)** Approve `ESP-MAINT-01 v1` (single consolidated Tranche 1 PR under `XPS-01` D1/D2/D6 + A3/A4). | (a) Approved, 2026-12-16 (Gary Brooks) |
| **Q-1 - Rollover dial modulus (`Risk 1`)** | (a) Dial-tier rollover (`100_000` for `< 100_000` and `1_000_000` for `100_000..999_999`), preserving existing 5-digit test and supporting 6-digit rollover cleanly; (b) Unconditional `1_000_000` modulus for all readings. | **(a)** Preserves UK 5-digit and 6-digit meter semantics with zero HTTP 500 across `0..999_999`. | (a) Dial-tier rollover, 2026-12-16 (Gary Brooks) |
| **Q-2 - `App.tsx` refactor depth (`Risk 6`)** | (a) Extract `api.ts` + keyed `<AuthenticatedDashboard>` fixing every state/fetch/NaN/error bug cleanly; (b) Full 10-component split in the same PR. | **(a)** Proportionate diff with zero risk to existing ARIA/locator contracts while eliminating cross-account leakage structurally. | (a) Extract `api.ts` + keyed `<AuthenticatedDashboard>`, 2026-12-16 (Gary Brooks) |
| **Q-3 - `k6` script scope (`Risk 9`)** | (a) Keep script as-is and document accurately in `README.md` as an optional read-surge script; (b) Add `POST /readings` writes to `perf/month-end-readings.k6.js` now. | **(a)** Keeps Tranche 1 focused on verified review risks without introducing unverified `k6` runtime changes. | (a) Keep unchanged and document in `README.md`, 2026-12-16 (Gary Brooks) |
| **Q-4 - Merged remote branch cleanup** | (a) Prune the 4 confirmed-merged remote branches as a separate post-merge ops step; (b) Leave existing remote refs untouched. | **(a)** Clean repository hygiene after `ESP-MAINT-01` merges. | (a) Prune post-merge only, 2026-12-16 (Gary Brooks) |

## Owner authorisation

Proposed on 15 December 2026 under umbrella plan `XPS-01 v1` (Tranche 1). Presented in full for explicit owner review; implementation is paused until the owner approves this exact version (`ESP-MAINT-01 v1`), answers Q-1 to Q-4, and authorises opening the branch and PR. Merge authority remains separate and explicit for every PR.

Approved on 16 December 2026 by **Gary Brooks** for `ESP-MAINT-01 v1` (all local decisions `Q-1` to `Q-4` confirmed as recommended option `(a)`; merge authority retained by `owner`):

> Approve REVIEWS-INDEX-RULE v1 and all 7 Tranche 1 child plans

## Outcome

Delivered and verified on 2026-12-21:

  - **Merged PR:** [PR #5](https://github.com/GBrooks1970/energy-supplier-portal-automation/pull/5) merged to `main` by owner Gary Brooks at `d789e7d3f65756a08b0dfdabd6b33b99d6a3ebb5` (`d789e7d`).
  - **Exact-merge `main` CI:** `verify` run [`50840744908`](https://github.com/GBrooks1970/energy-supplier-portal-automation/actions/runs/50840744908) passed (`success`).
  - **Verification counts:** `32` `.NET 10` xUnit tests + `55` Playwright tests (including `8` zero-waiver WCAG A+AA states); `0` npm audit and `0` NuGet vulnerabilities; weekly `.github/workflows/dependency-audit.yml` active; `README.md` `## Development Workflow` and `docs/project-contract.md` live on `main`.
  - **Post-merge housekeeping (`Q-4`):** Pruned four confirmed-merged remote branches; `0` open PRs remain.
  - **Delivery records:** [`docs/implementation-logs/2026-12-16_esp-maint-01-review-remediation.md`](../implementation-logs/2026-12-16_esp-maint-01-review-remediation.md), paired portfolio handover `v2` in `test-automation-portfolio/session-notes/`, and `energy-supplier-portal-automation: README.md` registered in portfolio root `tools/ci/lifecycle-adoption.yml`.
