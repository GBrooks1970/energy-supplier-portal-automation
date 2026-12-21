---
version: 1
created: 2026-12-21T15:45Z
updated: 2026-12-21T16:09Z
local-edition-created: 2026-12-21T16:09Z
project: energy-supplier-portal-automation
type: implementation-plan
item: LIFECYCLE-P7-B4
status: in-progress
approved: "2026-12-21"
approved-by: project owner
merge-authority: owner
delivered: in-progress
language: en-GB
---

# Energy Supplier workflow · LIFECYCLE-P7-B4 v1

**Goal.** An engineer or agent using this checkout alone can find the
current decision, seek approval and verify delivery. This local edition
records the approved design for this project. The owner retains the original
decision privately.

## Evidence gathered before planning

Read-only inspection and planning are routine exemptions. Main at
`d789e7d` was the reference for this review. Maintenance #5 introduced
the workflow, index, template and [project contract](../project-contract.md).
Its main verification passed with 32 .NET tests and 55 Playwright tests.
The [audit policy](../dependency-audit-policy.md) and API specification
remain authoritative.

## Proposed design

Extend the existing `README.md` workflow and align the approval guidance
in `docs/templates/implementation-plan.template.md`. Preserve the existing
plan index and maintenance history. Make holds and linked revisions clear.
Keep both contract gates and the read-only smoke boundary. Leave test
controls, API, dependencies and CI untouched.

## Steps

1. Check the current decision, local contract, [backlog](../backlog.md)
   and open work. Commit this scoped decision and [index](_index.md)
   before editing guidance.
2. Apply the project-specific changes above. Keep one workflow section.
   Preserve earlier rows and decisions. Use project-relative paths with
   exact case and no dependency on an adjacent repository.
3. Verify the final tree and open a scoped draft. Repeat acceptance on
   the integrated revision before recording delivery in this plan and index.

## Verification

Use Node 24 and .NET 10. Run `npm ci`, `dotnet restore EnergyPortal.sln`,
`npx playwright install --with-deps chromium`, `npm run audit:deps` and
`npm run verify`. Run only against an isolated local test application.
Inspect the CI jobs. Record empirical results in dated implementation
logs and walkthroughs when delivery has been verified.

In disposable copies check every new local link, case and heading.
Remove the workflow heading and break the index link separately.
Both checks must fail, then pass after restoration. Exercise a proposal,
approval, a replacement and a broken reverse link. Simulate missing,
withdrawn and superseded authority at start, resume, each iteration and
delegation. Require all 12 holds and the four approved controls. Record
which results were simulated.

## Delivery and rollback

Use `codex/lifecycle-p7-b4`. The owner decides each merge and any
material scope change. Withdraw the draft if verification fails. After
integration preserve the evidence, propose a reviewed correction or revert,
repeat the affected checks and hold dependent registration until recovery.

## Decisions put to the owner

  - **Scope.** Adopt the local workflow without changing project status.
  - **Design.** Use the existing entry point and gates. Keep fault
    injection local and the smoke profile read-only.
  - **Publication.** Submit a project-only draft with role-based approval.
    Keep original decision wording private.

## Owner authorisation

> The project owner approved LIFECYCLE-P7-B4 v1 on 21 December 2026,
> including the design above, verification and draft publication.
> The owner retains each merge decision.

## Outcome

Approval recorded before implementation. Verification and delivery pending.
