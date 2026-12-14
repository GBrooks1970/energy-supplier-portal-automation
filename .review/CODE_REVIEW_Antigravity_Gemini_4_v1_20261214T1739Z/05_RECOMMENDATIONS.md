# Recommendations

[<- Back to Index](00_CODE_REVIEW_Antigravity_Gemini_4_v1_20261214T1739Z.md) | [Next: Architecture Assessment ->](06_ARCHITECTURE_ASSESSMENT.md)

**Reviewer:** AI assistant (Antigravity Gemini 4)  
**Date:** 2026-12-14T17:39Z  
**Source commit:** `8caff33bcf4fe5dee8534e08a16aaee697c5cc31`

## Recommended Refactors

- **Harden domain arithmetic and rollover boundaries (Risk 1):** Validate 5-digit vs 6-digit rollover explicitly inside [src/EnergyPortal.Api/EnergyStore.cs](../../src/EnergyPortal.Api/EnergyStore.cs) (lines 265-282) so `BillingCalculator.CalculateConsumptionKwh` never throws an unhandled HTTP 500; reject backdated `readingDate < prevDate` with `422`; add upper bounds (`<= 999999`) and `checked` arithmetic (or `long` intermediates) on Solar FiT credit calculation; and document the UK VAT rounding rule explicitly.
- **Make fault injection and local-only isolation honest (Risk 2):** Update `FaultStore.cs` (`lines 127-132`) so `"malformed-json"` emits genuinely unparseable JSON (not valid HTTP 503 `ProblemDetails`), verify UI resilience against real `SyntaxError` failures in [tests/resilience/fault-resilience.spec.ts](../../tests/resilience/fault-resilience.spec.ts), and restrict CORS in [src/EnergyPortal.Api/Program.cs](../../src/EnergyPortal.Api/Program.cs) (lines 6-10) to explicit local Vite dev origins while disabling cross-origin access on `/api/test/*`.
- **Decompose `App.tsx` and eliminate React state bugs (Risk 6):** Split the 1,086-line [src/EnergyPortal.Web/App.tsx](../../src/EnergyPortal.Web/App.tsx) into focused domain components plus a typed API client; decouple `usageGranularity` from `loadAccountData` to stop the 7-request redundant fetch loop; remount or clear all user-scoped state (including `solarSummary` and banners) on sign-out alongside a server-side `POST /api/auth/logout`; and guard Direct Debit inputs against `NaN`.
- **Upgrade OpenAPI 3.1 contract validation to strict operation-level checks (Risk 4):** Switch [tests/contracts/openapiValidator.ts](../../tests/contracts/openapiValidator.ts) to `Ajv2020` (`ajv/dist/2020`) in strict mode, close response schemas with `additionalProperties: false`, align missing `503`/`504` and unreachable `400` responses, resolve dead `hasEv`/`hasHeatPump` properties, and validate every endpoint including `POST /tariff-switch`, `/health`, `/auth/login`, and `/api/test/*` with `Content-Type` assertions.
- **Stabilise Playwright fixtures, `@smoke` semantics, and deterministic time (Risk 7):** Introduce a genuinely read-only `readOnlySession` fixture for `@smoke` (no `POST /api/test/reset`), await full dashboard hydration in `authenticatedPage` before `S2` axe-core runs, align `S6`/`S7` a11y coverage with their titles, scope `PortalPage` status/alert locators per card, and inject .NET `TimeProvider` into `EnergyStore` to eliminate hardcoded wall-clock date coupling.

## Next Steps

- **Merge PR #3 and reconcile portfolio lifecycle state (Risk 3):** Review and merge [PR #3](https://github.com/GBrooks1970/energy-supplier-portal-automation/pull/3) so canonical `docs/backlog.md` v1 lands on `main`, then triage this review's findings into `docs/backlog.md` and update portfolio `registry.yml` `status` from `resting` to `active` while open remediation work exists.
- **Execute `ESP-MAINT-01` under an approved implementation plan (Risk 5 & Risk 10):** Upgrade `@redocly/cli` to `2.x` to clear all 4 dev-only `npm audit` advisories (3 High, 1 Moderate), remove unused `yaml` from [package.json](../../package.json) (line 33), and add least-privilege `permissions`, `concurrency`, `timeout-minutes`, and a weekly scheduled dependency-audit workflow.
- **Fix High-priority runtime correctness and resilience bugs first (Risks 1-2):** Land a focused PR fixing 6-digit rollover 500, unchecked solar integer multiplication, genuine `malformed-json` payloads, and scoped CORS, backed by new xUnit and Playwright regression tests.
- **Complete public-repository documentation polish (Risk 3 & Risk 7):** Expand [README.md](../../README.md) with prerequisites, local dev commands, synthetic credentials, Chromium-backed `mobile-iphone` disclosure, and a `Development Workflow` section; decide on local-path redaction in `docs/walkthroughs/`; and add `docs/project-contract.md` plus `docs/implementation-plans/_index.md`.
- **Close high-value test coverage blind spots (Risk 9):** Add tests for `gas` readings, HTTP/UI meter rollover, JPEG/WebP/empty/oversized solar photos, `POST /tariff-switch` API schema checks, payment bounds, negative credit balance formatting, and UI login/sign-out flows (eliminating dead `PortalPage.signIn`).

## Future Project Ideas

- **Generated OpenAPI TypeScript types and client:** Generate `src/EnergyPortal.Web/api-types.ts` directly from [openapi/energy-portal.v1.yaml](../../openapi/energy-portal.v1.yaml) (for example via `openapi-typescript`) with a CI drift check so UI interfaces, tests, and OpenAPI cannot diverge.
- **Frontend component unit tests (Vitest + React Testing Library):** Add fast component tests covering `formatGbp` (including negative credit balances), form validation (`NaN`, empty photo, rollover toggle), sign-out state reset, and mocked malformed-JSON degradation without booting a full browser.
- **True WebKit mobile lane and published Playwright evidence:** Add an optional WebKit CI job for genuine Safari/iOS verification of `<input type="date">` and `<input type="file">`, and publish passing Playwright HTML report summaries (plus `axe-core` audit summaries) to GitHub Pages or workflow job summaries.
- **Write-inclusive `k6` performance surge and optional Toxiproxy profile:** Extend [perf/month-end-readings.k6.js](../../perf/month-end-readings.k6.js) to exercise realistic month-end `POST /readings` writes alongside reads, wire an optional `npm run test:perf` command, and either deliver or formally park the optional Toxiproxy Docker Compose profile noted in the Phase 2 walkthrough.

---

[<- Previous: Cross-Project Analysis](04_CROSS_PROJECT_ANALYSIS.md) | [Back to Index](00_CODE_REVIEW_Antigravity_Gemini_4_v1_20261214T1739Z.md) | [Next: Architecture Assessment ->](06_ARCHITECTURE_ASSESSMENT.md)
