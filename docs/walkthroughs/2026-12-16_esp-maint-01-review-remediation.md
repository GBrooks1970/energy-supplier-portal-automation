# Walkthrough — `energy-supplier-portal-automation` (`ESP-MAINT-01` Review Remediation & Hardening)

**Date:** 2026-12-16  
**Standalone Project Repo:** `GBrooks1970/energy-supplier-portal-automation`  
**Branch:** `maint/esp-maint-01-review-remediation` (from `main` at `d06e5fc`)  
**Approved Plan:** [ESP-MAINT-01 v1](../implementation-plans/2026-12-15_esp-maint-01-review-remediation-and-hardening.md) (approved 2026-12-16 by Gary Brooks; Q-1..Q-4 all `(a)`)  
**Implementation Log:** [2026-12-16_esp-maint-01-review-remediation.md](../implementation-logs/2026-12-16_esp-maint-01-review-remediation.md)

---

## 1. Scoped Commit Provenance

| Commit SHA | Scope |
|---|---|
| `016ee8a` | Owner approval record (`ESP-MAINT-01 v1`), `_index.md`, `docs/templates/implementation-plan.template.md`, `docs/backlog.md` v2 (before any code edit) |
| `635bb0a` | OpenAPI 3.1 contract reconciliation, `redocly.yaml` (`security-defined` on) + scoped `/health` ignore, `@redocly/cli` `2.94.0` upgrade, `yaml` removal, `"license": "MIT"`, fail-closed `scripts/check-dotnet-audit.mjs` |
| `f04645b` | `.NET 10` API hardening (5-/6-digit rollover, `checked` math, backdated `422`, solar ceiling, `502` truncated `malformed-json`, loopback CORS + non-loopback `Origin` `403`, `POST /api/auth/logout`, `409` idempotency conflict, regional tariff parity, `TimeProvider`) and expanded 32-test xUnit suite |
| `9c1ed30` | React 19 SPA state isolation (`api.ts` + keyed `<AuthenticatedDashboard>`), 1-request decoupled `loadUsage`, `NaN` Direct Debit validation, per-panel `parseJsonSafe` alerts, dynamic solar defaults |
| `7608a15` | Strict `Ajv2020` operation validator (`FaultRule` explicit `type: object` + `unevaluatedProperties: false`), read-only `@smoke` fixtures, hydrated `authenticatedPage`, 8 honest zero-waiver WCAG A+AA states (`S1`–`S8`), negative-control specs |
| `b1bc684` | Hardened `.github/workflows/ci.yml` (Node 24 SHA-pinned actions, `permissions`, `concurrency`, `timeout-minutes`, early audit/unit gates) + weekly `.github/workflows/dependency-audit.yml` + `docs/dependency-audit-policy.md` |
| Docs/log/walkthrough commit | A4-authorised walkthrough path/visibility redactions with dated repair notes, `docs/project-contract.md`, expanded `README.md` with `## Development Workflow`, implementation log, and this walkthrough |

---

## 2. Empirical Local Verification Evidence

### Dependency Security Audits (0 Vulnerabilities Across All Stacks)

| Check | Command | Observed Result |
|---|---|---|
| npm runtime | `npm audit --omit=dev` | Exit `0` — `found 0 vulnerabilities` |
| npm high/critical | `npm audit --audit-level=high` | Exit `0` — `found 0 vulnerabilities` |
| npm full (all severities) | `npm audit` | Exit `0` — `found 0 vulnerabilities` |
| `.NET 10` NuGet (fail-closed) | `npm run audit:dotnet` | Exit `0` — `OK: 0 vulnerable NuGet packages across 2 projects (EnergyPortal.Api, EnergyPortal.Api.Tests).` |

### Authoritative Verification Gate (`npm run verify`)

| Gate | Command | Empirical Outcome |
|---|---|---|
| TypeScript | `npm run typecheck` | **Passed** (`0` errors) |
| OpenAPI 3.1 Lint | `npm run lint:openapi` | **Passed** (`@redocly/cli` `2.94.0`, `112 ms`, `0` errors, `0` warnings, `security-defined` active, `1` scoped `/health` 4xx exemption) |
| React / Vite Build | `npm run build:web` | **Passed** (`vite 6.4.6`, `30` modules, `3.33 s`) |
| `.NET 10` xUnit | `npm run test:dotnet` | **32/32 passed**, `0` failed, `0` skipped, `0` warnings (`TreatWarningsAsErrors`, `2 s`) |
| Playwright Full Suite | `npm run test:playwright` | **55/55 passed**, `0` failed, `0` skipped (`3.1 m`) |

