---
version: 1
created: YYYY-MM-DDTHH:MMZ
updated: YYYY-MM-DDTHH:MMZ
project: energy-supplier-portal-automation
type: implementation-plan
item: item-reference
status: proposed
approved: in-progress
delivered: pending
language: en-GB
---

<!--
  AUDIENCE: The owner, engineers and AI agents working on the project.
  PURPOSE:  Record an implementation plan as it was put for approval, the choices made, and what was delivered.
  LOCATION: docs/implementation-plans/YYYY-MM-DD_<item>-<slug>.md, with a row in docs/implementation-plans/_index.md.
  TEMPLATE: docs/templates/implementation-plan.template.md (copied from portfolio templates/implementation-plan.template.md).
  RULES:    Replace placeholder fields with actual UTC times, project and item. These defaults describe
            a presented proposal. During drafting use draft / pending / pending. Record the owner's
            decision below. For approval set status to approved, approved to the quoted UTC date,
            and add approved-by and merge-authority. Commit the approved plan before implementation.
            Set status and delivered to in-progress when work starts. On verified delivery use
            implemented and a quoted delivery date, with delivered-by, pull-request and merge-commit
            as applicable. Keep language last. Update updated and the index at each transition.
            For replacements link supersedes and superseded-by using adjacent filenames.
            Explain why work stopped, retain earned dates and request fresh approval.
            Once approved, the body is not edited to match the outcome;
            the Outcome section is appended, and a changed plan is a new version (bump `version`, add a
            'Changes in vN' line). Delete this comment from the written plan.
-->

# Implementation plan: [REQUIRED: item and title]

**Goal.** [REQUIRED: what the item achieves and which gate or rule it serves]

  - What is in scope and what is excluded?
  - Which observable results establish acceptance?

## Evidence gathered before planning

[REQUIRED: spikes, surveys and checks run before writing the plan, with what each showed. Say where they ran
and that they changed nothing in the repository.]

| Finding | Consequence for the plan |
|---|---|
| [finding] | [consequence] |

## Proposed design

[Explain current behaviour, proposed changes, affected interfaces and data flow. Compare
alternatives and name the risks, mitigations and required architecture decisions. Scale
detail to the work, including security exposure and residual risk where applicable.]

## Steps

[REQUIRED: numbered, specification first. Name every file to create or change, every pin, every check.]

1. [step]

## Verification

[REQUIRED: the checks and probes that will show the work is done, including at least one that must fail.]

## Delivery

[REQUIRED: branch, PRs, who merges, and any follow-up in other repositories.]

## Rollback

[Describe how to reverse the change and verify recovery.]

## Decisions put to the owner

[REQUIRED: each choice with its options and the recommendation; then the owner's answer.]

| Decision | Options | Recommended | Owner's answer |
|---|---|---|---|
| [decision] | [options] | [option] | [answer, date] |

## Owner authorisation

[Present the full saved plan and stop. Keep the exact approval and identity
in the owner's private record. After approval quote a project-specific
summary here with the owner role, UTC date, version, scope and separate
merge authority. A material revision needs a new decision.]

## Outcome

[Appended after delivery: what was delivered, where it differed from the plan and why, and links to the
implementation log, PRs and commits.]
