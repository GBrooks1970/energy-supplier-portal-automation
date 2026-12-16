<!--
  AUDIENCE: Engineers and AI agents reviewing development session history.
  PURPOSE:  Record what was built, what was decided, what broke, and what was learned
            during a development session. Immutable once written — append only.
  LOCATION: docs/implementation-logs/2026-12-16_esp-maint-01-review-remediation.md
-->

# ESP-MAINT-01: Review Remediation, Security Hardening, and Governance Adoption — 2026-12-16

**Date:** 2026-12-16  
**Backlog item:** `ESP-MAINT-01` (`docs/backlog.md` v2, Risks 1–10 from `Antigravity_Gemini_4_v1`)  
**Approved plan:** `docs/implementation-plans/2026-12-15_esp-maint-01-review-remediation-and-hardening.md` (`v1`, approved 2026-12-16 by Gary Brooks; Q-1..Q-4 all `(a)`)  
**Repository:** `GBrooks1970/energy-supplier-portal-automation`  
**Branch:** `maint/esp-maint-01-review-remediation` (from `main` at `d06e5fc`)  
**Commits preceding this log:** `016ee8a`, `635bb0a`, `f04645b`, `9c1ed30`, `7608a15`, `b1bc684`

## Session Summary

Executed the owner-approved Tranche 1 maintenance plan `ESP-MAINT-01 v1` in full across the OpenAPI 3.1 contract, npm/NuGet dependency audit toolchain, `.NET 10` Minimal API, React 19 SPA, Playwright/TypeScript automation suite, GitHub Actions CI workflows, and public-repository governance records. All 4 dev-only npm advisories were eliminated (`0` vulnerabilities across runtime npm, dev npm, and NuGet), xUnit coverage expanded from 18 to 32 tests (`0` warnings), Playwright coverage expanded from 42 to 55 tests (including 8 zero-waiver WCAG 2.0/2.1 A+AA states and read-only `@smoke` verified against live `Production`), and all 7 mandatory failing negative controls passed deterministically.

---

## Objectives

1. ✅ Record owner approval for `ESP-MAINT-01 v1` (Q-1..Q-4 all `(a)`), index entry, plan template, and `docs/backlog.md` v2 before any code or dependency change (`016ee8a`).
2. ✅ Reconcile `openapi/energy-portal.v1.yaml` and `redocly.yaml` (`security-defined` enabled), upgrade `@redocly/cli` to `^2.93.0` (`2.94.0` resolved), remove unused `yaml`, add `"license": "MIT"`, and add fail-closed `scripts/check-dotnet-audit.mjs` (`635bb0a`).
3. ✅ Harden `.NET 10` API domain arithmetic, dial-tier 5-/6-digit rollover, backdated `422`, solar ceiling `<= 999,999`, `checked` math, genuine `502` truncated `malformed-json`, loopback CORS + non-loopback `Origin` `403`, `POST /api/auth/logout`, `409 IDEMPOTENCY_KEY_CONFLICT`, regional tariff parity, and `TimeProvider` determinism (`f04645b`).
4. ✅ Repair React SPA state isolation (`api.ts` + keyed `<AuthenticatedDashboard>`), decouple single-request `loadUsage`, guard `NaN` Direct Debit submissions, add per-panel `parseJsonSafe` error alerts, and dynamic solar defaults (`9c1ed30`).
5. ✅ Upgrade `openapiValidator.ts` to strict `Ajv2020` with operation-level status + `Content-Type` + schema checks, add read-only `@smoke` fixtures, hydrate `authenticatedPage`, expand to 8 honest WCAG states, and add automated negative controls (`7608a15`).
6. ✅ Harden `.github/workflows/ci.yml` with SHA-pinned Node 24 actions and add weekly scheduled `.github/workflows/dependency-audit.yml` + `docs/dependency-audit-policy.md` (`b1bc684`).
7. ✅ Apply owner-authorised A4 walkthrough path/label redactions with dated repair notes, create `docs/project-contract.md`, expand `README.md` with `## Development Workflow`, and capture empirical verification evidence.

