# Energy Supplier Portal Automation - Backlog

**Version:** 1 - Initial canonical backlog establishing delivered Phases 0-3 baseline and live 2026-12-14 audit state (unblocking `workspace_preflight.py` under portfolio `XPS-01` Tranche 0)
**Last Updated:** 2026-12-14
**Based on:** `main` at `8caff33`, CI run `46191631858` (2026-11-28), [Phases 0-2 walkthrough](walkthroughs/2026-11-24_phases-0-to-2-mvp-and-expansion.md), [Phase 3 walkthrough](walkthroughs/2026-11-25_phase-3-solar-fit-and-photo-validation.md), and live 2026-12-14 read-only dependency audits.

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

_None._

---

### MEDIUM Priority (Score: 10-19)

#### Risk #1 (`ESP-MAINT-01`): Four dev-only npm audit advisories and absent scheduled dependency audit - Score: 14

**Priority Score:** Security Impact (6) + Breakage Probability (4) + Maintenance Burden (4) = **14 points**
**Impact:** Three High and one Moderate dev-toolchain advisories sit unreported in `package-lock.json` while `main` CI stays green because `.github/workflows/ci.yml` has no dependency audit step.
**Effort:** 1-2 hours
**Status:** READY TO START
**Affected Stacks:** Node/TypeScript tooling (`package-lock.json`, `.github/workflows/`)

**Problem:**
Read-only audits executed on 2026-12-14 against `main` (`8caff33`) confirmed:
- `npm audit --omit=dev --package-lock-only`: **0 production vulnerabilities** (`react@19.1.0`, `react-dom@19.1.0`).
- `dotnet list EnergyPortal.sln package --vulnerable --include-transitive`: **0 vulnerable NuGet packages** across `EnergyPortal.Api` and `EnergyPortal.Api.Tests`.
- `npm audit --package-lock-only`: **4 dev-only vulnerabilities (3 High, 1 Moderate)** in `@faker-js/faker` (high), `@redocly/cli` (high), `@redocly/respect-core` (high), and `glob` (moderate).

**Impact Analysis:**
- **Security (6/10):** Dev-only exposure (`0` production runtime findings), but three High advisories sit in the local/CI contract-linting toolchain.
- **Breakage (4/10):** Upgrading `@redocly/cli` (`^1.34.5`) may require checking `redocly.yaml` rule compatibility.
- **Maintenance (4/10):** Without a weekly scheduled audit workflow, future advisories will accumulate silently.

**Refactor Strategy:**
1. Author a local child implementation plan in `docs/implementation-plans/` and obtain owner approval before editing dependencies or CI.
2. Refresh `@redocly/cli` and transitive lockfile dependencies so `npm audit --audit-level=high` exits `0`, verifying `npm run verify` remains green.
3. Add the portfolio-standard weekly scheduled dependency-audit workflow (`XPS-01` Decision D6).

**Success Criteria:**
- [ ] `npm audit --omit=dev` and `npm audit --audit-level=high` both exit `0`.
- [ ] `npm run verify` (`typecheck`, `lint:openapi`, `build:web`, `test:dotnet`, `test:playwright`) passes locally and in PR CI.
- [ ] Weekly scheduled dependency-audit workflow runs and passes on `main`.

---

### LOW Priority (Score: 0-9)

_None yet (pending initial comprehensive code review under `XPS-01` Tranche 0)._

---

### Resolved Risks / Delivered Milestones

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

---

## Risk Summary

| Priority | Count | Total Effort | Status Distribution |
|---|---|---|---|
| HIGH (20-30) | 0 | 0 hrs | None |
| MEDIUM (10-19) | 1 | 1-2 hrs | 1 READY TO START (`ESP-MAINT-01`) |
| LOW (0-9) | 0 | 0 hrs | None |
| **Total Outstanding** | **1** | **1-2 hrs** | `ESP-MAINT-01` awaiting local child plan |
| Resolved | 4 | Phases 0-3 delivered | `ESP-P0`..`ESP-P3` |

---

## Potential Next Steps

### MEDIUM Priority
1. **Initial comprehensive code review (`Antigravity_Gemini_4_v1`)** - Unblocked by this backlog; scheduled in `XPS-01` Tranche 0 to surface any architectural, oracle, or negative-control findings.
2. **Portfolio lifecycle workflow adoption (`PORTFOLIO-LIFECYCLE` Phase 7)** - Add `Development Workflow` section in `README.md`, `docs/implementation-plans/_index.md`, and `docs/templates/implementation-plan.template.md`.

### LOW Priority
1. **Optional Toxiproxy Docker profile (`E:\_DockerData`)** - Deferred optional network-fault container profile from Phase 2 walkthrough.

---

## Maintenance Notes

- Update the version header and Risk Summary whenever items open, close, or change status.
- Cross-reference code reviews in `.review/` and approved plans in `docs/implementation-plans/`.
- Authoritative verification gate: `npm run verify` (`typecheck`, `lint:openapi`, `build:web`, `test:dotnet`, `test:playwright`).
