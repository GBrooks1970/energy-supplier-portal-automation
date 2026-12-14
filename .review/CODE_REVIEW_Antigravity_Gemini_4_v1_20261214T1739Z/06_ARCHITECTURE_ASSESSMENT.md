# Architecture Assessment

[<- Back to Index](00_CODE_REVIEW_Antigravity_Gemini_4_v1_20261214T1739Z.md) | [Next: Migration Plans ->](07_MIGRATION_PLANS.md)

**Reviewer:** AI assistant (Antigravity Gemini 4)  
**Date:** 2026-12-14T17:39Z  
**Source commit:** `8caff33bcf4fe5dee8534e08a16aaee697c5cc31`

## 1. Test Pyramid

- **Current shape:** 2 pure C# unit tests ([DomainAndResilienceTests.cs](../../tests/EnergyPortal.Api.Tests/DomainAndResilienceTests.cs), lines 32-52), 16 in-process ASP.NET `WebApplicationFactory` HTTP integration tests (18 `.NET` tests total, running in 1 s), 13 Playwright REST API contract tests, 18 Playwright E2E viewport executions (6 scenarios x 3 viewports), 4 Playwright resilience specs, 7 Playwright WCAG accessibility specs, and 1 unwired `k6` script.
- **Alignment:** API and in-process integration coverage (31 tests combined across xUnit and Playwright `api`) rightly forms the fast core, while E2E stays focused on six cohesive customer journeys rather than permuting every negative validation rule through the browser.
- **Gaps:** The pyramid is missing a **pure unit base** for the React frontend (0 Vitest/unit tests for formatting, state transitions, and sign-out cleanup) and has only 2 pure unit tests for C# domain calculators (`QuoteCalculator`, `SolarPhotoValidator`, `LocalOnlyGuard`, and `FaultStore` have no isolated unit tests outside `WebApplicationFactory`). Running all 6 E2E journeys across 3 Chromium-backed viewports (`desktop-chromium`, `mobile-pixel`, `mobile-iphone`) also duplicates backend assertion cost 3x without gaining WebKit engine coverage.

## 2. SOLID Principles

