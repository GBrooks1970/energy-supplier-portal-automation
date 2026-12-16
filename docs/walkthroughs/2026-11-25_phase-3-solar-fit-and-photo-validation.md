# Walkthrough & Session Handover — `energy-supplier-portal-automation` (Phase 3: Solar Export / FiT)

**Date:** 2026-11-25  
**Worktree:** `<local-worktree>`  
**Standalone Project Repo:** `GBrooks1970/energy-supplier-portal-automation` (public since 2026-11-28; originally private during Phase 3)  
**Prior Walkthrough Archive:** `docs/walkthroughs/2026-11-24_phases-0-to-2-mvp-and-expansion.md`

> **Public-hygiene repair note (2026-12-16):** Local Windows workstation drive paths and stale private-visibility labels were redacted under owner decision A4 (2026-12-14) and approved plan `ESP-MAINT-01 v1` (2026-12-16). All original Git provenance, commit SHAs, and empirical verification figures remain unchanged.

---

## 1. Git Provenance

| Branch / PR | Commit SHA | Milestone |
|---|---|---|
| `main` (PR #1 merged) | `ea712c8` | Phase 2 merged cleanly (PR CI `45505953770` green in 1m 53s) |
| PR #2 (`feat/phase3-solar-fit`, open) | `da54d3d` | **Phase 3:** Solar Export / Feed-in Tariff (FiT) with multipart meter photo upload, MIME + magic-byte signature validation, SHA-256 hashing, and integer-pence credit reconciliation |

---

## 2. Phase 3 Empirical Verification (`npm run verify` on `da54d3d`)

| Gate | Command | Empirical Outcome |
|---|---|---|
| TypeScript | `tsc --noEmit` | **Passed** (0 errors) |
| OpenAPI 3.1 Lint | `redocly lint openapi/energy-portal.v1.yaml` | **Passed** (validated in **38 ms**, 0 errors, 0 warnings) |
| React / Vite Build | `vite build` | **Passed** (built in **1.36 s**) |
| `.NET 10` Unit & Integration | `dotnet test EnergyPortal.sln --configuration Release` | **18/18 passed**, 0 failed, 0 skipped (**1 s**) |
| Playwright Full Suite (6 projects) | `playwright test` | **42/42 passed** (**51.6 s**) |

### Phase 3 Additions Verified
- **Photo Security (`SolarPhotoValidator.cs`):** Enforces `image/png`, `image/jpeg`, `image/webp`, non-empty `<= 2 MiB`, and magic-byte signatures (rejects spoofed PNG MIME with `422 INVALID_PHOTO_SIGNATURE` and `.txt` with `422 UNSUPPORTED_PHOTO_TYPE`).
- **FiT Credit Math (`EnergyStore.cs`):** Rejects `exportDelta > generationDelta` (`422 EXPORT_EXCEEDS_GENERATION`) and `READING_TOO_LOW`; credits `7p/kWh` generation + `15p/kWh` export (`+100 kWh gen / +50 kWh export = £14.50 credit`, updating Alice's balance `£45.00` → `£30.50` / `3050p`) with `Idempotency-Key` safety and `billing-sync` fault protection.
- **Playwright Coverage (42 tests total):** 13 `api` (incl. multipart PNG upload, spoofed magic bytes, export > generation, `403` isolation), 6 each on `desktop-chromium` / `mobile-pixel` / `mobile-iphone` (18 E2E incl. `setInputFiles` meter photo upload + zero horizontal overflow), 4 `resilience`, and 7 `a11y` (WCAG 2.0/2.1 A+AA with `S7` invalid-photo alert state, **zero waivers**).

---

## 3. Next Actions
1. **Merge PR #2** once its `verify` GitHub Actions check passes on `ubuntu-latest`.
2. Register `energy-supplier-portal-automation` in `PORTFOLIO_BACKLOG.md`, `PORTFOLIO_CAPABILITY_MATRIX.md` (moving **Resilience / fault injection** from `Gap` → `Delivered`), and `portfolio-prompts/registry.yml`, or run a public-readiness audit if preparing to publish.
