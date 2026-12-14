# Executive Summary

[<- Back to Index](00_CODE_REVIEW_Antigravity_Gemini_4_v1_20261214T1739Z.md) | [Next: Risks and Issues ->](02_RISKS_AND_ISSUES.md)

**Reviewer:** AI assistant (Antigravity Gemini 4)  
**Date:** 2026-12-14T17:39Z  
**Source commit:** `8caff33bcf4fe5dee8534e08a16aaee697c5cc31`  
**Overall Grade:** B-

## Overall Verdict

`energy-supplier-portal-automation` is a compact, fast, and pedagogically strong showcase pairing a self-contained UK renewable energy supplier SUT (`.NET 10` ASP.NET Core Minimal API plus responsive React/Vite SPA) with a plain `@playwright/test` and TypeScript automation suite. Its strongest engineering choices are integer-pence billing arithmetic, deterministic local-only fault guards, magic-byte photo upload validation, and a six-project Playwright topology covering API contracts, responsive mobile-web viewports, fault resilience, and zero-waiver WCAG A/AA checks.

However, this initial comprehensive review surfaced three high-severity findings and five medium-severity issues that prevent an A-grade verdict prior to a first remediation cycle: an unhandled HTTP 500 on 6-digit meter rollover plus unchecked Solar FiT integer multiplication, a `malformed-json` fault mode that emits valid 503 JSON alongside global wildcard CORS on `/api/test/*`, the absence of canonical `docs/backlog.md` on `main` at `8caff33` (open in [PR #3](https://github.com/GBrooks1970/energy-supplier-portal-automation/pull/3)), OpenAPI-to-implementation drift, four dev-only `npm audit` advisories, React state bugs in a 1,086-line monolithic `App.tsx`, and test-oracle/isolation gaps (including non-read-only `@smoke` tests and an `authenticatedPage` hydration race).

## Design Quality

- **Clean contract-first and minor-unit domain foundation:** Representing all currency values in integer pence across [openapi/energy-portal.v1.yaml](../../openapi/energy-portal.v1.yaml), [src/EnergyPortal.Api/BillingCalculator.cs](../../src/EnergyPortal.Api/BillingCalculator.cs), and [src/EnergyPortal.Web/App.tsx](../../src/EnergyPortal.Web/App.tsx) eliminates floating-point rounding drift and keeps UI-to-API ledger reconciliation exact.
- **Pragmatic plain Playwright architecture:** Using typed fixtures in [tests/fixtures/portalFixtures.ts](../../tests/fixtures/portalFixtures.ts) and semantic locators in [tests/pages/PortalPage.ts](../../tests/pages/PortalPage.ts) avoids unnecessary BDD/Screenplay ceremony for a direct Playwright showcase while cleanly structuring six test projects in [playwright.config.ts](../../playwright.config.ts).
- **Incomplete resilience and contract boundaries:** The `malformed-json` fault mode in [src/EnergyPortal.Api/FaultStore.cs](../../src/EnergyPortal.Api/FaultStore.cs) (lines 127-132) emits syntactically valid 503 `ProblemDetails`, leaving true corrupt-payload handling untested; none of the 23 OpenAPI schemas close `additionalProperties`, and [src/EnergyPortal.Api/Program.cs](../../src/EnergyPortal.Api/Program.cs) (lines 6-10) exposes global wildcard CORS across `/api/test/*`.
- **Monolithic UI and store concentration:** [src/EnergyPortal.Web/App.tsx](../../src/EnergyPortal.Web/App.tsx) (1,086 lines, 34 `useState` hooks) and [src/EnergyPortal.Api/EnergyStore.cs](../../src/EnergyPortal.Api/EnergyStore.cs) (645 lines) combine all domain workflows into single files, directly contributing to a sign-out `solarSummary` leak and a 7-request redundant fetch loop when switching usage granularity tabs.

## Code Quality

- **Strict compiler discipline on both stacks:** Both `.csproj` files enable `<Nullable>enable</Nullable>` and `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` ([src/EnergyPortal.Api/EnergyPortal.Api.csproj](../../src/EnergyPortal.Api/EnergyPortal.Api.csproj), lines 4-6), and [tsconfig.json](../../tsconfig.json) (line 7) enforces `strict: true`; `tsc --noEmit` passes with zero errors.
- **Defensive multipart upload validation:** [src/EnergyPortal.Api/SolarPhotoValidator.cs](../../src/EnergyPortal.Api/SolarPhotoValidator.cs) (lines 18-81) checks empty payloads, a 2 MiB ceiling, MIME allow-listing, magic-byte headers for PNG/JPEG/WebP, SHA-256 hashing, and `Path.GetFileName` sanitisation.
- **Boundary and state defects in domain and UI handlers:** Six-digit rollover throws an unhandled `InvalidOperationException` ([src/EnergyPortal.Api/BillingCalculator.cs](../../src/EnergyPortal.Api/BillingCalculator.cs), lines 22-27), solar credit multiplication is unchecked ([src/EnergyPortal.Api/EnergyStore.cs](../../src/EnergyPortal.Api/EnergyStore.cs), lines 608-610), Direct Debit submission lacks a `Number.isNaN` guard ([src/EnergyPortal.Web/App.tsx](../../src/EnergyPortal.Web/App.tsx), lines 456-457), and `QuoteRequest` accepts dead `hasEv`/`hasHeatPump` flags never read by [src/EnergyPortal.Api/QuoteCalculator.cs](../../src/EnergyPortal.Api/QuoteCalculator.cs).
- **Clean production dependencies, ageing dev toolchain:** Live audits confirmed zero production npm vulnerabilities (`npm audit --omit=dev`), zero vulnerable NuGet packages, zero committed secrets, and a valid MIT [LICENSE](../../LICENSE), while four dev-only advisories (3 High, 1 Moderate) sit under `@redocly/cli@1.34.24` alongside an unused `yaml` devDependency in [package.json](../../package.json) (line 33).

## Main Highlights

- **Fast, deterministic .NET 10 baseline verified live:** `npm run typecheck` (0 errors), `npm run lint:openapi` (validated in 88 ms, 0 errors/warnings), and `npm run test:dotnet` (18/18 passed in 1 s) all passed on `main` (`8caff33`).
- **Comprehensive 42-test Playwright suite structure:** `npx playwright test --list` confirmed 42 tests across 7 files (`13 api`, `6 desktop-chromium`, `6 mobile-pixel`, `6 mobile-iphone`, `4 resilience`, `7 a11y`), matching the last green `main` CI run (`46191631858`, 1 m 42 s on 2026-11-28). Live Playwright execution and `vite build` were skipped in this lightweight review pass.
- **Accessible-by-design SPA and zero-waiver WCAG checks:** [src/EnergyPortal.Web/styles.css](../../src/EnergyPortal.Web/styles.css) enforces 44 px minimum touch targets and visible focus outlines, paired with seven `@axe-core/playwright` states in [tests/a11y/accessibility.spec.ts](../../tests/a11y/accessibility.spec.ts).
- **Governance onboarding already underway:** Although `docs/backlog.md` is missing on `main` (`8caff33`), [PR #3](https://github.com/GBrooks1970/energy-supplier-portal-automation/pull/3) is open to establish canonical `docs/backlog.md` v1 and track `ESP-MAINT-01`.

## Pedagogical Value

- High teaching value for mid-level QA automation engineers learning how to pair a small deterministic REST + SPA SUT with plain Playwright fixtures, integer minor-unit financial assertions, multipart magic-byte security testing, fault injection, and accessibility gates.
- Educational credibility will increase substantially once the review findings are resolved: making `@smoke` genuinely read-only, fixing `malformed-json` to emit genuinely corrupt bodies, clarifying Chromium-backed `mobile-iphone` emulation in [README.md](../../README.md), replacing live clock assertions with an injected `TimeProvider`, and scrubbing private local workstation paths from the committed walkthroughs.

---

[<- Previous: Review Index](00_CODE_REVIEW_Antigravity_Gemini_4_v1_20261214T1739Z.md) | [Back to Index](00_CODE_REVIEW_Antigravity_Gemini_4_v1_20261214T1739Z.md) | [Next: Risks and Issues ->](02_RISKS_AND_ISSUES.md)
