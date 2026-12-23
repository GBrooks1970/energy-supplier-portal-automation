# Energy Supplier Portal Automation

Contract-first UK renewable energy supplier SUT (**C# / .NET 10 ASP.NET Core Minimal API** + responsive **React 19 / Vite** customer portal) paired with a plain **`@playwright/test` + TypeScript** automation suite covering meter readings, integer-pence UK billing reconciliation, controllable resilience/fault injection, mobile-web viewports, zero-waiver WCAG A+AA accessibility (`axe-core`), fail-closed dependency auditing, and an optional `k6` read-surge smoke script.

**Kanban board:** [backlog board](https://gbrooks1970.github.io/energy-supplier-portal-automation/), generated from [`docs/backlog.md`](docs/backlog.md)

## Architecture & Lanes

| Lane | Location | Coverage |
|---|---|---|
| **OpenAPI 3.1 Contract** | `openapi/energy-portal.v1.yaml`, `redocly.yaml` | Lint-gated via `@redocly/cli` 2.x (`security-defined` enabled); runtime responses validated via strict `Ajv2020` (`tests/contracts/openapiValidator.ts`) across status, `Content-Type`, and closed schemas |
| **C# / .NET 10 SUT & xUnit Suite** | `src/EnergyPortal.Api`, `tests/EnergyPortal.Api.Tests` | Integer-pence UK billing (standing charge + kWh × rate + 5% VAT truncated to whole pence), 5-/6-digit dial-tier rollover, `checked` arithmetic, SHA-256 idempotency `409` conflict guard, regional tariff parity, `TimeProvider` determinism, local-only `Origin`/host/environment guard, loopback CORS, and `POST /api/auth/logout` |
| **Responsive Customer Portal** | `src/EnergyPortal.Web` | Semantic HTML/ARIA React 19 + Vite SPA (`api.ts` + keyed `AuthenticatedDashboard`), built into `src/EnergyPortal.Api/wwwroot` |
| **API Contract & Rules** | `tests/api/*.spec.ts`, `tests/e2e/health.smoke.spec.ts` | Strict `Ajv2020` operation checks across all endpoints, negative controls for validator & fail-closed NuGet audit script, read-only `@smoke`, `422` boundaries (low/backdated/future/oversized), `409` idempotency conflicts, cross-account `403` isolation, gas readings, 6-digit rollover, regional tariff switch, and PNG/JPEG/WebP solar magic-byte validation |
| **Desktop & Mobile-Web E2E** | `tests/e2e/portal-journeys.spec.ts` | Read-only `@smoke` dashboard check, UI login & Alice → Bob sign-out isolation + server token revocation, UI↔API billing reconciliation, payments & negative `-£` credit formatting, UI rollover, public quotes, 1-request usage analytics tab preserving unsaved Direct Debit edits, `NaN` Direct Debit guard, regional Smart EV tariff switch, and Solar FiT photo upload across `Desktop Chrome`, `Pixel 7`, and Chromium-emulated `iPhone 14` |
| **Resilience & Fault Injection** | `tests/resilience/fault-resilience.spec.ts` | `billing-sync` 503 + retry recovery, `payment-gateway` 504 timeout with zero balance drift, genuine truncated `502` `malformed-json` (`JSON.parse` `SyntaxError` proof + safe SPA fallback), browser offline recovery |
| **Accessibility (WCAG A+AA)** | `tests/a11y/accessibility.spec.ts` | `@axe-core/playwright` across 8 hydrated representative states (`S1`–`S8`: Login, Dashboard, Validation Error, Reading Success, Fault Alert, Public Quote Results, Solar Invalid Photo Alert, Populated Solar Table + Direct Debit Update) — zero waivers |
| **Dependency Security & CI** | `scripts/check-dotnet-audit.mjs`, `.github/workflows/` | SHA-pinned Node 24 GitHub Actions, `npm audit` + fail-closed NuGet audit in PR `verify` CI and weekly scheduled `dependency-audit.yml` (`docs/dependency-audit-policy.md`) |
| **Optional Read-Surge Script (`k6`)** | `perf/month-end-readings.k6.js` | Optional local read-surge smoke script (`GET /accounts`, `GET /readings`, `GET /statements`; thresholds `p(95) < 300ms`, error rate `< 1%`); not run in default CI |

> **Mobile emulation disclosure:** The `mobile-iphone` Playwright project emulates `iPhone 14` viewport dimensions, device scale factor, touch events, and user-agent string on **Chromium** (`defaultBrowserType: 'chromium'`). True Safari/WebKit rendering is not installed or executed in this repository.

## Prerequisites

- **Node.js 24** (`npm` 11+)
- **.NET 10 SDK** (`10.0.x`)
- **Playwright Chromium browser:** `npx playwright install --with-deps chromium`
- **Optional (`k6`):** [Grafana k6](https://k6.io/) only if running `perf/month-end-readings.k6.js` locally

## Setup & Verification Commands

Install dependencies and restore `.NET` packages:

```bash
npm ci
dotnet restore EnergyPortal.sln
npx playwright install --with-deps chromium
```

### Authoritative Verification Gate

```bash
npm run audit:deps
npm run verify
```

`npm run verify` executes:
1. `npm run typecheck` — TypeScript strict check (`tsc --noEmit`)
2. `npm run lint:openapi` — Redocly OpenAPI 3.1 lint (`security-defined` enabled, zero warnings)
3. `npm run build:web` — Vite production build into `src/EnergyPortal.Api/wwwroot/`
4. `npm run test:dotnet` — `.NET 10` Release build (`TreatWarningsAsErrors`) and xUnit suite
5. `npm run test:playwright` — Full 6-project Playwright suite (`api`, `desktop-chromium`, `mobile-pixel`, `mobile-iphone`, `resilience`, `a11y`)

### Individual Lane Commands

| Command | Purpose |
|---|---|
| `npm run audit:deps` | Run `npm audit --omit=dev`, `npm audit --audit-level=high`, and fail-closed `npm run audit:dotnet` |
| `npm run audit:dotnet` | Parse `dotnet list EnergyPortal.sln package --vulnerable --include-transitive --format json` fail-closed |
| `npm run lint:kanban` | Fail when the committed Kanban board differs from `docs/backlog.md` (runs in `verify` CI) |
| `npm run kanban:sync` | Regenerate the Kanban board after a backlog edit |
| `npm run test:dotnet` | Run `.NET 10` xUnit domain, guard, CORS, logout, and resilience tests |
| `npm run test:smoke` | Run read-only `@smoke` tests (zero `POST /api/test/reset` calls; safe against `Testing` and `Production` targets) |
| `npx playwright test --project api` | Run REST API, OpenAPI `Ajv2020`, and negative-control specs |
| `npx playwright test --project desktop-chromium` | Run desktop browser E2E journeys |
| `npx playwright test --project mobile-pixel --project mobile-iphone` | Run mobile-web E2E journeys |
| `npx playwright test --project resilience` | Run controllable fault-injection and offline recovery specs |
| `npx playwright test --project a11y` | Run 8-state WCAG 2.0/2.1 A+AA accessibility suite |

### Local Development & Optional `k6` Read-Surge Run

Run the `.NET 10` API serving the built SPA on `http://127.0.0.1:5085`:

```bash
npm run build:web
ASPNETCORE_ENVIRONMENT=Development dotnet run --project src/EnergyPortal.Api/EnergyPortal.Api.csproj --no-launch-profile --urls http://127.0.0.1:5085
```

To run the Vite dev server (`http://localhost:5173`) against the local API, launch `npx vite` in a second terminal (`LocalDevCors` allows `http://localhost:5173` and `http://127.0.0.1:5173` in non-Production environments).

Optional local read-surge smoke run (against a running local server; read-only traffic on `GET /accounts`, `GET /readings`, `GET /statements`):

```bash
k6 run perf/month-end-readings.k6.js
```

## Synthetic Demo Credentials

All accounts are synthetic in-memory test fixtures seeded by `EnergyStore.cs` (never real customer data):

| Customer | Account ID | Email | Password | Meter | Seeded Postcode | FiT Reference |
|---|---|---|---|---|---|---|
| Alice Green | `GE-100001` | `alice.green@example.uk` | `GreenEnergy!2026` | Smart (`HasSmartMeter = true`) | `M1 1AE` | `FIT-UK-900101` |
| Bob Wind | `GE-100002` | `bob.wind@example.uk` | `WindPower!2026` | Standard (`HasSmartMeter = false`) | `SW1A 1AA` | `FIT-UK-900102` |

## Development Workflow

  - **What governs this change?** Check the [backlog](docs/backlog.md)
    for open risks, maintenance, delivered milestones and parked scope.
    Read the [project contract](docs/project-contract.md), the
    [OpenAPI specification](openapi/energy-portal.v1.yaml) and the
    [plan index](docs/implementation-plans/_index.md) before acting.
  - **Does it need a plan?** Record the reason for exempt work such as
    read-only investigation, planning or routine factual corrections.
    For substantive changes, including code, dependencies and CI, copy
    the [template](docs/templates/implementation-plan.template.md) into
    `docs/implementation-plans/`. Index and present the full proposal.
    Stop for explicit owner approval of that exact version.
  - **May work proceed?** Record the owner role, decision date, version,
    scope and merge authority. Commit the approved plan and index first.
    Check again on start, resume, each iteration and before delegation.
    Missing, withdrawn or superseded approval stops work. For a material
    change, retain the original, link the new version both ways and seek
    fresh approval.
  - **What proves delivery?** Every change must pass `npm run audit:deps`
    and `npm run verify` under the [audit policy](docs/dependency-audit-policy.md).
    Exercise negative controls for changes to behaviour or validation.
    Use only an isolated local application for fault injection. Keep
    `@smoke` read-only and never reset state in that profile.

Submit a scoped draft and inspect `verify` and, when triggered, `Dependency audit`.
The owner authorises each merge separately. Verify the integrated revision,
record results and skips in the plan and index, then preserve command output
and commit IDs in a dated, immutable log under `docs/implementation-logs/`
and a batch walkthrough under `docs/walkthroughs/`. Update the backlog and
handover as appropriate.