---

## Test & Audit Results

| Stack / Gate | Command | Before (`d06e5fc`) | After (`maint/esp-maint-01-review-remediation`) | Status |
|---|---|---|---|---|
| npm runtime audit | `npm audit --omit=dev` | 0 vulnerabilities | 0 vulnerabilities | ✅ PASS |
| npm high/all audit | `npm audit --audit-level=high` / `npm audit` | 4 vulnerabilities (3 High, 1 Moderate) | 0 vulnerabilities | ✅ PASS |
| `.NET 10` NuGet audit | `npm run audit:dotnet` | Unchecked in CI (exit-0 open CLI) | 0 vulnerabilities across 2 projects (fail-closed) | ✅ PASS |
| TypeScript | `npm run typecheck` | 0 errors | 0 errors | ✅ PASS |
| OpenAPI 3.1 lint | `npm run lint:openapi` | `@redocly/cli` 1.34.24 (`security-defined: off`) | `@redocly/cli` 2.94.0 (`security-defined` on, 0 errors, 0 warnings, 1 scoped `/health` 4xx exemption, 112 ms) | ✅ PASS |
| React / Vite build | `npm run build:web` | Pass | Pass (`vite 6.4.6`, 30 modules, 3.33 s) | ✅ PASS |
| `.NET 10` xUnit | `npm run test:dotnet` | 18/18 passed | 32/32 passed, 0 failed, 0 skipped, 0 warnings (`2 s`) | ✅ PASS |
| Playwright full suite | `npm run test:playwright` | 42/42 passed (7 a11y) | 55/55 passed (19 `api`, 8 each `desktop-chromium`/`mobile-pixel`/`mobile-iphone`, 4 `resilience`, 8 `a11y`, `3.1 m`) | ✅ PASS |
| Read-only `@smoke` (`Testing`) | `npm run test:smoke` | Called `/api/test/reset` | 5/5 passed (`39.1 s`), zero `/api/test/reset` calls | ✅ PASS |
| Read-only `@smoke` (`Production`) | `ENERGY_PORTAL_URL=http://127.0.0.1:5089 npm run test:smoke` | Failed (`403` on reset & `environment: 'Testing'` check) | 5/5 passed (`20.2 s`) while `POST /api/test/reset` returned `403` | ✅ PASS |

---

## Changes Implemented

### 1. Planning Approval & Backlog Reconciliation (`016ee8a`)
**Files changed:**
- `docs/implementation-plans/2026-12-15_esp-maint-01-review-remediation-and-hardening.md` — Recorded Gary Brooks's verbatim approval (2026-12-16) and Q-1..Q-4 `(a)` decisions, then transitioned to `in-progress` on implementation start.
- `docs/implementation-plans/_index.md` — Kept plan status and delivery columns synchronised.
- `docs/templates/implementation-plan.template.md` — Copied portfolio template tailored to `energy-supplier-portal-automation`.
- `docs/backlog.md` — Updated to v2: triaged Review Risks 1–10 into `ESP-MAINT-01`, recorded non-security major upgrades (`ESP-DEPS-MAJORS`), and formally parked/closed the optional Toxiproxy Docker profile (`ESP-OPT-TOXIPROXY`, per A4).

