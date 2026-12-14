# Risks and Issues

[<- Back to Index](00_CODE_REVIEW_Antigravity_Gemini_4_v1_20261214T1739Z.md) | [Next: Project Review ->](03_PROJECT_REVIEWS/PROJECT_001_ENERGY_SUPPLIER_PORTAL_AUTOMATION.md)

**Reviewer:** AI assistant (Antigravity Gemini 4)  
**Date:** 2026-12-14T17:39Z  
**Source commit:** `8caff33bcf4fe5dee8534e08a16aaee697c5cc31`

Findings are ordered from highest to lowest priority across three **HIGH**, five **MEDIUM**, and two **LOW** risks. Every finding cites exact files and line numbers inspected on `main` (`8caff33`).

---

## Risk 1 (HIGH): Unhandled HTTP 500 on 6-digit meter rollover, unchecked integer overflow on Solar FiT credits, and unguarded backdated readings

### Risk Description/Explanation
The domain API contains three arithmetic and boundary validation gaps across meter reading submission and Solar Export / Feed-in Tariff (FiT) credit calculation:

1. `EnergyStore.SubmitReading` permits `valueKwh` up to `999999` (matching OpenAPI `maximum: 999999`) and skips the `422 READING_TOO_LOW` guard whenever `isRollover` is `true`. However, `BillingCalculator.CalculateConsumptionKwh` only handles 5-digit dials (`previousKwh < 100000`) and throws an unhandled `InvalidOperationException` when a 6-digit reading rolls over (e.g. `120000` followed by `50` with `isRollover: true`), returning an unhandled HTTP 500 instead of a `422 ProblemDetails`.
2. `EnergyStore.SubmitSolarExport` enforces no upper bound on `generationKwh` or `exportKwh` and multiplies deltas by rates (`7p/kWh` and `15p/kWh`) inside unchecked 32-bit `int` arithmetic. A large valid integer input (e.g. `generationKwh = 400000000`) silently wraps negative and debits the customer balance instead of crediting it.
3. `EnergyStore.SubmitReading` permits a `readingDate` earlier than the previous reading date, clamping `periodDays` to `1` and appending the backdated entry to the tail of `account.Readings`, which breaks chronological history and corrupts the `previous` lookup (`LastOrDefault()`).

### Evidence Outline
- [src/EnergyPortal.Api/BillingCalculator.cs](../../src/EnergyPortal.Api/BillingCalculator.cs) (lines 12-28):
```csharp
// src/EnergyPortal.Api/BillingCalculator.cs (lines 12-28)
public const int MeterDialModulus = 100_000;
...
public static int CalculateConsumptionKwh(int previousKwh, int currentKwh, bool isRollover)
{
    if (currentKwh >= previousKwh)
    {
        return currentKwh - previousKwh;
    }

    if (isRollover && previousKwh < MeterDialModulus)
    {
        return (MeterDialModulus - previousKwh) + currentKwh;
    }

    throw new InvalidOperationException("Current reading cannot be lower than previous reading without rollover.");
}
```
- [src/EnergyPortal.Api/EnergyStore.cs](../../src/EnergyPortal.Api/EnergyStore.cs) (lines 242-282): permits `ValueKwh` up to `999_999`, checks `if (request.ValueKwh < previous.ValueKwh && !request.IsRollover)`, calls `BillingCalculator.CalculateConsumptionKwh` without catching or validating `previous.ValueKwh < MeterDialModulus`, and computes `periodDays = Math.Max(1, parsedDate.DayNumber - prevDate.DayNumber)` without rejecting `parsedDate < prevDate`.
- [src/EnergyPortal.Api/EnergyStore.cs](../../src/EnergyPortal.Api/EnergyStore.cs) (lines 588-615) and [src/EnergyPortal.Api/Program.cs](../../src/EnergyPortal.Api/Program.cs) (lines 251-255): parses `int.TryParse` with no upper bound and computes `generationDelta * account.GenerationRatePencePerKwh` and `exportDelta * account.ExportRatePencePerKwh` in unchecked `int`.
- [openapi/energy-portal.v1.yaml](../../openapi/energy-portal.v1.yaml) (lines 379-384, 601-604): `SubmitReadingRequest.valueKwh` declares `maximum: 999999`, while `generationKwh` and `exportKwh` declare `minimum: 0` with no `maximum`.

### Impact Analysis
- Any caller exercising documented OpenAPI boundaries (`valueKwh` in `100000..999999` with `isRollover: true`, or large `generationKwh`/`exportKwh`) triggers a `500 Internal Server Error` or silent ledger sign corruption.
- For a showcase explicitly demonstrating integer-pence financial accuracy and contract-first validation, an unhandled 500 and silent integer wrap undermine core credibility.

### Refactor Recommendation and Strategy
1. In `EnergyStore.SubmitReading`, validate `isRollover` explicitly before calling `BillingCalculator`: either enforce 5-digit rollover (`previous.ValueKwh < 100_000 && request.ValueKwh < 100_000`) and return a `422` (`INVALID_ROLLOVER`), or support 6-digit modulus (`1_000_000`) consistently and document the dial rule in OpenAPI.
2. Reject `parsedDate < prevDate` with `422 READING_DATE_BEFORE_PREVIOUS` (and sort or invariant-check chronological history).
3. Enforce explicit maxima on `generationKwh` and `exportKwh` (e.g. `<= 999_999`) in both [openapi/energy-portal.v1.yaml](../../openapi/energy-portal.v1.yaml) and [src/EnergyPortal.Api/EnergyStore.cs](../../src/EnergyPortal.Api/EnergyStore.cs), and use `checked` arithmetic (or `long` intermediates) for monetary calculations.
4. Add xUnit and Playwright API boundary tests proving `422 ProblemDetails` on 6-digit invalid rollover, backdated readings, and oversized solar readings.

