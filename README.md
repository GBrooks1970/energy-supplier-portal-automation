# Energy Supplier Portal Automation

Contract-first UK renewable energy supplier SUT (**C# / .NET 10 ASP.NET Core Minimal API** + responsive **React / Vite** customer portal) paired with a plain **`@playwright/test` + TypeScript** automation suite covering meter readings, integer-pence billing reconciliation, controllable resilience/fault injection, mobile-web viewports, WCAG accessibility (`axe-core`), and `k6` performance smoke testing.

## Architecture & Lanes

| Lane | Location | Coverage |
|---|---|---|
| **OpenAPI 3.1 Contract** | `openapi/energy-portal.v1.yaml` | Lint-gated via Redocly; runtime payloads validated via Ajv (`tests/contracts/openapiValidator.ts`) |
| **C# / .NET 10 SUT & Unit Suite** | `src/EnergyPortal.Api`, `tests/EnergyPortal.Api.Tests` | Integer-pence UK billing (standing charge + kWh × rate + 5% VAT), meter rollover, idempotency, local-only fault guard (`403` on non-local/Production) |
| **Responsive Customer Portal** | `src/EnergyPortal.Web` | Semantic HTML/ARIA React + Vite SPA built into `src/EnergyPortal.Api/wwwroot` |
| **API Contract & Rules** | `tests/api/energy-api.spec.ts`, `tests/api/phase2-api.spec.ts`, `tests/api/phase3-solar-api.spec.ts` | Schema checks, `READING_TOO_LOW` / `FUTURE_DATE_NOT_ALLOWED` `422`s, cross-account `403` isolation, idempotency, billing/payment math, regional tariff quotes, usage analytics, Direct Debit bounds, Solar/FiT multipart photo signature & credit checks |
| **Desktop & Mobile-Web E2E** | `tests/e2e/portal-journeys.spec.ts` | Read-only `@smoke` check, UI↔API billing reconciliation, one-off payment, public tariff quote calculator, Smart EV tariff switch, smart usage Day/Week/Month, Direct Debit update, Solar/FiT meter photo upload & credit reconciliation across `Desktop Chrome` + `Pixel 7` + `iPhone 14` |
| **Resilience & Fault Injection** | `tests/resilience/fault-resilience.spec.ts` | `billing-sync` 503 + retry recovery, `payment-gateway` timeout with zero balance drift, `tariff-lookup` malformed degradation, browser offline recovery |
| **Accessibility (WCAG A+AA)** | `tests/a11y/accessibility.spec.ts` | `@axe-core/playwright` across 7 representative states (Login, Dashboard, Validation Error, Reading Success, Fault Alert, Public Quote Results, Solar Invalid Photo Alert) — zero waivers |
| **Performance Smoke (`k6`)** | `perf/month-end-readings.k6.js` | Month-end surge threshold script (`p(95) < 300ms`, error rate `< 1%`) |

## Verification

```bash
npm run verify
```

Runs `typecheck` → `lint:openapi` → `build:web` → `test:dotnet` → `test:playwright` (all 6 Playwright projects).
