# Code Review: energy-supplier-portal-automation

[<- Back to Index](00_CODE_REVIEW_Antigravity_Gemini_4_v1_20261214T1739Z.md) | [Next: Executive Summary ->](01_EXECUTIVE_SUMMARY.md)

**Reviewer:** AI assistant (Antigravity Gemini 4)  
**Date:** 2026-12-14T17:39Z  
**Source commit:** `8caff33bcf4fe5dee8534e08a16aaee697c5cc31` (`main` at `8caff33`)  
**Scope:** Full repository review (OpenAPI 3.1 contract, C# / .NET 10 Minimal API SUT, React / Vite SPA, xUnit suite, Playwright TypeScript suite across 6 projects, k6 performance script, GitHub Actions CI, dependencies, security, licence, and documentation alignment)  
**Overall Grade:** B- (reviewer judgement; strong contract-first architecture and pedagogical clarity offset by three high-severity correctness, resilience-oracle, and governance findings)

## Table of Contents

1. [Executive Summary](01_EXECUTIVE_SUMMARY.md) - Overall verdict, design and code quality highlights, pedagogical value, and calibrated grade.
2. [Risks and Issues](02_RISKS_AND_ISSUES.md) - Ten prioritised findings (3 High, 5 Medium, 2 Low) with file:line evidence, impact analysis, remediation strategies, and recorded owner questions.
3. [Project Reviews](03_PROJECT_REVIEWS/PROJECT_001_ENERGY_SUPPLIER_PORTAL_AUTOMATION.md) - Deep-dive single-repository assessment across SUT, UI, xUnit, Playwright, k6, CI, and documentation.
4. [Cross-Project Analysis](04_CROSS_PROJECT_ANALYSIS.md) - Cross-cutting repository assessment across all nine template dimensions (contracts, lifecycle, CI, documentation alignment, logging, and quantitative coverage).
5. [Recommendations](05_RECOMMENDATIONS.md) - Prioritised refactors, immediate next steps, and long-term enhancement ideas.
6. [Architecture Assessment](06_ARCHITECTURE_ASSESSMENT.md) - Evaluation against Test Pyramid, SOLID, KISS, YAGNI, REST + OpenAPI, ISTQB test design techniques, and pedagogical commentary.
7. [Migration Plans](07_MIGRATION_PLANS.md) - Phased plans for contract/type single source of truth, optional Docker Compose / Toxiproxy profile, and GitHub Actions hardening.
8. [Annex: Validation and Dependency Audit](ANNEX/VALIDATION_AND_DEPENDENCY_AUDIT.md) - Exact validation commands executed, skipped heavyweight runs, npm/NuGet audit outputs, secret scan, licence check, and OpenAPI-to-test matrix.

## Structure Summary

This review follows the single-repository customisation of the shared portfolio code-review template. Sections 01 and 02 summarise the overall posture and provide a ranked, evidence-backed risk register. Section 03 examines the single repository as a cohesive system (`src/EnergyPortal.Api`, `src/EnergyPortal.Web`, `tests/EnergyPortal.Api.Tests`, `tests/`, `openapi/`, `perf/`, `.github/workflows/`, and `docs/`). Section 04 evaluates cross-cutting concerns within the repository, keeping every template heading and marking inapplicable multi-project sections `N/A` with justification. Sections 05 to 07 provide concrete engineering remediations and migration plans, and the Annex preserves exact captured command outputs.

## Key Findings

- **HIGH (Risk 1) - Unhandled HTTP 500 on 6-digit meter rollover and unchecked integer overflow on Solar FiT credits:** [EnergyStore.cs](../../src/EnergyPortal.Api/EnergyStore.cs) (lines 242-276) permits readings up to `999999` kWh and bypasses the `422` guard when `isRollover` is `true`, delegating to [BillingCalculator.cs](../../src/EnergyPortal.Api/BillingCalculator.cs) (lines 15-28) which throws an unhandled `InvalidOperationException` whenever `previousKwh >= 100000`. Separately, [EnergyStore.cs](../../src/EnergyPortal.Api/EnergyStore.cs) (lines 608-615) multiplies unbounded solar deltas in unchecked 32-bit arithmetic, allowing credit overflow.
- **HIGH (Risk 2) - False-confidence `malformed-json` resilience oracle and global wildcard CORS on `/api/test/*`:** [FaultStore.cs](../../src/EnergyPortal.Api/FaultStore.cs) (lines 127-132) returns a valid HTTP 503 `application/problem+json` response for `malformed-json`, so [fault-resilience.spec.ts](../../tests/resilience/fault-resilience.spec.ts) (lines 68-88) never tests corrupt JSON or HTML gateway errors. Meanwhile, [Program.cs](../../src/EnergyPortal.Api/Program.cs) (lines 6-10) enables `AllowAnyOrigin().AllowAnyHeader().AllowAnyMethod()` globally across `/api/test/*` and `/api/accounts/*`.
- **HIGH (Risk 3) - Missing `docs/backlog.md` on `main` (`8caff33`) and incomplete public-repo governance:** On `main`, `docs/backlog.md` is absent (pending owner merge of [PR #3](https://github.com/GBrooks1970/energy-supplier-portal-automation/pull/3)), `README.md` lacks prerequisites and a `Development Workflow` section, and both committed walkthroughs in this public repo still state `(private)` and embed local Windows workstation paths.
- **MEDIUM (Risks 4-8) - Contract drift, 4 dev-only `npm audit` advisories, React state bugs, and test-suite oracle gaps:** Key defects include dead `hasEv`/`hasHeatPump` quote fields, 3 High + 1 Moderate dev-only advisories under `@redocly/cli@1.34.24` (0 production and 0 NuGet vulnerabilities), a sign-out cross-account `solarSummary` leak and 7-request redundant fetch loop in [App.tsx](../../src/EnergyPortal.Web/App.tsx), non-read-only `@smoke` tests calling `POST /api/test/reset`, an `authenticatedPage` hydration race before `S2` axe-core scans, and a mislabelled `S6` accessibility test.
- **Fresh lightweight verification passed for build/unit/contract checks:** `npm run typecheck` (0 errors), `npm run lint:openapi` (valid in 88 ms), `npm run test:dotnet` (18/18 passed in 1 s), `npm audit --omit=dev` (0 vulnerabilities), and `dotnet list EnergyPortal.sln package --vulnerable --include-transitive` (0 vulnerabilities) all passed. `npm audit` exited 1 with 4 dev-only advisories; `vite build` and live Playwright browser execution were intentionally skipped to avoid mutating build output or launching long-running servers.

## Navigation Guide

- Start with [01_EXECUTIVE_SUMMARY.md](01_EXECUTIVE_SUMMARY.md) for the high-level verdict and strengths.
- Read [02_RISKS_AND_ISSUES.md](02_RISKS_AND_ISSUES.md) for exact evidence, line numbers, code snippets, remediation strategies, and recorded owner questions.
- Consult [ANNEX/VALIDATION_AND_DEPENDENCY_AUDIT.md](ANNEX/VALIDATION_AND_DEPENDENCY_AUDIT.md) before quoting test counts, CI runs, or package audit outcomes.
- All source links use repository-relative paths resolving against commit `8caff33`. Unmerged PR #3 (`docs/backlog.md`) is referenced in backticks or via its GitHub PR URL rather than as a broken file link.

---

[<- Previous: Validation and Dependency Audit](ANNEX/VALIDATION_AND_DEPENDENCY_AUDIT.md) | [Back to Index](00_CODE_REVIEW_Antigravity_Gemini_4_v1_20261214T1739Z.md) | [Next: Executive Summary ->](01_EXECUTIVE_SUMMARY.md)