---

## Risk 2 (HIGH): `malformed-json` fault mode returns valid 503 ProblemDetails JSON (false-confidence resilience oracle) and global wildcard CORS weakens local-only test-control isolation

### Risk Description/Explanation
Two security and resilience design defects weaken the repository's flagship resilience and local-only guard claims:

1. **False-confidence `malformed-json` fault mode:** `FaultStore` defines three modes: `http-503`, `timeout`, and `malformed-json`. However, `malformed-json` returns `Results.Problem(..., statusCode: 503)` - completely valid `application/problem+json`. The Playwright resilience test (`tariff-lookup malformed fault degrades dashboard gracefully without crashing`) therefore only validates a standard 503 ProblemDetails error whose `detail` string contains the word `malformed`, never testing whether the React SPA survives unparseable JSON, truncated response bodies, or an upstream `200 OK` / `502` HTML error page.
2. **Global wildcard CORS over `/api/test/*` and `/api/accounts/*`:** `Program.cs` registers a global `AllowAnyOrigin().AllowAnyHeader().AllowAnyMethod()` CORS policy across all endpoints. Because `LocalOnlyGuard.IsAllowed` checks `Host` and loopback `RemoteIpAddress`, a malicious third-party page open in a developer's browser can still issue cross-origin `POST http://127.0.0.1:5085/api/test/reset` or `/api/test/faults` calls (the browser sends `Host: 127.0.0.1:5085` from loopback and CORS answers `Access-Control-Allow-Origin: *`).

### Evidence Outline
- [src/EnergyPortal.Api/FaultStore.cs](../../src/EnergyPortal.Api/FaultStore.cs) (lines 127-132):
```csharp
// src/EnergyPortal.Api/FaultStore.cs (lines 127-132)
"malformed-json" => Results.Problem(
    title: "Downstream service returned malformed data",
    detail: $"Simulated malformed payload from '{target}'.",
    statusCode: StatusCodes.Status503ServiceUnavailable,
    type: "https://energy-portal.local/problems/downstream-malformed",
    extensions: new Dictionary<string, object?> { ["errorCode"] = "DOWNSTREAM_MALFORMED", ["target"] = target }),
```
- [tests/resilience/fault-resilience.spec.ts](../../tests/resilience/fault-resilience.spec.ts) (lines 68-88): asserts `toContainText(/malformed|tariff-lookup/i)` which matches the JSON `detail` string rather than an actual client-side JSON parse failure fallback (`Unable to load tariff and account summary right now` or `Network error...` in [src/EnergyPortal.Web/App.tsx](../../src/EnergyPortal.Web/App.tsx), lines 211-222).
- [src/EnergyPortal.Api/Program.cs](../../src/EnergyPortal.Api/Program.cs) (lines 6-10, 13, 274-285):
```csharp
// src/EnergyPortal.Api/Program.cs (lines 6-10)
builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
        policy.AllowAnyOrigin().AllowAnyHeader().AllowAnyMethod());
});
```
- [src/EnergyPortal.Api/LocalOnlyGuard.cs](../../src/EnergyPortal.Api/LocalOnlyGuard.cs) (lines 21-41): permits `RemoteIpAddress is null` (required for `TestServer`) and loopback IPs, without checking `Origin` headers or restricting CORS on `/api/test`.

### Impact Analysis
- Reviewers inspecting the resilience suite will spot that `malformed-json` does not emit malformed JSON; a real upstream returning `200 OK` with broken JSON on `/statements`, `/readings`, `/direct-debit`, or `/solar-export` throws inside the shared `try/catch` in [src/EnergyPortal.Web/App.tsx](../../src/EnergyPortal.Web/App.tsx) (lines 224-252), silently aborting hydration of subsequent cards.
- Global wildcard CORS contradicts the defence-in-depth narrative established by `LocalOnlyGuard.cs`.

### Refactor Recommendation and Strategy
1. Change `"malformed-json"` in `FaultStore.cs` to emit genuinely invalid JSON (for example `Results.Text("{malformed-json-truncated", "application/json", statusCode: StatusCodes.Status502BadGateway)` or a `200 OK` truncated body), and update `App.tsx` to catch per-endpoint `.json()` parse errors with user-visible degradation banners instead of a single swallowing `try/catch`.
2. Update [tests/resilience/fault-resilience.spec.ts](../../tests/resilience/fault-resilience.spec.ts) (lines 68-88) to assert both that the raw API response fails `JSON.parse` and that the UI renders its safe fallback alert while preserving readings/statements.
3. Restrict CORS in `Program.cs` to explicit local Vite dev origins (`http://localhost:5173`, `http://127.0.0.1:5173`) in `Development` only, and disable cross-origin CORS on `/api/test/*` (or reject non-loopback `Origin` headers inside `LocalOnlyGuard`).

---

## Risk 3 (HIGH): Missing `docs/backlog.md` on `main` (`8caff33`) and incomplete public-repository governance and hygiene