### 2. OpenAPI 3.1 Contract & Audit Toolchain (`635bb0a`, `7608a15`)
**Files changed:**
- `openapi/energy-portal.v1.yaml` — Updated to `1.0.0`, documented dial-tier rollover and HMRC UK 5% VAT truncation vs monthly half-up quote rounding, removed dead `QuoteRequest.hasEv`/`hasHeatPump`, added `AccountSummary.offPeakRatePence`, optional `TariffSwitchRequest.postcode`, `POST /api/auth/logout`, `409 ConflictProblem`, `502 BadGatewayMalformedResponse`, `503`/`504` on all faultable routes, removed unreachable `400` on `/health`, closed all object schemas (`additionalProperties: false`; `type: object` + `unevaluatedProperties: false` on `FaultRule`), added `maximum: 999999` and `pattern` constraints on `quarter`/`photoSha256`, and declared explicit `security: []` on public/test operations.
- `redocly.yaml` & `.redocly.lint-ignore.yaml` — Re-enabled `security-defined`; scoped a single documented `operation-4xx-response` exemption to `#/paths/~1health/get/responses`.
- `package.json` & `package-lock.json` — Upgraded `@redocly/cli` to `^2.93.0` (`2.94.0`), removed unused `yaml` (`214` transitive packages pruned), added `"license": "MIT"`, and added `audit:dotnet` / `audit:deps`.
- `scripts/check-dotnet-audit.mjs` — Fail-closed NuGet vulnerability JSON parser supporting `--input` (negative controls) and `--report` (CI evidence).

### 3. `.NET 10` API Hardening & xUnit Expansion (`f04645b`)
**Files changed:**
- `src/EnergyPortal.Api/Models.cs`, `BillingCalculator.cs`, `QuoteCalculator.cs`, `EnergyStore.cs`, `FaultStore.cs`, `LocalOnlyGuard.cs`, `Program.cs` — Implemented dial-tier rollover (`100,000` / `1,000,000`), `checked` arithmetic (`422 ARITHMETIC_OVERFLOW`), backdated reading rejection (`422 READING_DATE_BEFORE_PREVIOUS`), solar `999,999` ceiling, SHA-256 idempotency payload fingerprinting (`409 IDEMPOTENCY_KEY_CONFLICT`), regional standing charge + off-peak rate parity on tariff switch, `TimeProvider` (`ENERGY_PORTAL_FIXED_UTC`), `POST /api/auth/logout`, genuine `502` truncated `malformed-json`, `LocalDevCors` restricted to explicit loopback origins on non-test routes in non-Production, `DisableCorsAttribute` on `/api/test/*`, and non-loopback `Origin` rejection (`403 TEST_CONTROL_FORBIDDEN`).
- `tests/EnergyPortal.Api.Tests/TestFactoryHelper.cs`, `DomainAndResilienceTests.cs`, `LocalOnlyGuardAndHealthTests.cs`, `Phase2DomainTests.cs`, `Phase3SolarFitTests.cs` — Expanded from 18 to 32 deterministic xUnit tests.

### 4. React 19 SPA State Isolation & Resilience (`9c1ed30`)
**Files changed:**
- `src/EnergyPortal.Web/api.ts`, `App.tsx`, `styles.css` — Extracted typed models, `formatGbp`, `crypto.randomUUID()` `newIdempotencyKey`, and `parseJsonSafe`; isolated authenticated state inside `<AuthenticatedDashboard key={session.accountId} />` with server-side logout; separated `loadUsage` into its own `useEffect([loadUsage, usageGranularity])` (eliminating the 7-request fetch cascade and Direct Debit clobbering); added `Number.isNaN` Direct Debit validation, per-panel error alerts, dynamic solar defaults + file-input reset, regional `postcode` forwarding on quote-driven switch, and synthetic demo account note.

### 5. Strict `Ajv2020` Validator & Playwright Suites (`7608a15`)
**Files changed:**
- `tests/contracts/openapiValidator.ts`, `tests/fixtures/testData.ts`, `tests/fixtures/portalFixtures.ts`, `playwright.config.ts`, `tests/pages/PortalPage.ts`, `tests/api/contract-validator.spec.ts`, and all 7 Playwright specs — Upgraded to strict `Ajv2020` with `assertMatchesOperationResponse`, added `readOnlySession`/`readOnlyAuthenticatedPage` for `@smoke`, awaited full dashboard hydration before `S2` axe runs, aligned `S6`/`S7` and added `S8` populated solar table + Direct Debit a11y scan, scoped `PortalPage` card banner locators, and covered all 7 mandatory negative controls.

