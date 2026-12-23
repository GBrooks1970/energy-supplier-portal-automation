# Energy Supplier Portal Automation - Backlog

**Version:** 4 - Implementation Kanban board added on 2026-12-23 under the owner-approved portfolio [P-13 stage 4 plan](https://github.com/GBrooks1970/test-automation-portfolio/blob/main/docs/implementation-plans/2026-12-23_p-13-stage-4-boards.md); the parked Toxiproxy item gained a score and a status line so that it has a card. Version 3: `ESP-MAINT-01` merged on `main` (PR #5, `d789e7d`, 2026-12-21) with post-merge CI `verify` green; zero active open risks (project resting)
**Last Updated:** 2026-12-23
**Based on:** `main` at `d789e7d`, [Antigravity Gemini 4 v1 code review](../.review/CODE_REVIEW_Antigravity_Gemini_4_v1_20261214T1739Z/01_EXECUTIVE_SUMMARY.md), [ESP-MAINT-01 v1 implementation plan](implementation-plans/2026-12-15_esp-maint-01-review-remediation-and-hardening.md), [ESP-MAINT-01 implementation log](implementation-logs/2026-12-16_esp-maint-01-review-remediation.md), [Phases 0-2 walkthrough](walkthroughs/2026-11-24_phases-0-to-2-mvp-and-expansion.md), and [Phase 3 walkthrough](walkthroughs/2026-11-25_phase-3-solar-fit-and-photo-validation.md).

This backlog is the single source of truth for delivered phases, outstanding risks, and maintenance candidates for `energy-supplier-portal-automation`. Risks are ordered by priority score (highest first).

**Priority Scoring System:**
- **Score = Security Impact (0-10) + Breakage Probability (0-10) + Maintenance Burden (0-10)**
- **HIGH (20-30):** Critical - immediate action required
- **MEDIUM (10-19):** Important - schedule within current maintenance cycle
- **LOW (0-9):** Desirable - schedule when capacity allows

---

## Outstanding Risks

**Status vocabulary.** `READY TO START`, `IN PROGRESS` and `BLOCKED` are stages of open work; `COMPLETE` is a delivery; `RECORDED` is the accepted-risk terminal state.

### HIGH Priority (Score: 20-30)

_None (`ESP-MAINT-01` / Review Risks 1-10 closed on 2026-12-21 in PR #5 at `d789e7d`; see Resolved Risks below)._

---

### MEDIUM Priority (Score: 10-19)

_None._

---

### LOW Priority (Score: 0-9)

#### Risk #2 (`ESP-DEPS-MAJORS`): Non-security major toolchain upgrades (`vite` 8, `typescript` 7, `xunit.runner.visualstudio` 4) - Score: 5

**Priority Score:** Security Impact (0) + Breakage Probability (3) + Maintenance Burden (2) = **5 points**
**Status:** RECORDED (explicitly deferred out of Tranche 1 per approved plan `ESP-MAINT-01 v1`)
**Summary:** Non-security major upgrades surfaced in the 2026-12-14 review (`vite` 8, `@vitejs/plugin-react` 6, `typescript` 7, `js-yaml` 5, `@types/node` 26, `Microsoft.NET.Test.Sdk` 18, `xunit.runner.visualstudio` 4) remain deferred until a dedicated planned toolchain refresh; `Microsoft.AspNetCore.Mvc.Testing` remains pinned to `10.x` to match `net10.0`.

---

### Resolved Risks / Delivered Milestones / Parked Scope

#### ESP-MAINT-01 (Review Risks 1-10): Review remediation, security hardening, contract/SPA/test reliability, and governance adoption - Resolved 2026-12-21 (`COMPLETE`)

**Resolution:** Remediated all 10 triaged findings (3 HIGH, 5 MEDIUM, 2 LOW) from the merged [Antigravity Gemini 4 v1 code review](../.review/CODE_REVIEW_Antigravity_Gemini_4_v1_20261214T1739Z/02_RISKS_AND_ISSUES.md) alongside all 4 dev-only `npm audit` advisories (`0` npm and `0` NuGet vulnerabilities), fail-closed `scripts/check-dotnet-audit.mjs`, weekly `.github/workflows/dependency-audit.yml`, strict `Ajv2020` OpenAPI contract validation, genuine truncated `502` `malformed-json` fault mode, loopback CORS hardening, deterministic `TimeProvider` tests (`32` `.NET 10` xUnit + `55` Playwright tests incl. `8` zero-waiver WCAG A+AA states), and standalone `README.md` `## Development Workflow` / `docs/project-contract.md`. Exact-merge `main` CI `verify` run [`50840744908`](https://github.com/GBrooks1970/energy-supplier-portal-automation/actions/runs/50840744908) passed; four confirmed-merged remote branches were pruned (`Q-4`).
**Success Criteria:**
- [x] `npm audit --omit=dev`, `npm audit --audit-level=high`, full `npm audit`, and fail-closed `npm run audit:dotnet` all exit `0` with `0` vulnerabilities.
- [x] `npm run verify` (`typecheck`, `lint:openapi`, `build:web`, `test:dotnet`, `test:playwright`) passes locally and in PR/post-merge `main` CI with zero warnings or skips.
- [x] `npm run test:smoke` executes zero `POST /api/test/reset` calls and passes cleanly.
- [x] All 7 mandatory failing negative controls in `ESP-MAINT-01 v1` fail on injected faults and pass on the repaired codebase.
- [x] `.github/workflows/ci.yml` (`verify`, run `50840744908`) passed on post-merge `main` and `.github/workflows/dependency-audit.yml` passed on PR #5.
**See:** [PR #5](https://github.com/GBrooks1970/energy-supplier-portal-automation/pull/5) merged as `d789e7d`, [ESP-MAINT-01 v1 plan](implementation-plans/2026-12-15_esp-maint-01-review-remediation-and-hardening.md), [ESP-MAINT-01 implementation log](implementation-logs/2026-12-16_esp-maint-01-review-remediation.md).

#### ESP-P0: Contract-first scaffold, local-only guards and smoke gate - Resolved 2026-11-24

**Resolution:** Established OpenAPI 3.1 contract (`openapi/energy-portal.v1.yaml`), minimal `.NET 10` API (`src/EnergyPortal.Api`), local-only fault/host guards (`LocalOnlyGuard.cs`), xUnit tests, and Playwright `@smoke` gate.
**See:** Commit `7005352`, [Phases 0-2 walkthrough](walkthroughs/2026-11-24_phases-0-to-2-mvp-and-expansion.md).

#### ESP-P1: UK renewable energy portal MVP, resilience, mobile-web, a11y, k6 and CI - Resolved 2026-11-24

**Resolution:** Delivered meter reading validation, integer-pence UK billing (5% domestic VAT), one-off payments, controllable fault injection (`503`, `504` timeout, malformed JSON, offline recovery), responsive React/Vite SPA, 6-project Playwright suite (`api`, `desktop-chromium`, `mobile-pixel`, `mobile-iphone`, `resilience`, `a11y`), `k6` surge script (`perf/month-end-readings.k6.js`), and GitHub Actions `verify` workflow (run `45492657125` green).
**See:** Commit `70bd8b1`, [Phases 0-2 walkthrough](walkthroughs/2026-11-24_phases-0-to-2-mvp-and-expansion.md).

#### ESP-P2: Public tariff quotes, Smart EV/Heat Pump switching, usage analytics and Direct Debit - Resolved 2026-11-25

**Resolution:** Added postcode tariff quote calculator, Smart EV tariff switch, Day/Week/Month smart usage analytics, and Direct Debit bounds with full OpenAPI Ajv validation, unit tests (15/15), and Playwright coverage (35/35).
**See:** PR #1 merged as `ea712c8` (CI run `45505953770` green), [Phases 0-2 walkthrough](walkthroughs/2026-11-24_phases-0-to-2-mvp-and-expansion.md).

#### ESP-P3: Solar Export / Feed-in Tariff (FiT) multipart photo validation and public release - Resolved 2026-11-28

**Resolution:** Delivered multipart meter photo upload with MIME + magic-byte signature validation (`SolarPhotoValidator.cs`), integer-pence FiT credit reconciliation, expanded test suites (18/18 `.NET 10` tests, 42/42 Playwright tests including 7-state zero-waiver WCAG A+AA), MIT `LICENSE` (`8caff33`), and public repository release verified green in CI run `46191631858`.
**See:** PR #2 merged as `84e704a`, commit `8caff33`, [Phase 3 walkthrough](walkthroughs/2026-11-25_phase-3-solar-fit-and-photo-validation.md).

#### ESP-REV-01: Initial comprehensive code review (`Antigravity_Gemini_4_v1`) - Resolved 2026-12-14

**Resolution:** Completed and merged initial codebase, architecture, ISTQB strategy, and dependency audit review (`Grade B-`, 10 findings triaged into `ESP-MAINT-01`).
**See:** PR #4 merged as `d06e5fc`, [Antigravity Gemini 4 v1 code review](../.review/CODE_REVIEW_Antigravity_Gemini_4_v1_20261214T1739Z/01_EXECUTIVE_SUMMARY.md).

#### Risk ESP-OPT-TOXIPROXY: Optional Toxiproxy Docker Compose profile - Score: 2

**Priority Score:** Security Impact (0) + Breakage Probability (1) + Maintenance Burden (1) = **2 points** (scored 2026-12-23 for the board; the item stays closed)
**Status:** RECORDED (parked and closed 2026-12-14)
**Resolution:** Formally parked and closed per owner decision A4 (2026-12-14). The in-process, local-only guarded `FaultStore` (`http-503`, `timeout`, genuine truncated `malformed-json` `502`) plus Playwright network abort resilience tests satisfy the project's resilience showcase goals without introducing a Docker runtime dependency.

---

## Risk Summary

| Priority | Count | Total Effort | Status Distribution |
|---|---|---|---|
| HIGH (20-30) | 0 | 0 hrs | None (`ESP-MAINT-01` closed 2026-12-21 in PR #5, `d789e7d`) |
| MEDIUM (10-19) | 0 | 0 hrs | None |
| LOW (0-9) | 1 | Deferred | 1 RECORDED (`ESP-DEPS-MAJORS`) |
| **Total Active Open** | **0** | **0 hrs** | Zero open items (project resting) |
| Resolved / Parked | 7 | Phases 0-3 + review + `ESP-MAINT-01` + parked scope | `ESP-P0`..`ESP-P3`, `ESP-REV-01`, `ESP-OPT-TOXIPROXY`, `ESP-MAINT-01` |

---

## Maintenance Notes

- Update the version header and Risk Summary whenever items open, close, or change status.
- Cross-reference code reviews in `.review/` and approved plans in `docs/implementation-plans/_index.md`.
- The Kanban board is generated from this file. After an edit, run `npm run kanban:sync` and commit the board. An open or parked item needs the heading `#### Risk <ref>: <title> - Score: N` to get a card. Other headings can be skipped without a warning, so check the ticket count.
- Authoritative verification gate: `npm run verify` (`typecheck`, `lint:openapi`, `build:web`, `test:dotnet`, `test:playwright`) plus `npm run audit:deps` (`docs/project-contract.md`).