- **Single Responsibility Principle (SRP) - Partial:** Pure helpers ([BillingCalculator.cs](../../src/EnergyPortal.Api/BillingCalculator.cs), [QuoteCalculator.cs](../../src/EnergyPortal.Api/QuoteCalculator.cs), [SolarPhotoValidator.cs](../../src/EnergyPortal.Api/SolarPhotoValidator.cs), [LocalOnlyGuard.cs](../../src/EnergyPortal.Api/LocalOnlyGuard.cs), [FaultStore.cs](../../src/EnergyPortal.Api/FaultStore.cs)) obey SRP well. Conversely, [src/EnergyPortal.Web/App.tsx](../../src/EnergyPortal.Web/App.tsx) (1,086 lines: auth, API transport, currency formatting, and 8 domain panels) and [src/EnergyPortal.Api/EnergyStore.cs](../../src/EnergyPortal.Api/EnergyStore.cs) (645 lines: auth token registry, seeding, readings, billing, payments, tariffs, usage, Direct Debit, and FiT) heavily violate SRP.
- **Open/Closed Principle (OCP) - Moderate:** Adding new Playwright projects or API spec files extends coverage cleanly without editing existing specs. Adding a new fault mode or tariff requires modifying hardcoded `switch` expressions in [FaultStore.cs](../../src/EnergyPortal.Api/FaultStore.cs) (lines 27-32, 113-134) and [QuoteCalculator.cs](../../src/EnergyPortal.Api/QuoteCalculator.cs) (lines 47-94), which is acceptable at this project's small scale, though `QuoteCalculator` duplicates tariff metadata between `Calculate` and `LookupTariff`.
- **Liskov Substitution Principle (LSP) - Sound:** No inheritance hierarchies are abused; records and interfaces are flat, immutable DTOs (`sealed record` in C#, TypeScript `interface` definitions).
- **Interface Segregation Principle (ISP) - Good:** Playwright fixtures ([tests/fixtures/portalFixtures.ts](../../tests/fixtures/portalFixtures.ts)) expose narrow, composable primitives (`customerSession`, `authedRequest`, `authenticatedPage`, `faultController`) so API tests do not pay browser startup cost. One improvement: separate `readOnlySession` from state-resetting `customerSession` so `@smoke` does not inherit mutation coupling.
- **Dependency Inversion Principle (DIP) - Weak in SUT:** [src/EnergyPortal.Api/Program.cs](../../src/EnergyPortal.Api/Program.cs) binds directly to concrete singletons (`EnergyStore`, `FaultStore`) and static calculators, and `EnergyStore` calls static `DateTime.UtcNow` / `DateTimeOffset.UtcNow` directly rather than depending on an injected `TimeProvider`. Injecting `TimeProvider` (standard in `.NET 8+`) would immediately remove the hardcoded-date test fragility without adding unnecessary abstraction layers.

## 3. KISS (Keep It Simple, Stupid)

- **Strong overall alignment:** Minimal API endpoints, in-memory seeded state, zero external database/Docker requirement for `npm run verify`, and plain `@playwright/test` instead of heavy wrapper frameworks keep the entire repository readable in a single sitting (41 tracked files).
- **Where simplicity tipped into shortcuts:** Putting the entire UI into one 1,086-line `App.tsx`, returning valid 503 JSON for `"malformed-json"`, using `Date.now()` for idempotency keys, and sharing one resetting `customerSession` across `@smoke` tests traded away correctness and clarity for minimal code volume.

## 4. YAGNI (You Aren't Gonna Need It)

- **Generally disciplined:** The project avoids speculative ORMs, distributed message queues, and premature microservices.
- **Confirmed YAGNI violations:**
  - `QuoteRequest.hasEv` and `QuoteRequest.hasHeatPump` ([openapi/energy-portal.v1.yaml](../../openapi/energy-portal.v1.yaml), lines 785-790; [Models.cs](../../src/EnergyPortal.Api/Models.cs), lines 59-60) are declared and sent by tests but never implemented.
  - `PortalPage.signIn` ([tests/pages/PortalPage.ts](../../tests/pages/PortalPage.ts), lines 10-14) is never invoked by any test.
  - `"yaml": "^2.9.1"` in [package.json](../../package.json) (line 33) is installed but unused.
  - `404 Account not found` responses behind `AuthorizeAccount` (`Program.cs:88, 101, 136, 204, 228`) are unreachable without an account-deletion or admin-lookup capability.

## 5. REST + OpenAPI

- **Strengths:** Clean resource-oriented URI hierarchy (`/api/accounts/{accountId}/readings`, `/statements`, `/payments`, `/usage`, `/direct-debit`, `/solar-export/submissions`), proper `201 Created` with `Location` headers on mutations, `Idempotency-Key` support, RFC 9457 `application/problem+json` error payloads with stable `errorCode` extensions, and OpenAPI 3.1 linting via Redocly.
- **Gaps:** Open schemas (no `additionalProperties: false`), draft-07 Ajv instead of JSON Schema 2020-12 (`Ajv2020`), missing `503`/`504` responses on faultable routes, phantom `400` on `GET /health`, global `security-defined: off` in [redocly.yaml](../../redocly.yaml), no payload-hash conflict check (`409 Conflict`) on reused `Idempotency-Key`, and `POST /api/accounts/{accountId}/tariff-switch` missing from Playwright contract tests.

## 6. ISTQB Strategies

- **Equivalence Partitioning (EP):** Applied reasonably for valid vs invalid postcodes, valid vs invalid usage granularities (`day`/`week`/`month` vs `decade`), smart vs non-smart customer tariff eligibility, and valid PNG vs unsupported MIME vs spoofed PNG bytes. Missing partitions: `gas` fuel, `economy7` meter type, `image/jpeg`, `image/webp`, and `401` across all protected endpoints.
- **Boundary Value Analysis (BVA):** Weakest area. Direct Debit tests probe `500` and `31` (well outside `1000..100000` and `1..28`) rather than exact boundary edges (`999`, `1000`, `100000`, `100001`, `0`, `1`, `28`, `29`); reading rollover never tests `99999 -> 0` vs `100000 -> 0` over HTTP (which missed Risk 1's HTTP 500); solar photo size (`0` bytes, `2 MiB`, `2 MiB + 1`), payment bounds (`99p`, `100p`, `500000p`, `500001p`), and quote kWh bounds (`499`, `500`, `50000`, `50001`) are untested.
- **Decision Table Testing:** Good fit for Quote eligibility (`meterType` x `tariffCode` x `region`) and `LocalOnlyGuard` (`Environment` x `Host` x `RemoteIpAddress`), but only partial cells are covered (`RemoteIpAddress` non-loopback is untested because `TestServer` sets `RemoteIpAddress = null`).
- **State Transition Testing:** Strongest demonstration in the repository: `Clean Account -> Fault Injected -> Failed Mutation (Ledger Unchanged) -> Fault Auto-Cleared -> Retry Succeeds` plus `Browser Offline -> Form Preserved -> Online Recovery`. Weakened only by `malformed-json` returning valid 503 JSON and untested `Authenticated -> Signed Out -> Second User Signed In` transitions (which missed the `solarSummary` state leak).
- **Use Case Testing:** All six end-to-end customer journeys in [tests/e2e/portal-journeys.spec.ts](../../tests/e2e/portal-journeys.spec.ts) map cleanly to realistic UK energy customer workflows with UI-to-API ledger reconciliation.

## 7. Pedagogical Comments

- **Helpful where present:** Inline financial arithmetic comments in [DomainAndResilienceTests.cs](../../tests/EnergyPortal.Api.Tests/DomainAndResilienceTests.cs) (line 99), [Phase3SolarFitTests.cs](../../tests/EnergyPortal.Api.Tests/Phase3SolarFitTests.cs) (line 63), and [energy-api.spec.ts](../../tests/api/energy-api.spec.ts) (line 78) clearly explain expected integer-pence totals (`100 kWh * 24p + 30 * 60p + 5% VAT = 4410p`).
- **Sparse on "why" decisions:** There are no Architecture Decision Records (`docs/adr/`) or inline comments explaining *why* `mobile-iphone` forces `defaultBrowserType: 'chromium'`, *why* `BillingCalculator` truncates VAT downward instead of half-up rounding, *why* `workers: 1` is required, *why* `LocalOnlyGuard` allows `remoteIp is null`, or *why* plain Playwright was chosen over Screenplay/Cucumber. Adding concise rationale comments and 2-3 short ADRs would significantly elevate pedagogical value for mid-level engineers.

---

[<- Previous: Recommendations](05_RECOMMENDATIONS.md) | [Back to Index](00_CODE_REVIEW_Antigravity_Gemini_4_v1_20261214T1739Z.md) | [Next: Migration Plans ->](07_MIGRATION_PLANS.md)