### 6. CI Supply-Chain Hardening & Weekly Dependency Audit (`b1bc684`)
**Files changed:**
- `.github/workflows/ci.yml` — Added `permissions: { contents: read }`, PR-only `concurrency`, `timeout-minutes: 15`, 40-char Node 24 Action SHAs (`persist-credentials: false`), early `dotnet restore` + `npm run audit:deps` + static/unit gates before Chromium install, `!cancelled()` Playwright report upload, and `$GITHUB_STEP_SUMMARY`.
- `.github/workflows/dependency-audit.yml` & `docs/dependency-audit-policy.md` — Added Monday 06:00 UTC scheduled + PR-filtered weekly dependency audit capturing `npm-audit.json` and `nuget-audit.json` fail-closed.

### 7. Public Hygiene & Governance Docs (this commit)
**Files changed:**
- `docs/walkthroughs/2026-11-24_phases-0-to-2-mvp-and-expansion.md` & `docs/walkthroughs/2026-11-25_phase-3-solar-fit-and-photo-validation.md` — Applied A4-authorised local path and stale visibility redactions with explicit dated repair notes.
- `docs/project-contract.md` — Pinned `npm run audit:deps` and `npm run verify` under `## Gates` plus standing working norms.
- `README.md` — Added prerequisites, per-lane commands, synthetic credentials table, Chromium-backed `mobile-iphone` disclosure, accurate optional `k6` read-surge description (per Q-3), and standalone `## Development Workflow`.

---

## Technical Decisions

| Decision | Rationale | Alternatives rejected |
|---|---|---|
| ASP.NET Core `RouteGroupBuilder.WithMetadata(new DisableCorsAttribute())` on `/api/test` with parameterless `app.UseCors()` | `RouteGroupBuilder` does not expose `.DisableCors()` directly, and calling `app.UseCors(policyName)` would bypass endpoint-level CORS opt-out. Grouping non-test endpoints under `apiGroup.RequireCors(LocalDevCorsPolicy)` in non-Production while disabling CORS on `testGroup` enforces strict isolation verified by xUnit. | Global `app.UseCors(LocalDevCorsPolicy)` (would leak CORS headers onto `/api/test/*`). |
| Explicit `type: object` alongside `unevaluatedProperties: false` on `FaultRule` | Strict `Ajv2020` (`strictTypes`) requires an explicit `type: object` wherever `unevaluatedProperties` is declared, while keeping `FaultRuleRequest` open for `allOf` composition. | Disabling Ajv `strictTypes` or flattening `allOf`. |
| Scoped `.redocly.lint-ignore.yaml` for `GET /health` `operation-4xx-response` | Keeps `operation-4xx-response` and `security-defined` active across every other operation without fabricating an unreachable `400` response on `/health`. | Globally disabling `operation-4xx-response` in `redocly.yaml`. |

---

## Lessons Learned

- Running `npm run test:smoke` against a live `ASPNETCORE_ENVIRONMENT=Production` server (where `/api/test/reset` returns `403`) is a concrete, zero-mock proof that `@smoke` is genuinely read-only and environment-agnostic.
- Calling `dotnet restore EnergyPortal.sln` before `npm run audit:dotnet` is mandatory on fresh CI runners because `dotnet list ... --vulnerable` reads restored `project.assets.json`.
- Upgrading `@redocly/cli` from `1.34.24` to `2.94.0` not only cleared all 4 dev-only advisories but also removed 214 transitive packages from `node_modules`.

---

## Recommendations / Next Steps

- [ ] Owner reviews consolidated PR on `maint/esp-maint-01-review-remediation` and authorises merge once `verify` and `Dependency audit` checks are green.
- [ ] Post-merge: confirm `main` CI green, close `ESP-MAINT-01` in `docs/backlog.md`, append `## Outcome` to the plan, refresh parent portfolio handover `v2`, add `energy-supplier-portal-automation: README.md` to `tools/ci/lifecycle-adoption.yml`, and prune the 4 already-merged historical remote topic branches (per approved Q-4).

---

*Session logged: 2026-12-16. Author: Antigravity (executing owner-approved ESP-MAINT-01 v1).*
