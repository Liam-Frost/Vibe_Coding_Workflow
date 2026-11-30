---
version: 0.0.0
date: YYYY-MM-DD
range:                  # previous tag..this tag
outcome: pending        # pending | released | rolled-back
---

# Release <version>

A history document: once the release is done, append to it, do not rewrite it.

## Readiness

<The output of `node scripts/workflow/release-check.mjs`. If a blocking check was accepted anyway, say who accepted it and why.>

## Changes

<The change notes from `node scripts/workflow/changelog.mjs`.>

## Included iterations and decisions

- 

## Rollback plan

Written before the release is executed.

- How to roll back: 
- What triggers a rollback: 
- Pre-authorized: no   <!-- "yes" lets the agent roll back on its own when verification fails -->

## Execution

<The commands that were run, and by whom.>

## Verification

<What was checked after the release or deployment, and the results.>

## Outcome

<Released, or rolled back and why. Follow-up work, if any.>
