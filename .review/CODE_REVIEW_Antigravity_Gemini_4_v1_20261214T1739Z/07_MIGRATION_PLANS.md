# Migration Plans

[<- Back to Index](00_CODE_REVIEW_Antigravity_Gemini_4_v1_20261214T1739Z.md) | [Next: Validation and Dependency Audit ->](ANNEX/VALIDATION_AND_DEPENDENCY_AUDIT.md)

**Reviewer:** AI assistant (Antigravity Gemini 4)  
**Date:** 2026-12-14T17:39Z  
**Source commit:** `8caff33bcf4fe5dee8534e08a16aaee697c5cc31`

All plans below are proposed engineering roadmaps only. Per portfolio governance (`project-layout.md`), any substantive change requires a saved, owner-approved implementation plan in `docs/implementation-plans/` prior to code edits.

---

## Plan 1: Single Source of Truth for Specifications, Contracts, and Governance

*(Adapted from the template's "Single Source of Truth for Features" to match this repository's OpenAPI 3.1 contract-first, non-Gherkin architecture.)*

- **Step 1 - Merge canonical backlog and reconcile registry:** Merge open [PR #3](https://github.com/GBrooks1970/energy-supplier-portal-automation/pull/3) to establish `docs/backlog.md` on `main`, triage Risks 1-10 into prioritised backlog items, add `docs/project-contract.md` pinning `npm run verify`, and update portfolio `registry.yml` `status` to `active`.
- **Step 2 - Reconcile OpenAPI 3.1 contract against runtime reality:** Update [openapi/energy-portal.v1.yaml](../../openapi/energy-portal.v1.yaml) `info.summary`/`version`, declare `503`/`504` on all faultable operations, remove unreachable `'400'` on `/health`, resolve `hasEv`/`hasHeatPump` (implement or remove), add `maximum` bounds on solar inputs and `pattern` constraints on `quarter`/`photoSha256`, and close response schemas with `additionalProperties: false`.
- **Step 3 - Tighten Redocly and Ajv 2020-12 enforcement:** Re-enable `security-defined` in [redocly.yaml](../../redocly.yaml) with explicit `security: []` on public operations, migrate [tests/contracts/openapiValidator.ts](../../tests/contracts/openapiValidator.ts) to `Ajv2020` in strict mode, and add an operation-level validator asserting HTTP status, `Content-Type`, and schema for every endpoint (including `/health`, `/auth/login`, `/tariff-switch`, and `/api/test/*`).
- **Step 4 - Generate TypeScript API types from OpenAPI:** Introduce `openapi-typescript` (or equivalent codegen) to generate shared TypeScript types consumed by `src/EnergyPortal.Web/` and `tests/`, replacing the hand-copied interfaces in [src/EnergyPortal.Web/App.tsx](../../src/EnergyPortal.Web/App.tsx) (lines 3-105) and adding a CI drift check.
- **Step 5 - Centralise synthetic seed constants and fixtures:** Extract shared test constants (credentials, valid PNG/JPEG/WebP fixture builders, deterministic clock date) into one TypeScript helper module in `tests/fixtures/` so spec files do not duplicate raw PNG byte arrays or hardcoded dates.
- **Step 6 - Add negative-control tests for the contract oracle:** Add a small unit test proving `openapiValidator.ts` rejects an unexpected property, wrong `Content-Type`, or malformed `photoSha256`, ensuring the validator cannot silently turn into a no-op.

---

## Plan 2: Docker Compose for Local Development (Optional Network-Fault Profile)

*(Preserves the fast, zero-Docker default `npm run verify` while giving an explicit path for the optional Toxiproxy profile deferred in the Phase 2 walkthrough.)*

- **Step 1 - Confirm owner decision on scope:** Resolve Owner Question 5 in [02_RISKS_AND_ISSUES.md](02_RISKS_AND_ISSUES.md) before authoring container files - if real TCP-layer fault injection is desired beyond in-process `FaultStore`, proceed with an opt-in Docker Compose profile; otherwise formally park it in `docs/backlog.md`.
- **Step 2 - Author a minimal multi-stage `Dockerfile` for the SUT:** Build the React/Vite bundle (`node:24-alpine`, digest-pinned) and `.NET 10` ASP.NET Core API (`mcr.microsoft.com/dotnet/sdk:10.0` -> `aspnet:10.0`, digest-pinned) into one runnable local container exposing port `5085` with a `/health` `HEALTHCHECK`.
- **Step 3 - Create an opt-in `docker-compose.yml` with a `toxiproxy` profile:** Define the `energy-portal` service as the default containerised SUT and place `ghcr.io/shopify/toxiproxy` (digest-pinned) behind `profiles: ["faults"]` so standard local runs remain lightweight and zero-Docker.
- **Step 4 - Wire `ENERGY_PORTAL_URL` cleanly for external-container runs:** Verify [playwright.config.ts](../../playwright.config.ts) (lines 19-30) skips local `dotnet run` when `ENERGY_PORTAL_URL` is supplied, and add a `LocalOnlyGuard` note/configuration allowing container loopback testing only when `ASPNETCORE_ENVIRONMENT=Testing` and bound exclusively to `127.0.0.1:5085:5085`.
- **Step 5 - Add a targeted TCP-level resilience spec (`resilience:network`):** Exercise connection reset, bandwidth throttling, and upstream latency via Toxiproxy without duplicating the existing in-process `FaultStore` scenarios.
- **Step 6 - Record host Docker storage and registry metadata:** Document container disk footprint and tear-down commands (`docker compose down -v`) in `README.md`, and register any pinned images in portfolio `registry.yml` `docker:` metadata.

---

## Plan 3: GitHub Actions / CI-CD Hardening

- **Step 1 - Apply baseline workflow security hygiene:** Update [.github/workflows/ci.yml](../../.github/workflows/ci.yml) with top-level `permissions: { contents: read }`, `concurrency` cancellation (`cancel-in-progress: true` on PRs), `timeout-minutes: 15`, and commit-SHA-pinned GitHub Actions (`actions/checkout`, `actions/setup-dotnet`, `actions/setup-node`, `actions/upload-artifact`).
- **Step 2 - Remediate dev advisories and add PR dependency gates:** After upgrading `@redocly/cli` to `2.x` (`ESP-MAINT-01`) and removing unused `yaml`, add `npm audit --omit=dev`, `npm audit --audit-level=high`, and `dotnet list EnergyPortal.sln package --vulnerable --include-transitive` to the `verify` job.
- **Step 3 - Add a weekly scheduled dependency-audit workflow:** Create `.github/workflows/dependency-audit.yml` (`schedule` + `workflow_dispatch`, `permissions: { contents: read }`) running full `npm audit` and `dotnet list ... --vulnerable` checks so new advisories never accumulate silently on `main`.
- **Step 4 - Separate fast static/unit feedback from browser execution:** Split or stage `verify` into fast checks (`typecheck`, `lint:openapi`, `build:web`, `test:dotnet`, audits) before `playwright install --with-deps chromium` and `test:playwright` (or cache `~/.cache/ms-playwright`), cutting feedback latency on static failures.
- **Step 5 - Publish verifiable artefacts on every run (not failure-only):** Upload `playwright-report/` with `if: ${{ !cancelled() }}` and write an informative `$GITHUB_STEP_SUMMARY` listing `.NET` test count, Playwright project counts, and zero-waiver `axe-core` state count; optionally publish the report to GitHub Pages on `main`.
- **Step 6 - Wire optional WebKit and `k6` verification lanes:** Depending on owner decision (Owner Question 3), either install Playwright `webkit` in CI for genuine `iPhone 14` execution or explicitly document Chromium emulation; add an optional `workflow_dispatch` (or non-blocking) `k6` job running [perf/month-end-readings.k6.js](../../perf/month-end-readings.k6.js) against a locally started container/process so the performance script is continuously verified.

---

[<- Previous: Architecture Assessment](06_ARCHITECTURE_ASSESSMENT.md) | [Back to Index](00_CODE_REVIEW_Antigravity_Gemini_4_v1_20261214T1739Z.md) | [Next: Validation and Dependency Audit ->](ANNEX/VALIDATION_AND_DEPENDENCY_AUDIT.md)