### Risk Description/Explanation
Under the portfolio layout contract (`project-layout.md`), `docs/backlog.md` is a mandatory in-repo source of truth. On `main` (`8caff33`), `docs/backlog.md` does not exist yet - [PR #3](https://github.com/GBrooks1970/energy-supplier-portal-automation/pull/3) (`docs/energy-portal-backlog-v1`) is open awaiting owner merge to create `docs/backlog.md` v1. Beyond the unmerged backlog, the repository lacks standard portfolio governance records (`docs/project-contract.md`, `docs/adr/`, `docs/implementation-plans/_index.md`, `docs/implementation-logs/`, `CHANGELOG.md`), has a minimal 24-line [README.md](../../README.md) with no prerequisites or `Development Workflow` section, and exposes private local workstation paths and stale `(private)` status labels inside two committed public walkthroughs.

### Evidence Outline
- `git ls-files` on `main` (`8caff33`): contains `docs/walkthroughs/2026-11-24_phases-0-to-2-mvp-and-expansion.md` and `docs/walkthroughs/2026-11-25_phase-3-solar-fit-and-photo-validation.md`, with no `docs/backlog.md`.
- Open PR verified via `gh pr list`: PR #3 (`docs/energy-portal-backlog-v1`, opened `2026-12-14T17:32:44Z`) proposes `docs/backlog.md` v1 with 1 open MEDIUM risk (`ESP-MAINT-01`, Score 14, `READY TO START`). Note also that portfolio `registry.yml` currently lists `status: resting`, which will conflict with 1 open item once PR #3 merges.
- [docs/walkthroughs/2026-11-24_phases-0-to-2-mvp-and-expansion.md](../../docs/walkthroughs/2026-11-24_phases-0-to-2-mvp-and-expansion.md) (lines 4-5, 50, 54): publishes `Worktree: d:\_CLAUDE_COWORK\PROJ001\claude-outputs\wt-energy-supplier-phase0`, `Standalone Project Repo: GBrooks1970/energy-supplier-portal-automation (private)`, and `E:\_DockerData`.
- [docs/walkthroughs/2026-11-25_phase-3-solar-fit-and-photo-validation.md](../../docs/walkthroughs/2026-11-25_phase-3-solar-fit-and-photo-validation.md) (lines 4-5): repeats the local `d:\_CLAUDE_COWORK\...` path and `(private)` label even though the repository was made public on 2026-11-28.
- [README.md](../../README.md) (lines 1-24): omits Node 24 / .NET 10 SDK / Playwright Chromium / k6 prerequisites, local dev run instructions, synthetic test credentials, individual lane commands, and the portfolio `Development Workflow` section.

### Impact Analysis
- Until PR #3 merges, portfolio automation (`workspace_preflight.py`) classifies `energy-supplier-portal-automation` as `BLOCKED` due to missing `docs/backlog.md`.
- Hiring managers and engineers cloning this public repo lack clear setup instructions and encounter private developer drive paths and contradictory `(private)` labels in `docs/walkthroughs/`.

### Refactor Recommendation and Strategy
1. Owner merges [PR #3](https://github.com/GBrooks1970/energy-supplier-portal-automation/pull/3) to establish `docs/backlog.md` on `main`, and updates portfolio `registry.yml` `status` from `resting` to `active` while `ESP-MAINT-01` and triaged review items remain open.
2. Expand [README.md](../../README.md) with prerequisites (Node 24, .NET 10 SDK, `npx playwright install --with-deps chromium`, optional `k6`), local dev commands, synthetic demo credentials, individual test lane commands, disclosure of Chromium-backed `mobile-iphone` emulation, and a standalone `Development Workflow` section.
3. Add `docs/project-contract.md` and `docs/implementation-plans/_index.md` per portfolio conventions.
4. Decide whether to leave historical walkthroughs immutable with a dated addendum or redact local drive paths (`d:\_CLAUDE_COWORK\...`, `E:\_DockerData`) in a public-hygiene commit (recorded as Owner Question 1).

---

## Risk 4 (MEDIUM): OpenAPI 3.1 contract drift, dead schema parameters, and loose runtime schema enforcement

### Risk Description/Explanation
The repository positions OpenAPI 3.1 + Ajv validation as a first-class contract gate, but multiple contract-to-implementation mismatches and validator gaps allow drift to go undetected:

1. **Open schemas (`additionalProperties` never closed):** None of the 23 component schemas in `openapi/energy-portal.v1.yaml` declare `additionalProperties: false`, so undocumented fields (including `target` added by `FaultStore.cs`) pass Ajv silently.
2. **Draft-07 Ajv instead of OpenAPI 3.1 / JSON Schema 2020-12:** `tests/contracts/openapiValidator.ts` instantiates default `Ajv` (draft-07) with `strict: false` rather than `Ajv2020` (`ajv/dist/2020`), and only validates isolated response bodies when a test manually calls `assertMatchesSchema(name, body)` - never verifying HTTP status codes, `Content-Type` (`application/problem+json` vs `application/json`), or request schemas.
3. **Unvalidated schemas and routes:** Five schemas (`HealthResponse`, `LoginResponse`, `FaultRule`, `FaultListResponse`, `TestControlResponse`) and `POST /api/accounts/{accountId}/tariff-switch` are never validated via `assertMatchesSchema` in Playwright API tests; `phase3-solar-api.spec.ts` also omits `assertMatchesSchema('ProblemDetails', ...)` on its `422`/`403` assertions.
4. **Declared vs actual status-code and field drift:**
   - `GET /api/accounts/{accountId}` invokes `tariff-lookup` faults (`Program.cs:81`, emitting `503` and `504`), but OpenAPI omits both `'503'` and `'504'`.
   - `POST /readings`, `POST /quotes`, and `POST /solar-export/submissions` invoke fault targets that can return `504`, yet only `POST /payments` declares `'504'`.
   - `GET /health` declares `'400'` (`openapi/energy-portal.v1.yaml:51-52`), which the endpoint can never emit.
   - `QuoteRequest.hasEv` and `QuoteRequest.hasHeatPump` (`openapi/energy-portal.v1.yaml:785-790`, `Models.cs:59-60`) are passed by tests (`Phase2DomainTests.cs:37`, `phase2-api.spec.ts:9`) yet **never read** anywhere in `QuoteCalculator.cs` and omitted by `App.tsx`.
   - `info.summary` (`openapi/energy-portal.v1.yaml:5`) still states `(Phase 0 / MVP)`.
   - `redocly.yaml` (line 5) disables `security-defined: off` globally instead of declaring `security: []` on the few intentionally public operations.

### Evidence Outline
- [openapi/energy-portal.v1.yaml](../../openapi/energy-portal.v1.yaml) (lines 4-5, 51-52, 74-96, 118-148, 204-226, 357-402, 757-790): confirmed zero occurrences of `additionalProperties` across all 989 lines.
- [tests/contracts/openapiValidator.ts](../../tests/contracts/openapiValidator.ts) (lines 16-42):
```typescript
// tests/contracts/openapiValidator.ts (lines 16-21)
const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);

for (const [name, schema] of Object.entries(rawSpec.components.schemas)) {
  ajv.addSchema(schema, `#/components/schemas/${name}`);
}
```
- [src/EnergyPortal.Api/QuoteCalculator.cs](../../src/EnergyPortal.Api/QuoteCalculator.cs) (lines 12-85): `request.HasEv` and `request.HasHeatPump` are never referenced.
- [redocly.yaml](../../redocly.yaml) (lines 1-5): global `security-defined: off`.

### Impact Analysis
- Dead contract inputs (`hasEv`, `hasHeatPump`) mislead test authors into assuming EV/heat-pump eligibility rules are exercised when they are not.
- Missing `503`/`504` responses, open schemas, and unvalidated endpoints weaken the claim that OpenAPI 3.1 is the single contract source of truth.

### Refactor Recommendation and Strategy
1. Switch `tests/contracts/openapiValidator.ts` to `Ajv2020` (`import Ajv2020 from 'ajv/dist/2020'`), enable strict mode, and add an operation-level helper (`assertMatchesOperationResponse(method, path, status, contentType, body)`) that checks both `Content-Type` and schema automatically.
2. Add `additionalProperties: false` to all response schemas (keeping `ProblemDetails` explicitly declaring optional `target` or using `additionalProperties: true` only on RFC 9457 `ProblemDetails`), add `pattern` constraints for `quarter` (`^\d{4}-Q[1-4]$`) and `photoSha256` (`^[a-f0-9]{64}$`), align `503`/`504`/`400` responses, and update `info.summary`/`info.version`.
3. Either wire `hasEv` and `hasHeatPump` into `QuoteCalculator.Calculate` eligibility rules and UI checkboxes, or remove them from `QuoteRequest` and OpenAPI.
4. Re-enable Redocly `security-defined` and set `security: []` explicitly on `/health`, `/api/auth/login`, `/api/quotes`, and `/api/test/*`.

---

## Risk 5 (MEDIUM): Four dev-only `npm audit` advisories (3 High, 1 Moderate) and absent CI dependency-audit and workflow-hardening controls

### Risk Description/Explanation
Live security audits executed on `main` (`8caff33`) confirm a clean production surface (`0` production npm advisories, `0` NuGet vulnerabilities) alongside **4 dev-only npm advisories (3 High, 1 Moderate)** rooted in `@redocly/cli@1.34.24` (`^1.34.5`). Because `.github/workflows/ci.yml` runs neither `npm audit` nor `dotnet list ... --vulnerable`, and no scheduled weekly dependency-audit workflow exists, CI stays green while High advisories accumulate silently. In addition, `.github/workflows/ci.yml` omits least-privilege `permissions`, `concurrency` cancellation, and `timeout-minutes` caps.

### Evidence Outline
- Empirical `npm audit --omit=dev` output: `found 0 vulnerabilities` (exit `0`).
- Empirical `dotnet list EnergyPortal.sln package --vulnerable --include-transitive` output: `0` vulnerable packages across `EnergyPortal.Api` and `EnergyPortal.Api.Tests` (exit `0`).
- Empirical `npm audit` output (exit `1`):
  - `@faker-js/faker <=10.4.0` (High, `GHSA-qxc2-j82w-r537`) -> `@redocly/respect-core <=2.51.0` (High) -> `@redocly/cli <=2.33.2` (High, locked at `1.34.24`).
  - `glob <=14.0.5` (Moderate, `GHSA-c6wh-w8c3-cv3g`) -> `@redocly/cli`.
  - Reported remediation: major upgrade to `@redocly/cli@2.92.0`.
- [.github/workflows/ci.yml](../../.github/workflows/ci.yml) (lines 1-40): no `permissions:` block, no `concurrency:`, no `timeout-minutes:`, no audit steps, actions pinned only to floating `@v4` tags.
- Matches `ESP-MAINT-01` proposed in open [PR #3](https://github.com/GBrooks1970/energy-supplier-portal-automation/pull/3).

### Impact Analysis
- Although production runtime code (`react`, `react-dom`, `.NET 10` API) has zero reported vulnerabilities, three High advisories sit in the contract-linting toolchain used locally and in CI, and future production advisories would likewise go unnoticed without automated auditing.
- Unbounded job timeouts and default workflow token permissions leave CI unnecessarily permissive.

### Refactor Recommendation and Strategy
1. Under an approved implementation plan (aligned with `ESP-MAINT-01`), upgrade `@redocly/cli` to `2.x` (verifying [redocly.yaml](../../redocly.yaml) rule compatibility and `npm run verify`), confirming `npm audit --audit-level=high` and `npm audit --omit=dev` both exit `0`.
2. Add a production/high-severity audit check in `.github/workflows/ci.yml` plus a separate weekly scheduled `.github/workflows/dependency-audit.yml` covering both `npm audit` and `dotnet list EnergyPortal.sln package --vulnerable --include-transitive`.
3. Add `permissions: { contents: read }`, `concurrency` cancellation, `timeout-minutes: 15`, and SHA-pinned GitHub Actions to `.github/workflows/ci.yml`.

---

## Risk 6 (MEDIUM): React state and effect defects in monolithic `App.tsx` (cross-account state leak on sign-out, 7x redundant fetches on usage tab change, and `NaN` Direct Debit submission)

### Risk Description/Explanation
The entire frontend resides in a single 1,086-line component ([src/EnergyPortal.Web/App.tsx](../../src/EnergyPortal.Web/App.tsx)) managing 34 `useState` hooks. Three concrete runtime bugs stem directly from this state sprawl:

1. **Cross-account state leak on sign-out:** `handleSignOut()` clears `account`, `readings`, `statements`, `balancePence`, `usage`, and `directDebit`, but forgets to clear `solarSummary`, `quoteResult`, and all status/error banners (`accountError`, `readingStatus`, `readingError`, `paymentStatus`, `paymentError`, `switchStatus`, `switchError`, `ddStatus`, `ddError`, `solarStatus`, `solarError`). Signing out of Alice and signing in as Bob exposes Alice's FiT reference (`FIT-UK-900101`), solar submissions, and previous banners until overwritten (or permanently if a fetch fails). Furthermore, bearer tokens are stored in `localStorage` and never revoked server-side.
2. **7-request redundant fetch cascade on usage granularity click:** `loadAccountData` includes `usageGranularity` in its `useCallback` dependency array and is invoked by `useEffect([session, loadAccountData])`. Clicking `Day`, `Week`, or `Month` calls both `setUsageGranularity(g)` and `loadUsage(session, g)`. Because `setUsageGranularity(g)` invalidates `loadAccountData`, React immediately re-runs `useEffect`, firing 6 additional API calls (including a second duplicate `GET /usage`) and overwriting any unsaved edits in the Direct Debit form (`setDdPounds` / `setDdDay`).
3. **Missing `NaN` guard on Direct Debit update and hardcoded Alice solar defaults:** `handleUpdateDirectDebit` computes `Math.round(Number.parseFloat(ddPounds) * 100)` without checking `Number.isNaN`, serialising `null` and triggering a generic ASP.NET `400 Bad Request` rather than client validation or `422`. Meanwhile, `solarGenKwh`/`solarExpKwh` initialise to Alice's hardcoded `'4300'`/`'1950'` regardless of the logged-in user (Bob starts at `1000`/`400`), and the file input is not cleared after successful upload.

### Evidence Outline
- [src/EnergyPortal.Web/App.tsx](../../src/EnergyPortal.Web/App.tsx) (lines 286-295):
```tsx
// src/EnergyPortal.Web/App.tsx (lines 286-295)
function handleSignOut() {
  window.localStorage.removeItem(SESSION_KEY);
  setSession(null);
  setAccount(null);
  setReadings([]);
  setStatements([]);
  setBalancePence(null);
  setUsage(null);
  setDirectDebit(null);
}
```
- [src/EnergyPortal.Web/App.tsx](../../src/EnergyPortal.Web/App.tsx) (lines 203-263, 826-829): `loadAccountData` depends on `[loadUsage, usageGranularity]`, `useEffect` depends on `[session, loadAccountData]`, and the tab `onClick` triggers both `setUsageGranularity(g)` and `void loadUsage(session, g)`.
- [src/EnergyPortal.Web/App.tsx](../../src/EnergyPortal.Web/App.tsx) (lines 456-457): unguarded `Number.parseFloat(ddPounds)` and `Number.parseInt(ddDay, 10)`.
- [src/EnergyPortal.Web/App.tsx](../../src/EnergyPortal.Web/App.tsx) (lines 179-181, 196-198, 250-252): hardcoded Alice solar defaults and silent `catch` blocks suppressing `/readings`, `/statements`, `/direct-debit`, `/solar-export`, and `/usage` fetch failures.

### Impact Analysis
- Multi-user sessions in the same browser leak FiT data across accounts on sign-out.
- Every usage tab switch multiplies backend traffic by 7x and unexpectedly resets edited Direct Debit inputs.
- A 1,086-line single-file UI with silent `catch` blocks is harder for mid-level engineers to reason about, extend, or unit-test.

### Refactor Recommendation and Strategy
1. Remove `usageGranularity` from `loadAccountData`'s dependency array and move `loadUsage` into its own `useEffect([session, usageGranularity])` (or call it exclusively from the click handler plus initial mount).
2. Reset all user-scoped state (or remount an authenticated `<Dashboard key={session.accountId} />` child component) on sign-out, and add a `POST /api/auth/logout` endpoint to revoke tokens in `EnergyStore._tokens`.
3. Add `Number.isNaN` validation in `handleUpdateDirectDebit`, initialise solar input placeholders/defaults from `solarSummary.lastGenerationKwh` / `lastExportKwh`, and surface per-panel fetch errors rather than swallowing them.
4. Split `App.tsx` into focused feature components (`LoginCard`, `AccountOverview`, `MeterReadingCard`, `PaymentCard`, `UsageAnalyticsCard`, `DirectDebitCard`, `QuoteCalculatorCard`, `SolarExportCard`, `StatementsTable`, `ReadingsTable`) and a shared typed API client.

---

## Risk 7 (MEDIUM): Test suite isolation, hydration races, non-read-only `@smoke` tests, mislabelled `S6` a11y coverage, and undisclosed Chromium-backed `mobile-iphone`

### Risk Description/Explanation
Inspection of the Playwright fixtures, configuration, and test specs identified six test-engineering defects that reduce suite reliability and accuracy:

1. **Non-read-only `@smoke` profile:** [README.md](../../README.md) (line 13) advertises a `Read-only @smoke check`, yet 4 of the 5 `@smoke` executions (`energy-api.spec.ts:5` and `portal-journeys.spec.ts:5` across 3 viewports) depend on `customerSession`, which calls `POST /api/test/reset`. Running `npm run test:smoke` therefore mutates state and fails with `403 TEST_CONTROL_FORBIDDEN` against any non-local or `Production` environment. Even `health.smoke.spec.ts:12` hardcodes `environment: 'Testing'`, which fails against a `Development` or `Staging` server.
2. **Hydration race in `authenticatedPage` / `S2` accessibility scan:** `portalFixtures.ts` waits only for the `Account overview` heading (which renders synchronously from `localStorage` before `loadAccountData` resolves). In `accessibility.spec.ts` (`S2`), `AxeBuilder.analyze()` executes immediately without waiting for `current-balance`, `usage-summary`, `dd-current`, `solar-summary`, or tables to load, risking an audit of an empty skeleton.
3. **Mislabelled `S6` accessibility test:** `S6` is titled `Public tariff quote results and authenticated usage/Direct Debit view have zero WCAG A/AA violations`, but the test body never authenticates and scans only public quote results. `S7` scans only the invalid-photo alert, never a populated solar submissions table.
4. **Undisclosed Blink/Chromium override for `mobile-iphone`:** `playwright.config.ts` overrides `devices['iPhone 14']` with `defaultBrowserType: 'chromium'` (and CI installs only Chromium), without noting in `README.md` that WebKit is not exercised.
5. **Hardcoded dates and unguarded fault teardown:** Six test files hardcode `'2026-11-24'` (30 days after seeded `'2026-10-25'`) against live `DateTime.UtcNow` in `EnergyStore.cs:252`, coupling tests to wall-clock time instead of an injected `TimeProvider`. Meanwhile, `health.smoke.spec.ts:18-37` configures a fault without `faultController` teardown (leaking if line 30 fails), and `reuseExistingServer: !process.env.CI` clashes with `environment: 'Testing'` if a developer already runs the API in `Development`.
6. **Unscoped Page Object banner locators:** `PortalPage.statusBanner()` and `PortalPage.alertBanner()` match page-wide `role="status"` and `role="alert"`. Because up to 5 cards render banners simultaneously, triggering two actions in one test causes a Playwright strict-mode collision.

### Evidence Outline
- [tests/fixtures/portalFixtures.ts](../../tests/fixtures/portalFixtures.ts) (lines 50-63, 76-83):
```typescript
// tests/fixtures/portalFixtures.ts (lines 76-83)
authenticatedPage: async ({ page, customerSession }, use) => {
  await page.addInitScript((session) => {
    window.localStorage.setItem('energy_portal_session', JSON.stringify(session));
  }, customerSession);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Account overview/i })).toBeVisible();
  await use(page);
},
```
- [tests/a11y/accessibility.spec.ts](../../tests/a11y/accessibility.spec.ts) (lines 22-24, 71-83): `S2` scans immediately after `authenticatedPage`; `S6` uses unauthenticated `page` only.
- [playwright.config.ts](../../playwright.config.ts) (lines 9-10, 24, 47-50): `workers: 1`, `reuseExistingServer: !process.env.CI`, `use: { ...devices['iPhone 14'], defaultBrowserType: 'chromium' }`.
- [tests/e2e/health.smoke.spec.ts](../../tests/e2e/health.smoke.spec.ts) (lines 12, 18-37): hardcodes `environment: 'Testing'` and lacks `try/finally` or `faultController` cleanup.
- [tests/pages/PortalPage.ts](../../tests/pages/PortalPage.ts) (lines 82-88): page-wide `getByRole('status')` and `getByRole('alert')`.
- [README.md](../../README.md) (line 13): states `Read-only @smoke check` and `Desktop Chrome + Pixel 7 + iPhone 14` without disclosing Chromium emulation.

### Impact Analysis
- `@smoke` cannot safely run against a shared staging/production-like target despite README claims.
- `S2` a11y coverage is timing-sensitive, and `S6` overstates what it actually audits.
- Running tests on any clock prior to `2026-11-24` fails with `FUTURE_DATE_NOT_ALLOWED`.

### Refactor Recommendation and Strategy
1. Introduce a genuinely read-only `readOnlySession` fixture (logs in without calling `/api/test/reset`) for `@smoke` checks, and stop asserting `environment: 'Testing'` inside `@smoke` unless explicitly running local test mode.
2. In `authenticatedPage`, await hydrated dashboard signals (e.g. `balanceLocator()` not `'Unavailable'`, `usage-summary`, `dd-current`, and `solar-summary` visible) before yielding `page`.
3. Split or rename `S6` so public quote results and authenticated usage/Direct Debit/populated solar table states are both honestly scanned.
4. Inject .NET `TimeProvider` into `EnergyStore` (seeded to a deterministic clock in `Testing` or configurable via test control) so date-math tests do not depend on wall-clock `DateTime.UtcNow`.
5. Scope `PortalPage` status/alert locators to their owning card (`section[aria-labelledby=...]`), wrap `health.smoke.spec.ts` fault checks in `faultController` (or `finally` reset), and document Chromium-backed `mobile-iphone` emulation honestly in `README.md` (or add a WebKit project/CI step).

---

## Risk 8 (MEDIUM): `Idempotency-Key` semantic gaps and inconsistent regional tariff and VAT rounding rules

### Risk Description/Explanation
Several subtle domain-logic inconsistencies affect idempotency replay safety, tariff switching fidelity, and VAT rounding transparency:

1. **Idempotency key lacks payload-fingerprint verification and has inconsistent ordering:** `EnergyStore` returns the cached `201` reading/payment/solar submission whenever the `Idempotency-Key` matches, without checking whether the request body matches the original request. Reusing a key with a different payment amount silently returns the old receipt instead of `409 Conflict` / `422 IDEMPOTENCY_CONFLICT`. In addition, `Program.cs:258` validates the uploaded solar photo *before* checking idempotency (unlike readings/payments), and `App.tsx` uses `Date.now()` (`lines 145, 152, 182`) instead of `crypto.randomUUID()`, risking collision within the same millisecond.
2. **Regional standing-charge and off-peak loss on tariff switch:** `QuoteCalculator.Calculate` applies regional standing-charge adjustments (`+2p/day` South West, `-3p/day` London) and quotes off-peak unit rates (`9p/kWh` EV, `14p/kWh` Heat Pump), but `QuoteCalculator.LookupTariff` (`lines 87-94`) drops both regional adjustments and off-peak rates when a customer calls `POST /api/accounts/{accountId}/tariff-switch`.
3. **Undocumented VAT truncation vs monthly half-up rounding:** `BillingCalculator.CalculateCharges` (`line 40`) computes 5% VAT via truncating integer division `(subtotalPence * 5) / 100` (always rounding down, e.g. `19p * 5 / 100 = 0p`), whereas `QuoteCalculator.BuildQuote` (`line 115`) uses half-up rounding `(annualPence + 6) / 12` for monthly estimates, with no documented rounding policy or test covering non-exact VAT subtotals.

### Evidence Outline
- [src/EnergyPortal.Api/EnergyStore.cs](../../src/EnergyPortal.Api/EnergyStore.cs) (lines 227-234, 335-342, 569-576): dictionary keyed only by `accountId:op:key` with no payload hash comparison.
- [src/EnergyPortal.Api/Program.cs](../../src/EnergyPortal.Api/Program.cs) (lines 257-269): `SolarPhotoValidator.ValidateAsync` runs before `store.SubmitSolarExport` checks `_solarIdempotency`.
- [src/EnergyPortal.Web/App.tsx](../../src/EnergyPortal.Web/App.tsx) (lines 145, 152, 182, 337, 381, 520): `Date.now()` key generation.
- [src/EnergyPortal.Api/QuoteCalculator.cs](../../src/EnergyPortal.Api/QuoteCalculator.cs) (lines 55, 66, 77, 87-94, 113-115) and [src/EnergyPortal.Api/BillingCalculator.cs](../../src/EnergyPortal.Api/BillingCalculator.cs) (line 40).

### Impact Analysis
- A South West customer quoted `60p/day` for `Smart EV Renewable` receives `58p/day` after switching, creating an observable quote-to-account inconsistency.
- Silent acceptance of mismatched idempotent retries hides client retry bugs rather than signalling conflict.

### Refactor Recommendation and Strategy
1. Store a request-payload fingerprint alongside cached idempotency results and return `409 Conflict` (`IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD`) on mismatch; use `crypto.randomUUID()` in `App.tsx`.
2. Store customer postcode/region (and optional off-peak rate) on `EnergyAccountState` so `SwitchTariff` applies the exact rate quoted for that customer's region.
3. Document the UK VAT rounding rule explicitly (truncation vs HMRC half-up/half-even in integer pence) in OpenAPI and `BillingCalculator.cs`, and add boundary unit tests for subtotals not divisible by 20p.

---

## Risk 9 (LOW): Untested domain and negative-path branches and unwired read-only `k6` script

### Risk Description/Explanation
Although the 18 xUnit and 42 Playwright tests cover primary happy paths and core negatives well, significant implemented branches have zero automated coverage, and the performance script does not match its stated workload or run in CI:

1. **Unwired and read-only `k6` script:** [perf/month-end-readings.k6.js](../../perf/month-end-readings.k6.js) is neither exposed as an npm script nor exercised in CI (not even a quick smoke syntax/dry check). Despite its filename (`month-end-readings.k6.js`) and README description (`Month-end surge threshold script`), its VU loop (`lines 33-45`) executes only read-only `GET /accounts`, `GET /readings`, and `GET /statements` - never submitting a `POST /readings` mutation.
2. **Untested backend and UI code paths:**
   - Zero tests submit a `gas` reading (even though Alice is seeded with `RD-002` gas reading).
   - Zero HTTP or UI tests exercise `isRollover: true` (only 1 pure unit call exists in `DomainAndResilienceTests.cs:50`).
   - Zero tests exercise `image/jpeg`, `image/webp`, empty file (`EMPTY_PHOTO`), or `> 2 MiB` (`PHOTO_TOO_LARGE`) in `SolarPhotoValidator.cs`, nor `INVALID_QUARTER`, `INVALID_CONTENT_TYPE`, non-integer form fields, or `billing-sync` faults on `/solar-export/submissions`.
   - Zero tests cover payment min/max bounds (`< 100p`, `> 500000p`), short `paymentToken`, or negative/credit GBP formatting (`-GBP ...` / negative `formatGbp` branch).
   - Zero Playwright API tests cover `POST /api/accounts/{accountId}/tariff-switch` or cross-account `403` on `/payments`, `/tariff-switch`, `/usage`, `PUT /direct-debit`, and `POST /solar-export/submissions`.
   - `PortalPage.signIn` ([tests/pages/PortalPage.ts](../../tests/pages/PortalPage.ts), lines 10-14) is dead code; neither UI login (valid/invalid) nor UI sign-out is exercised by Playwright.

### Evidence Outline
- [perf/month-end-readings.k6.js](../../perf/month-end-readings.k6.js) (lines 18-46): only `http.get(...)` inside `export default function`.
- Verified via `git grep` across `tests/`: zero matches for `image/jpeg`, `image/webp`, `PHOTO_TOO_LARGE`, `EMPTY_PHOTO`, `INVALID_QUARTER`, or `signIn(` call sites; zero `gas` reading submissions; zero Playwright API calls to `tariff-switch`.

### Impact Analysis
- Regressions in JPEG/WebP magic-byte checks, gas billing, login/logout UI flows, or rollover HTTP handling would pass `npm run verify` undetected.
- Hiring managers inspecting `perf/month-end-readings.k6.js` will notice it never posts month-end readings and has no recorded run evidence in CI.

### Refactor Recommendation and Strategy
1. Add targeted xUnit and Playwright tests for gas readings, HTTP/UI rollover, JPEG/WebP/empty/oversized solar photos, `INVALID_QUARTER`, payment bounds, negative balance rendering, `POST /tariff-switch` API contract, and UI login/logout journeys.
2. Extend `perf/month-end-readings.k6.js` with a read/write mix (e.g. submitting unique idempotent readings or quotes alongside read traffic, plus pre-run reset or per-VU synthetic accounts) or rename it accurately to reflect read-surge traffic, and document/wire an optional `npm run test:perf` script.

---

## Risk 10 (LOW): Unused `yaml` devDependency, unreachable `404` branches, and ageing non-security lockfile majors

### Risk Description/Explanation
Minor hygiene and maintenance items remain in dependencies and dead branches:

1. **Unused devDependency:** `package.json` (line 33) installs `"yaml": "^2.9.1"`, which is never imported anywhere (contract parsing uses `js-yaml` in [tests/contracts/openapiValidator.ts](../../tests/contracts/openapiValidator.ts), line 3).
2. **Unreachable `404` branches behind `AuthorizeAccount`:** Because `AuthorizeAccount` (`Program.cs:41-56`) resolves the token's `accountId` and returns `403` whenever route `accountId != tokenAccountId` (and accounts cannot be deleted), every downstream `404 Account not found` branch (`Program.cs:88, 101, 136, 204, 228` and `EnergyStore.cs:224, 332, 381, 419, 499, 566`) is unreachable dead code.
3. **Ageing major versions (non-security):** `npm outdated` and `dotnet list --outdated` show newer majors for `vite` (`6.4.6` vs `8.4.3`), `typescript` (`5.9.3` vs `7.0.2`), `@vitejs/plugin-react` (`4.7.0` vs `6.3.1`), `js-yaml` (`4.3.2` vs `5.6.0`), `@types/node` (`22.20.5` vs `26.6.12`), `Microsoft.AspNetCore.Mvc.Testing` (`10.0.0` vs `11.0.1`), `Microsoft.NET.Test.Sdk` (`17.13.0` vs `18.13.0`), and `xunit.runner.visualstudio` (`3.0.2` vs `4.0.2`). Note that `Microsoft.AspNetCore.Mvc.Testing` `10.0.0` matches the pinned `net10.0` TFM and should remain on `10.x`.

### Evidence Outline
- [package.json](../../package.json) (lines 30, 33): declares both `js-yaml` and `yaml`; `git grep "from 'yaml'"` returns zero hits.
- [src/EnergyPortal.Api/Program.cs](../../src/EnergyPortal.Api/Program.cs) (lines 41-56, 88, 101, 136, 204, 228).
- Full `npm outdated` and `dotnet list EnergyPortal.sln package --outdated` outputs captured in [ANNEX/VALIDATION_AND_DEPENDENCY_AUDIT.md](ANNEX/VALIDATION_AND_DEPENDENCY_AUDIT.md).

### Impact Analysis
- Minimal immediate operational risk, but removing unused dependencies and clarifying dead `404` handling keeps the showcase crisp and maintainable.

### Refactor Recommendation and Strategy
1. Remove unused `yaml` from `package.json` and regenerate `package-lock.json` during the `ESP-MAINT-01` lockfile refresh.
2. Keep defensive null checks internal or document clearly why `404` is reserved for future account-lifecycle endpoints (and ensure OpenAPI only advertises `404` where reachable, or remove unused `404` responses).
3. Defer optional major upgrades (`vite`, `typescript`, `xunit.runner.visualstudio`) to a planned maintenance cycle while prioritising `@redocly/cli` under Risk 5.

---

## Recorded Owner Questions (Unattended Review)

Because this review ran unattended, the following decisions are recorded for owner confirmation during triage:

1. **Walkthrough path hygiene (Risk 3):** Should the two historical walkthroughs in `docs/walkthroughs/` remain strictly immutable as archived records, or should local workstation paths (`d:\_CLAUDE_COWORK\...`, `E:\_DockerData`) and stale `(private)` labels be redacted now that the repository is public?
2. **Rollover dial semantics (Risk 1):** Should 6-digit meter rollover (`1_000_000` modulus) be supported, or should `SubmitReading` cap `isRollover: true` strictly at 5-digit dials (`< 100000`) and return `422 INVALID_ROLLOVER` for 6-digit readings?
3. **WebKit engine coverage for `mobile-iphone` (Risk 7):** Should `mobile-iphone` remain Chromium-emulated (and be explicitly documented as viewport/UA emulation in `README.md`), or should CI install Playwright WebKit so `iPhone 14` runs on true WebKit?
4. **Dead `hasEv` / `hasHeatPump` quote fields (Risk 4):** Should `hasEv` and `hasHeatPump` be wired into `QuoteCalculator` eligibility rules and the UI form, or removed from `openapi/energy-portal.v1.yaml` and `Models.cs`?
5. **Optional Toxiproxy Docker profile (deferred from Phase 2 walkthrough):** Is the optional Toxiproxy Docker Compose profile still planned for a future phase, or should it be formally parked/closed in `docs/backlog.md` once PR #3 merges?

---

[<- Previous: Executive Summary](01_EXECUTIVE_SUMMARY.md) | [Back to Index](00_CODE_REVIEW_Antigravity_Gemini_4_v1_20261214T1739Z.md) | [Next: Project Review ->](03_PROJECT_REVIEWS/PROJECT_001_ENERGY_SUPPLIER_PORTAL_AUTOMATION.md)
