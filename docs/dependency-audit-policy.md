# Dependency Audit Policy — energy-supplier-portal-automation

## Purpose

Prevent known security advisories from accumulating silently across the Node/TypeScript automation toolchain (`package-lock.json`) and `.NET 10` SUT / test packages (`EnergyPortal.sln`) between feature releases.

## Scope & Enforcement Gates

| Stack | Command | Failure Threshold | Execution Cadence |
|---|---|---|---|
| **Node runtime (`dependencies`)** | `npm audit --omit=dev` | Any vulnerability (Low+) | Every PR & `main` push (`ci.yml`), weekly (`dependency-audit.yml`) |
| **Node full tree (`devDependencies` + runtime)** | `npm audit --audit-level=high` | High or Critical vulnerability | Every PR & `main` push (`ci.yml`), weekly (`dependency-audit.yml`) |
| **`.NET 10` NuGet (top-level + transitive)** | `node scripts/check-dotnet-audit.mjs` | Any vulnerability across `EnergyPortal.Api` or `EnergyPortal.Api.Tests`, or malformed/incomplete JSON (fail-closed) | Every PR & `main` push (`ci.yml`), weekly (`dependency-audit.yml`) |

Combined local command:

```bash
npm run audit:deps
```

## Scheduled Workflow

`.github/workflows/dependency-audit.yml` runs every **Monday at 06:00 UTC** (`0 6 * * 1`), on manual `workflow_dispatch`, and on pull requests that modify the audit workflow, lockfile, `.csproj` files, or `scripts/check-dotnet-audit.mjs`. It executes with least-privilege `permissions: { contents: read }`, SHA-pinned actions, and uploads `npm-audit.json` and `nuget-audit.json` evidence artefacts retained for 7 days.

## Fail-Closed Guarantees

`dotnet list EnergyPortal.sln package --vulnerable --include-transitive` exits `0` even when vulnerable packages are reported. `scripts/check-dotnet-audit.mjs` parses the `--format json` output directly, confirms both `EnergyPortal.Api` and `EnergyPortal.Api.Tests` were audited, and exits non-zero if any vulnerability is present or if the JSON payload is empty or malformed.

This fail-closed behaviour is continuously verified by automated negative controls in `tests/api/contract-validator.spec.ts`.

## Exception & Remediation Process

1. **Zero waivers by default:** Fix advisories by upgrading the affected package or parent dependency and refreshing lockfiles cleanly.
2. **No silent weakening:** Never raise severity thresholds, remove audit steps, or bypass `scripts/check-dotnet-audit.mjs` to force a green build.
3. **Temporary exceptions (exceptional cases only):** If a dev-only advisory has no upstream fix, document the advisory ID, affected package, blast-radius assessment, and a hard expiry date in `docs/backlog.md` with explicit owner sign-off, and remove the exception as soon as a patched version lands.
