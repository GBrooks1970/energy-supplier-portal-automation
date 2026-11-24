# Energy Supplier Portal Automation

Contract-first UK renewable energy supplier SUT (**C# / .NET 10 ASP.NET Core Minimal API** + responsive React/Vite UI planned for Phase 1) and plain **`@playwright/test` + TypeScript** automation suite covering meter readings, integer-pence billing reconciliation, and controllable resilience/fault injection.

## Current Phase: Phase 0 (Feasibility & Contract Probe)

- **OpenAPI 3.1 Contract:** `openapi/energy-portal.v1.yaml` (linted via Redocly)
- **Minimal .NET 10 API:** `src/EnergyPortal.Api` (`/health`, local-only guarded `/api/test/reset` and `/api/test/faults`)
- **xUnit Guard Tests:** `tests/EnergyPortal.Api.Tests` (proves non-local hosts and `Production` environments are refused with `403`)
- **Playwright Smoke Suite:** `tests/e2e/health.smoke.spec.ts`

## Verification

```bash
npm run verify
```

Runs `lint:openapi`, `dotnet test`, and the Playwright `@smoke` suite against a locally booted .NET 10 API instance.
