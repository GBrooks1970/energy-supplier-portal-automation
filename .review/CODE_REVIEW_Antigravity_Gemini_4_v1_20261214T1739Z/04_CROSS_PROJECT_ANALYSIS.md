# Cross-Project Analysis

[<- Back to Index](00_CODE_REVIEW_Antigravity_Gemini_4_v1_20261214T1739Z.md) | [Next: Recommendations ->](05_RECOMMENDATIONS.md)

**Reviewer:** AI assistant (Antigravity Gemini 4)  
**Date:** 2026-12-14T17:39Z  
**Source commit:** `8caff33bcf4fe5dee8534e08a16aaee697c5cc31`

Because `energy-supplier-portal-automation` is a single-repository showcase, this section analyses cross-cutting alignment across the repository's internal subsystems: OpenAPI contract, `.NET 10` API SUT, React SPA, xUnit tests, Playwright test projects, `k6` script, GitHub Actions CI, and documentation.

## 1. Tool-Agnostic Tests

- **API and domain rules are reasonably decoupled from Playwright:** Core business rules are independently verifiable via xUnit `WebApplicationFactory` ([tests/EnergyPortal.Api.Tests/](../../tests/EnergyPortal.Api.Tests/DomainAndResilienceTests.cs)), REST clients, or `k6` ([perf/month-end-readings.k6.js](../../perf/month-end-readings.k6.js)) because every capability is exposed over standard HTTP + JSON/multipart and governed by [openapi/energy-portal.v1.yaml](../../openapi/energy-portal.v1.yaml).
- **UI journeys are intentionally Playwright-native:** Rather than maintaining a framework-agnostic Gherkin layer, browser journeys live directly in TypeScript Playwright specs ([tests/e2e/portal-journeys.spec.ts](../../tests/e2e/portal-journeys.spec.ts)) backed by [tests/pages/PortalPage.ts](../../tests/pages/PortalPage.ts). Semantic ARIA locators (`getByLabel`, `getByRole`) still preserve good portability compared to brittle CSS/XPath selectors.
- **Test control coupling limits target portability:** Reliance on `POST /api/test/reset` inside `customerSession` ([tests/fixtures/portalFixtures.ts](../../tests/fixtures/portalFixtures.ts), line 51) ties even `@smoke` tests to local test-control endpoints rather than allowing the suite to run read-only checks against external or non-local environments.

## 2. Code-Agnostic Tests

- **External HTTP contract tests are language-agnostic:** Both the C# `WebApplicationFactory` tests and the TypeScript Playwright API/E2E tests validate the SUT across its HTTP boundary without inspecting `.NET` internals (except the two pure unit tests in [DomainAndResilienceTests.cs](../../tests/EnergyPortal.Api.Tests/DomainAndResilienceTests.cs), lines 32-52).
- **UI assertions depend on exact English copy and currency formatting:** Locators and assertions match literal labels (including Unicode pound-sign and en-dash characters in [PortalPage.ts](../../tests/pages/PortalPage.ts), lines 39, 60-61) and banner text (`Reading received`, `credit applied`), which couples E2E assertions to presentation phrasing.
- **No shared contract-generated DTOs across C# and TypeScript:** Interfaces in [src/EnergyPortal.Web/App.tsx](../../src/EnergyPortal.Web/App.tsx) (lines 3-105) and [src/EnergyPortal.Api/Models.cs](../../src/EnergyPortal.Api/Models.cs) are hand-maintained independently from [openapi/energy-portal.v1.yaml](../../openapi/energy-portal.v1.yaml), allowing drift such as unused `hasEv`/`hasHeatPump` properties.

## 3. Single Source of Truth

