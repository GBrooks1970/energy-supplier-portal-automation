# Energy Supplier Portal Automation - Backlog

**Version:** 2 - Triaged Antigravity Gemini 4 v1 code review (`Risks 1-10`) into approved Tranche 1 maintenance plan `ESP-MAINT-01 v1`, formally parked optional Toxiproxy Docker profile per owner decision A4 (2026-12-14), and recorded owner approval (2026-12-16)
**Last Updated:** 2026-12-16
**Based on:** `main` at `d06e5fc`, [Antigravity Gemini 4 v1 code review](../.review/CODE_REVIEW_Antigravity_Gemini_4_v1_20261214T1739Z/01_EXECUTIVE_SUMMARY.md), [ESP-MAINT-01 v1 implementation plan](implementation-plans/2026-12-15_esp-maint-01-review-remediation-and-hardening.md), [Phases 0-2 walkthrough](walkthroughs/2026-11-24_phases-0-to-2-mvp-and-expansion.md), and [Phase 3 walkthrough](walkthroughs/2026-11-25_phase-3-solar-fit-and-photo-validation.md).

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

#### Risk #1 (`ESP-MAINT-01` / Review Risks 1-10): Review remediation, security hardening, contract/SPA/test reliability, and governance adoption - Score: 22

**Priority Score:** Security Impact (8) + Breakage Probability (8) + Maintenance Burden (6) = **22 points**
**Impact:** Remediates all 10 triaged findings (3 HIGH, 5 MEDIUM, 2 LOW) from the merged [Antigravity Gemini 4 v1 code review](../.review/CODE_REVIEW_Antigravity_Gemini_4_v1_20261214T1739Z/02_RISKS_AND_ISSUES.md) alongside the 4 dev-only `npm audit` advisories (3 High, 1 Moderate), CI supply-chain hardening, and weekly scheduled dependency auditing in one owner-approved Tranche 1 maintenance PR.
**Effort:** 1 consolidated maintenance cycle
**Status:** IN PROGRESS (approved 2026-12-16 by Gary Brooks; see [ESP-MAINT-01 v1](implementation-plans/2026-12-15_esp-maint-01-review-remediation-and-hardening.md))
**Affected Stacks:** `.NET 10` API (`src/EnergyPortal.Api`), React/Vite SPA (`src/EnergyPortal.Web`), OpenAPI 3.1 contract (`openapi/energy-portal.v1.yaml`, `redocly.yaml`), xUnit & Playwright/TypeScript suites (`tests/`), Node/NuGet audit tooling & GitHub Actions (`.github/workflows/`, `scripts/`), governance documentation (`README.md`, `docs/`)

**Triaged Scope (from `Antigravity_Gemini_4_v1`):**
- **Review Risk 1 (HIGH, A4-1):** Dial-tier 5-/6-digit meter rollover (`100_000` / `1_000_000`) with zero HTTP 500 paths, `<= 999_999` Solar FiT ceiling + `checked` monetary arithmetic, and `422 READING_DATE_BEFORE_PREVIOUS` for backdated readings.
- **Review Risk 2 (HIGH, A4-2):** Honest `malformed-json` fault mode returning truncated invalid JSON (`502 Bad Gateway`, `application/json`) verified by raw `JSON.parse` failure + SPA degradation; tightened loopback CORS (`LocalDevCors`), `.DisableCors()` on `/api/test/*`, and non-loopback `Origin` rejection (`403 TEST_CONTROL_FORBIDDEN`) in `LocalOnlyGuard.cs`.
- **Review Risk 3 (HIGH, A4-3):** A4-authorised redaction of local Windows paths and `(private)` labels in historical walkthroughs with dated repair notes; expanded `README.md` with standalone `## Development Workflow`, prerequisites, synthetic credentials, and honest Chromium `mobile-iphone` disclosure; `docs/project-contract.md` and `docs/templates/implementation-plan.template.md`.
- **Review Risk 4 (MEDIUM, A4-4):** OpenAPI 3.1 contract reconciliation (remove dead `hasEv`/`hasHeatPump`, close schemas with `additionalProperties: false` / `unevaluatedProperties: false` on `FaultRule`, add `502`/`503`/`504`/`409`, remove unreachable `/health` `400`, re-enable `security-defined` in `redocly.yaml`), and upgrade `openapiValidator.ts` to strict `Ajv2020` with operation-level status + `Content-Type` + schema verification covering all 23 schemas.
- **Review Risk 5 (MEDIUM, D6 & A4-5):** Upgrade `@redocly/cli` (`^2.93.0`) clearing all 4 dev-only `npm audit` advisories, add fail-closed `scripts/check-dotnet-audit.mjs`, harden `.github/workflows/ci.yml` (`permissions`, `concurrency`, `timeout-minutes`, 40-char Node-24 Action SHAs, audit gates), and add weekly `.github/workflows/dependency-audit.yml` + `docs/dependency-audit-policy.md`.
- **Review Risk 6 (MEDIUM, A4-6):** Extract `src/EnergyPortal.Web/api.ts` and keyed `<AuthenticatedDashboard key={session.accountId} />` with server-side `POST /api/auth/logout`, decoupled single-request `loadUsage`, `Number.isNaN` Direct Debit validation, `crypto.randomUUID()` idempotency keys, per-panel safe JSON error alerts, and dynamic solar defaults.
- **Review Risk 7 (MEDIUM, A4-6):** Read-only `@smoke` fixtures (zero `POST /api/test/reset` calls), hydrated `authenticatedPage` eliminating `S2` axe race, aligned `S6`/`S7` + new `S8` populated solar table a11y scan (8 zero-waiver WCAG A+AA states), `.NET` `TimeProvider` determinism (`ENERGY_PORTAL_FIXED_UTC`), card-scoped `PortalPage` locators, and opt-in `PLAYWRIGHT_REUSE_SERVER`.
- **Review Risk 8 (MEDIUM, A4-6):** SHA-256 idempotency payload fingerprinting (`409 IDEMPOTENCY_KEY_CONFLICT`), regional standing charge and `offPeakRatePence` parity on `POST /tariff-switch`, and documented UK 5% VAT truncation vs monthly half-up quote rounding.
- **Review Risk 9 (LOW, A4-6 & Q-3):** Targeted test coverage for gas readings, HTTP/UI rollover, JPEG/WebP/empty/oversized solar photos, payment bounds, negative credit formatting, `POST /tariff-switch` API contract, and UI login/sign-out; keep `perf/month-end-readings.k6.js` unchanged and document accurately in `README.md` as an optional read-surge script.
- **Review Risk 10 (LOW, A4-5):** Remove unused `yaml` devDependency and add `"license": "MIT"` in `package.json`; defer non-security major toolchain bumps (`vite` 8, `typescript` 7, `xunit.runner.visualstudio` 4) as recorded low-priority candidates.

