# Walkthrough & Session Handover — `energy-supplier-portal-automation` (Phases 0–2)

**Date:** 2026-11-24  
**Worktree:** `<local-worktree>`  
**Standalone Project Repo:** `GBrooks1970/energy-supplier-portal-automation` (public since 2026-11-28; originally private during Phases 0–2)  
**Support-Layer Repo:** `GBrooks1970/test-automation-portfolio`

> **Public-hygiene repair note (2026-12-16):** Local Windows workstation drive paths and stale private-visibility labels were redacted under owner decision A4 (2026-12-14) and approved plan `ESP-MAINT-01 v1` (2026-12-16). All original Git provenance, commit SHAs, and empirical verification figures remain unchanged.

---

## 1. Session Summary & Git Provenance

| Repository | Branch / PR | Commit SHA | Milestone |
|---|---|---|---|
| `test-automation-portfolio` | `main` | `b51e4b3` | Added `project-specs/potential-project-outlines/energy-supplier-portal-automation.md` following Good Energy research and owner architecture decisions |
| `test-automation-portfolio` | PR #383 merged (`main`) | `7b37b29` (`c704de4`) | Excluded `/energy-supplier-portal-automation/` in root `.gitignore` per nested standalone repo contract |
| `energy-supplier-portal-automation` | `main` | `7005352` | **Phase 0:** OpenAPI 3.1 contract, minimal `.NET 10` API, local-only host/env guards, xUnit & Playwright `@smoke` gate |
| `energy-supplier-portal-automation` | `main` | `70bd8b1` | **Phase 1 (Narrow MVP):** Meter readings, integer-pence UK billing (5% VAT), payments, controllable fault injection, responsive React/Vite UI, 6-project Playwright suite, `k6` spike script, GitHub Actions CI |
| `energy-supplier-portal-automation` | PR #1 (`feat/phase2-quotes-usage-dd`, open) | `2cfbb65` | **Phase 2:** Public Tariff Quote & Switch Calculator (Fixed / Smart EV / Heat Pump), Smart Usage Analytics (Day/Week/Month in kWh & £), Direct Debit Management |

---

## 2. Empirical Verification Evidence

### Phase 1 GitHub Actions CI (`ubuntu-latest`)
- **Commit:** `70bd8b1` (`main`)
- **Run:** `45492657125` — **completed / success** in **1m 54s** (`2026-11-24T21:35:34Z`)

### Phase 2 Local Verification Gate (`npm run verify` on `2cfbb65`)

| Gate | Command | Empirical Outcome |
|---|---|---|
| TypeScript | `tsc --noEmit` | **Passed** (0 errors) |
| OpenAPI 3.1 Lint | `redocly lint openapi/energy-portal.v1.yaml` | **Passed** (validated in **35 ms**, 0 errors, 0 warnings) |
| React / Vite Build | `vite build` | **Passed** (built into `src/EnergyPortal.Api/wwwroot/` in **1.11 s**) |
| `.NET 10` Unit & Integration | `dotnet test EnergyPortal.sln --configuration Release` | **15/15 passed**, 0 failed, 0 skipped (**940 ms**) |
| Playwright Full Suite (6 projects) | `playwright test` | **35/35 passed** (**45.9 s**) |

#### Playwright Breakdown (35 tests)
- **`api` (10 passed):** OpenAPI 3.1 Ajv schema validation (`AccountSummary`, `ReadingListResponse`, `StatementListResponse`, `MeterReading`, `PaymentReceipt`, `QuoteResponse`, `UsageAnalyticsResponse`, `DirectDebitArrangement`, `ProblemDetails`), `READING_TOO_LOW` / `FUTURE_DATE_NOT_ALLOWED` / `INVALID_POSTCODE` / Direct Debit bounds `422`s, `401` unauthenticated, cross-account `403` isolation, `Idempotency-Key` deduplication, integer-pence billing math, `/health` `@smoke`, fault lifecycle.
- **`desktop-chromium`, `mobile-pixel`, `mobile-iphone` (5 each = 15 passed):** `@smoke` dashboard + zero horizontal overflow, meter reading UI↔API billing reconciliation (`£45.00` → `£89.10` / `8910p`), one-off payment (`£45.00` → `£25.00` / `2500p`), public UK renewable tariff quote calculator (`SN15 1GH` → South West), authenticated Day/Week/Month smart usage + Direct Debit update + Smart EV tariff switch.
- **`resilience` (4 passed):** `billing-sync` HTTP 503 fail-first-1 preserving form state + clean retry, `payment-gateway` timeout (`504`) leaving balance unchanged + retry without double-charge, `tariff-lookup` malformed-json graceful degradation, browser offline (`page.route` abort) recovery.
- **`a11y` (6 passed):** `@axe-core/playwright` WCAG 2.0/2.1 Level A & AA scans across Login (`S1`), Dashboard (`S2`), Reading Validation Error (`S3`), Reading Success (`S4`), Downstream Fault Alert (`S5`), and Public Quote Results (`S6`) — **zero waivers**.

---

## 3. Session Handover & Next Actions

### Active State
- **Open PR:** `GBrooks1970/energy-supplier-portal-automation#1` (`feat/phase2-quotes-usage-dd` @ `2cfbb65`) — wait for GitHub Actions `verify` check to go green, then merge into `main`.
- **Worktree Location:** `<local-worktree>/energy-supplier-portal-automation` is currently checked out on `feat/phase2-quotes-usage-dd`.

### Recommended Next Steps
1. **Merge Phase 2 PR #1** once `verify` CI passes on `ubuntu-latest`.
2. **Phase 3 (Solar Export / FiT & Network Faults):** Add quarterly solar generation/export reading submission with meter photo upload validation (MIME/size checks) and export credit reconciliation into statements, plus optional Toxiproxy Docker profile (`<local-docker-storage>`, later formally parked per owner decision A4 on 2026-12-14).
3. **Portfolio Registration:** Once Phase 2/3 is settled and audited for public release, update `PORTFOLIO_BACKLOG.md`, `PORTFOLIO_CAPABILITY_MATRIX.md` (moving **Resilience / fault injection** from `Gap` → `Delivered`), and `portfolio-prompts/registry.yml`.