- **OpenAPI 3.1 is the intended contract source, but drift exists:** [openapi/energy-portal.v1.yaml](../../openapi/energy-portal.v1.yaml) drives Redocly linting and Ajv checks, yet runtime responses (`503`/`504` on `/api/accounts/{accountId}`, `504` on faulted mutations, `target` extension on `ProblemDetails`) and dead inputs (`hasEv`, `hasHeatPump`) diverge from the spec.
- **Duplicate synthetic test data and fixtures across languages:** Alice's credentials (`alice.green@example.uk` / `GreenEnergy!2026`), seeded reading values (`12000`, `'2026-10-25'`), valid PNG magic bytes, and expected billing math (`8910p`, `3050p`) are duplicated across `EnergyStore.cs`, `App.tsx`, four `.cs` test files, five `.ts` test files, and `month-end-readings.k6.js`.
- **Canonical project status source (`docs/backlog.md`) is absent on `main` (`8caff33`):** Status claims currently live in portfolio `registry.yml` (`status: resting`) and two walkthrough files, while [PR #3](https://github.com/GBrooks1970/energy-supplier-portal-automation/pull/3) is open to add `docs/backlog.md` v1 containing 1 open item (`ESP-MAINT-01`).

## 4. API Contract Compliance

- **Redocly lint passes cleanly, with one overly broad suppression:** `npm run lint:openapi` validated [openapi/energy-portal.v1.yaml](../../openapi/energy-portal.v1.yaml) in 88 ms with zero errors or warnings, but [redocly.yaml](../../redocly.yaml) (line 5) disables `security-defined: off` globally rather than opting out only public operations.
- **Ajv schema validation is partial and draft-mismatched:** [tests/contracts/openapiValidator.ts](../../tests/contracts/openapiValidator.ts) uses Ajv draft-07 (`strict: false`) instead of `Ajv2020` for OpenAPI 3.1, omits `additionalProperties: false` across all 23 schemas, and leaves 5 schemas (`HealthResponse`, `LoginResponse`, `FaultRule`, `FaultListResponse`, `TestControlResponse`) and `POST /api/accounts/{accountId}/tariff-switch` unvalidated in Playwright API tests.
- **Status-code and header compliance is unchecked by the validator:** `assertMatchesSchema` inspects parsed JSON bodies only; it never verifies `application/problem+json` vs `application/json` `Content-Type` headers (only two xUnit tests in [LocalOnlyGuardAndHealthTests.cs](../../tests/EnergyPortal.Api.Tests/LocalOnlyGuardAndHealthTests.cs), lines 77 and 90, assert `application/problem+json`), nor does it catch undocumented `503`/`504` responses or the unreachable `'400'` declared on `GET /health`.
- **Contract-vs-code boundary mismatch on rollover and solar maxima:** `SubmitReadingRequest.valueKwh` declares `maximum: 999999`, while `BillingCalculator` throws HTTP 500 on rollover when `previousKwh >= 100000`; `SolarExport` multipart inputs declare no upper bound, permitting integer overflow.

## 5. Screenplay Parity

- N/A - This repository deliberately implements plain `@playwright/test` with typed fixtures ([tests/fixtures/portalFixtures.ts](../../tests/fixtures/portalFixtures.ts)) and a lightweight Page Object ([tests/pages/PortalPage.ts](../../tests/pages/PortalPage.ts)) rather than the Screenplay Pattern or Gherkin/BDD, providing a portfolio contrast to Serenity/JS and Screenplay repositories.

## 6. Batch File Design

- N/A - This repository contains no `.bat`, `.ps1`, or `.sh` batch wrapper scripts; command orchestration lives solely in [package.json](../../package.json) (`scripts`, lines 6-14) and [.github/workflows/ci.yml](../../.github/workflows/ci.yml).
- **Script ergonomics note:** `npm run verify` chains `typecheck`, `lint:openapi`, `build:web`, `test:dotnet`, and `test:playwright` cleanly in one cross-platform command, though `perf/month-end-readings.k6.js` and dependency audit commands have no corresponding `package.json` scripts.

## 7. Documentation Alignment

- **`main` (`8caff33`) lacks `docs/backlog.md`:** Per `write-code-review.prompt.md`, missing `docs/backlog.md` is an onboarding gap in itself. Inspecting open [PR #3](https://github.com/GBrooks1970/energy-supplier-portal-automation/pull/3) (`origin/docs/energy-portal-backlog-v1:docs/backlog.md`) confirms its live audit figures (`0` prod npm advisories, `0` NuGet vulnerabilities, `4` dev-only npm advisories under `@redocly/cli`) match our fresh run exactly, while its open item (`ESP-MAINT-01`) will require updating portfolio `registry.yml` from `resting` to `active` upon merge.
- **README claims vs implementation:** [README.md](../../README.md) (line 13) claims a `Read-only @smoke check` (false: 4 of 5 `@smoke` executions invoke `POST /api/test/reset`) and `Desktop Chrome + Pixel 7 + iPhone 14` (omitting that `mobile-iphone` runs Chromium, not WebKit, per [playwright.config.ts](../../playwright.config.ts), line 49).
- **Walkthrough hygiene drift:** Both walkthroughs ([2026-11-24](../../docs/walkthroughs/2026-11-24_phases-0-to-2-mvp-and-expansion.md) and [2026-11-25](../../docs/walkthroughs/2026-11-25_phase-3-solar-fit-and-photo-validation.md)) still label the now-public repository `(private)` and embed local Windows paths (`d:\_CLAUDE_COWORK\...`, `E:\_DockerData`); the Phase 2 walkthrough also mentions an optional Toxiproxy Docker profile that remains unimplemented and untracked on `main`.
- **OpenAPI metadata staleness:** [openapi/energy-portal.v1.yaml](../../openapi/energy-portal.v1.yaml) (lines 4-5) retains `version: 0.1.0` and `(Phase 0 / MVP)` despite delivering Phases 1-3.

## 8. Logging Alignment

- **Minimal structured logging across the SUT:** [src/EnergyPortal.Api/Program.cs](../../src/EnergyPortal.Api/Program.cs) relies solely on default ASP.NET Core console logging with no structured domain logging (no `ILogger` calls on auth failures, fault activations, rollover rejections, or solar photo signature rejections) and no correlation ID propagation between client requests and `ProblemDetails` responses.
- **Consistent RFC 9457 error envelope:** Positive exception: all API error paths emit `Results.Problem(...)` with `type`, `title`, `status`, `detail`, and custom `errorCode` (`Program.cs:17-39`, `FaultStore.cs:115-132`, `LocalOnlyGuard.cs:43-49`), giving tests deterministic machine-readable error codes.
- **Playwright diagnostics configured sensibly:** [playwright.config.ts](../../playwright.config.ts) (lines 13-18) uses `list` + `html` (`open: 'never'`), `trace: 'retain-on-failure'`, and `screenshot: 'only-on-failure'`, and CI uploads `playwright-report/` on failure (`retention-days: 14`). Passing runs retain no summary artefact.

## 9. Test Coverage Metrics

- **Verified test inventory on `main` (`8caff33`):**
  - `.NET 10` xUnit suite (`npm run test:dotnet`, executed live): **18 tests** across 4 files (5 `DomainAndResilienceTests`, 5 `LocalOnlyGuardAndHealthTests`, 5 `Phase2DomainTests`, 3 `Phase3SolarFitTests`) - **18 passed, 0 failed, 0 skipped in 1 s**.
  - Playwright suite (`npx playwright test --list`, dry listing): **42 tests** across 7 files and 6 projects: `13 api` (5 Phase 1 + 3 Phase 2 + 3 Phase 3 + 2 health/fault smoke), `6 desktop-chromium`, `6 mobile-pixel`, `6 mobile-iphone`, `4 resilience`, `7 a11y`. `@smoke` selects 5 executions (2 `api` + 3 viewport dashboard checks).
  - Performance (`k6`): **1 script** (`perf/month-end-readings.k6.js`, 3 read-only checks per VU iteration, unwired in CI).
- **Coverage balance and blind spots:** The repository has **0 frontend unit/component tests** (no Vitest/Testing Library suite for `App.tsx` or `formatGbp`), **0 negative-control tests** for `openapiValidator.ts`, and uncovered backend branches including `gas` readings, HTTP/UI meter rollover, JPEG/WebP/empty/oversized solar photos, payment min/max bounds, `POST /tariff-switch` in Playwright API tests, UI login/logout, and genuine unparseable-JSON fault handling.
- **CI vs local reproducibility:** The last `main` CI run (`46191631858` on `8caff33`, 2026-11-28) completed green in 1 m 42 s on `ubuntu-latest` (Node 24, `.NET 10.0.x`, Chromium only). Local reproducibility is high because no Docker daemon or external network service is required for `npm run verify`, aside from the `reuseExistingServer` environment-name hazard if port `5085` is already occupied in `Development`.

---

[<- Previous: Project Review](03_PROJECT_REVIEWS/PROJECT_001_ENERGY_SUPPLIER_PORTAL_AUTOMATION.md) | [Back to Index](00_CODE_REVIEW_Antigravity_Gemini_4_v1_20261214T1739Z.md) | [Next: Recommendations ->](05_RECOMMENDATIONS.md)