#### Playwright Breakdown (55 Tests Across 6 Projects)
- **`api` (19 passed):** Strict `Ajv2020` negative controls, fail-closed NuGet audit parser negative controls, read-only `@smoke` (`/health`, account/readings/statements), login/logout revocation, `422` validation (`READING_TOO_LOW`, `READING_DATE_BEFORE_PREVIOUS`, `FUTURE_DATE_NOT_ALLOWED`), gas reading + 6-digit rollover (`880,050 kWh`), cross-account `403` across all account routes, `409` idempotency conflicts + payment bounds, regional tariff switch parity (`60p/day` South West, `55p/day` London, `9p` off-peak), usage analytics, Direct Debit bounds, Solar FiT PNG/JPEG/WebP + `409` + `422` ceilings/signatures/sizes/quarter, fault lifecycle, and non-loopback `Origin` `403` without wildcard CORS.
- **`desktop-chromium`, `mobile-pixel`, `mobile-iphone` (8 each = 24 passed):** Read-only `@smoke` + zero overflow, UI login & Alice → Bob sign-out isolation + server `401` token check, meter reading UI↔API reconciliation, payment + negative credit `-£15.00` formatting + UI rollover, public quotes, 1-request `Week` usage tab preserving unsaved Direct Debit edits + `NaN` client validation, regional Smart EV tariff switch, and Solar FiT photo upload.
- **`resilience` (4 passed):** `billing-sync` 503 recovery, `payment-gateway` 504 timeout zero-drift recovery, genuine `502` truncated `malformed-json` (`JSON.parse` `SyntaxError` proof + safe SPA alert keeping `RD-001`), browser offline abort recovery.
- **`a11y` (8 passed):** Zero-waiver WCAG 2.0/2.1 Level A & AA scans (`S1`–`S8`, including hydrated `S2`, public quote `S6`, solar invalid-photo `S7`, and populated solar table + Direct Debit update `S8`).

### Read-Only `@smoke` Verification

- `npm run test:smoke` (`Testing` server): **5/5 passed** (`39.1 s`), zero `/api/test/reset` calls.
- Live `ASPNETCORE_ENVIRONMENT=Production` server (`http://127.0.0.1:5089`, where `POST /api/test/reset` empirically returned `HTTP 403`): `npm run test:smoke` **5/5 passed** (`20.2 s`).

---

## 3. Mandatory Failing Negative Controls Verified

| Control Target | Fault Injected | Observed Result |
|---|---|---|
| `Risk 1` Rollover, backdated date, solar ceiling | Backdated `2026-10-20`, `generationKwh: 1000000`, lower reading without `isRollover: true` | Verified `422 application/problem+json` (`READING_DATE_BEFORE_PREVIOUS`, `INVALID_READING_FORMAT`, `READING_TOO_LOW`), zero HTTP 500s, zero ledger wrap (`DomainAndResilienceTests`, `Phase3SolarFitTests`, `energy-api.spec.ts`, `phase3-solar-api.spec.ts`). |
| `Risk 2` Genuine `malformed-json` & `Origin` guard | `tariff-lookup` `malformed-json` passed to `JSON.parse`; `POST /api/test/reset` with `Origin: https://evil.example` | Verified `502` `application/json` throwing `SyntaxError` while SPA renders fallback alert and `RD-001`; `403 TEST_CONTROL_FORBIDDEN` with no `Access-Control-Allow-Origin` (`DomainAndResilienceTests`, `LocalOnlyGuardAndHealthTests`, `fault-resilience.spec.ts`, `health.smoke.spec.ts`). |
| `Risk 4` Strict `Ajv2020` validator | `undocumentedField: 1`, `text/plain`, `quarter: '2026-Q9'`, `photoSha256: 'not-hex'`, undeclared `/health` `400` | Verified all 5 rejected deterministically (`tests/api/contract-validator.spec.ts`). |
| `Risk 5` Fail-closed NuGet audit parser | Simulated vulnerable package JSON, malformed JSON, and empty file via `--input` | Verified non-zero exit with `fail-closed` / package ID diagnostics (`tests/api/contract-validator.spec.ts`). |
| `Risk 6` Sign-out isolation & 1-request usage tab | Alice → Bob sign-out + old token reuse; edit Direct Debit then click `Week`; clear Direct Debit and submit | Verified old Alice token returns `401`, Bob never renders `FIT-UK-900101`, `Week` fires exactly `1` `GET /usage` request preserving `'99.00'`, and empty Direct Debit raises client alert with `0` `PUT` requests (`portal-journeys.spec.ts` across all 3 viewports). |
| `Risk 7` Read-only `@smoke` boundary | Execute `npm run test:smoke` against `ASPNETCORE_ENVIRONMENT=Production` (`POST /api/test/reset` = `403`) | Verified `5/5` `@smoke` pass cleanly with zero calls to `/api/test/reset`. |
| `Risk 8` Idempotency payload conflict | Reuse `Idempotency-Key` with altered reading value, payment amount, or solar photo bytes | Verified `409 Conflict` (`IDEMPOTENCY_KEY_CONFLICT`) across readings, payments, and solar submissions (`DomainAndResilienceTests`, `Phase3SolarFitTests`, `energy-api.spec.ts`, `phase3-solar-api.spec.ts`). |

---

## 4. Operational State & Next Steps

- Ready to push `maint/esp-maint-01-review-remediation` and open 1 consolidated unmerged PR targeting `main` (`GBrooks1970/energy-supplier-portal-automation`).
- Wait for GitHub Actions PR checks (`verify` + `Dependency audit`) to complete green, then hand off to the repository owner for explicit merge authority.
- Post-merge follow-ups (separate PRs as approved): close `ESP-MAINT-01` in `docs/backlog.md`, append `## Outcome` to the plan, refresh parent handover `v2` + `tools/ci/lifecycle-adoption.yml`, and prune the 4 already-merged remote topic branches (per Q-4).