**Success Criteria:**
- [ ] `npm audit --omit=dev`, `npm audit --audit-level=high`, full `npm audit`, and fail-closed `npm run audit:dotnet` all exit `0` with `0` vulnerabilities.
- [ ] `npm run verify` (`typecheck`, `lint:openapi`, `build:web`, `test:dotnet`, `test:playwright`) passes locally and in PR CI with zero warnings or skips.
- [ ] `npm run test:smoke` executes zero `POST /api/test/reset` calls and passes cleanly.
- [ ] All 7 mandatory failing negative controls in `ESP-MAINT-01 v1` fail on injected faults and pass on the repaired codebase.
- [ ] Both `.github/workflows/ci.yml` (`verify`) and `.github/workflows/dependency-audit.yml` (`Dependency audit`) pass on PR and post-merge `main`.

---

### MEDIUM Priority (Score: 10-19)

_None (original `ESP-MAINT-01` elevated and consolidated into HIGH Risk #1 above following the 2026-12-14 review triage)._

---

### LOW Priority (Score: 0-9)

#### Risk #2 (`ESP-DEPS-MAJORS`): Non-security major toolchain upgrades (`vite` 8, `typescript` 7, `xunit.runner.visualstudio` 4) - Score: 5

**Priority Score:** Security Impact (0) + Breakage Probability (3) + Maintenance Burden (2) = **5 points**
**Status:** RECORDED (explicitly deferred out of Tranche 1 per approved plan `ESP-MAINT-01 v1`)
**Summary:** Non-security major upgrades surfaced in the 2026-12-14 review (`vite` 8, `@vitejs/plugin-react` 6, `typescript` 7, `js-yaml` 5, `@types/node` 26, `Microsoft.NET.Test.Sdk` 18, `xunit.runner.visualstudio` 4) remain deferred until a dedicated planned toolchain refresh; `Microsoft.AspNetCore.Mvc.Testing` remains pinned to `10.x` to match `net10.0`.

---

### Resolved Risks / Delivered Milestones / Parked Scope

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

#### ESP-OPT-TOXIPROXY: Optional Toxiproxy Docker Compose profile - Parked / Closed 2026-12-14 (`RECORDED`)

**Resolution:** Formally parked and closed per owner decision A4 (2026-12-14). The in-process, local-only guarded `FaultStore` (`http-503`, `timeout`, genuine truncated `malformed-json` `502`) plus Playwright network abort resilience tests satisfy the project's resilience showcase goals without introducing a Docker runtime dependency.

---

## Risk Summary

| Priority | Count | Total Effort | Status Distribution |
|---|---|---|---|
| HIGH (20-30) | 1 | 1 cycle | 1 IN PROGRESS (`ESP-MAINT-01`, approved 2026-12-16) |
| MEDIUM (10-19) | 0 | 0 hrs | None (merged into `ESP-MAINT-01`) |
| LOW (0-9) | 1 | Deferred | 1 RECORDED (`ESP-DEPS-MAJORS`) |
| **Total Active Open** | **1** | **1 cycle** | `ESP-MAINT-01` executing on `maint/esp-maint-01-review-remediation` |
| Resolved / Parked | 6 | Phases 0-3 + review + parked scope | `ESP-P0`..`ESP-P3`, `ESP-REV-01`, `ESP-OPT-TOXIPROXY` |

---

## Maintenance Notes

- Update the version header and Risk Summary whenever items open, close, or change status.
- Cross-reference code reviews in `.review/` and approved plans in `docs/implementation-plans/_index.md`.
- Authoritative verification gate: `npm run verify` (`typecheck`, `lint:openapi`, `build:web`, `test:dotnet`, `test:playwright`) plus `npm run audit:deps` (`docs/project-contract.md`).
