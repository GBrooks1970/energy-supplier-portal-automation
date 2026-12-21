# Project Contract — energy-supplier-portal-automation

<!-- First-checked gate source per portfolio layout convention.
     One command per line under `## Gates`; ALL must pass before a change is gated green.
     Keep `## Gates` to bare commands only. -->

## Gates

npm run audit:deps
npm run verify

## Working norms

- **Contract-first OpenAPI 3.1:** `openapi/energy-portal.v1.yaml` is the authoritative API specification. Linted by `@redocly/cli` 2.x (`security-defined` enabled; scoped exemption only on `GET /health` in `.redocly.lint-ignore.yaml`) and enforced at runtime by strict `Ajv2020` (`tests/contracts/openapiValidator.ts`) across status codes, `Content-Type`, and closed component schemas.
- **Integer-pence domain arithmetic:** All monetary amounts use integer GBP pence inside `checked` arithmetic blocks. UK 5% domestic VAT on billing statements truncates down to whole pence (`(subtotalPence * 5) / 100`, aligned with HMRC VAT Notice 700 section 17.5); indicative monthly tariff quotes round half-up (`(annualPence + 6) / 12`).
- **Dial-tier meter rollover:** Readings up to `999,999` kWh use `100,000` modulus for 5-digit dials (`previous < 100,000`) and `1,000,000` modulus for 6-digit dials (`100,000..999,999`). Backdated readings (`readingDate < previous.ReadingDate`) return `422 READING_DATE_BEFORE_PREVIOUS`; solar readings above `999,999` return `422 INVALID_READING_FORMAT`.
- **Idempotency conflict protection:** Reusing `Idempotency-Key` with an identical request payload replays the cached `201` response; reusing it with a different payload (including a different uploaded solar meter photo SHA-256) returns `409 IDEMPOTENCY_KEY_CONFLICT`.
- **Local-only fault injection and CORS:** `/api/test/*` routes are guarded by `LocalOnlyGuard` (rejecting non-local hosts, non-loopback `Origin` headers, and `Production` with `403 TEST_CONTROL_FORBIDDEN`) and disable CORS explicitly. `malformed-json` returns `502 Bad Gateway` with genuinely unparseable truncated JSON bytes.
- **Read-only `@smoke` profile:** `npm run test:smoke` never calls `POST /api/test/reset` and passes against both `Testing` and `Production` environment names.
- **Deterministic test clock:** `.NET` `TimeProvider` reads optional `ENERGY_PORTAL_FIXED_UTC` in non-Production environments (`2026-11-24T12:00:00Z` in Playwright and xUnit fixtures) so billing period and future-date checks do not drift with wall-clock time.
- **Browser emulation honesty:** The `mobile-iphone` Playwright project runs `devices['iPhone 14']` viewport, touch, and user-agent emulation on Chromium (`defaultBrowserType: 'chromium'`), not Safari/WebKit.
- **Accessibility (zero waivers):** `@axe-core/playwright` enforces zero WCAG 2.0/2.1 Level A and AA violations across 8 representative states (`S1`–`S8`) after full dashboard hydration.
- **Dependency security:** `npm run audit:deps` enforces zero production npm vulnerabilities, zero high/critical dev npm vulnerabilities, and zero NuGet vulnerabilities (fail-closed via `scripts/check-dotnet-audit.mjs`), paired with weekly scheduled `.github/workflows/dependency-audit.yml` (`docs/dependency-audit-policy.md`).
- **Governance and merge authority:** Substantive work requires a saved, indexed, owner-approved plan in `docs/implementation-plans/` before editing code. The repository owner retains explicit merge authority for every pull request.
