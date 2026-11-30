---
id: YYYY-MM-DD-topic
status: draft           # draft | confirmed. Setting "confirmed" is tier D: an agent asks first.
summary: One sentence on what this iteration delivers
touch:                  # globs execution may edit; anything else triggers a question
  - src/example/**
preapproved:            # tier C paths this iteration may change, each backed by an active decision
protected_tests:        # tests that define done; editing them during execution triggers a question
---

# Implementation Contract: <Topic>

Execution reads this file as its only brief. Once confirmed it is frozen.

## Scope (frozen)

In priority order.

1. 

## Non-goals

- 

## Hard constraints

Quote the relevant lines from `docs/governance/PROJECT_CONTRACT.md`.

- 

## Decisions relied on

- D-

## Explicit assumptions (need confirmation)

- 

## Open questions

Unresolved on purpose. When execution reaches one, it stops and asks.

- 

## PR plan

One pull request unless the scope is large or risky. For more than one, list them in merge order and say which scope items each carries and what it depends on.

1. 

## Acceptance criteria

"Does not cover" is written now, before any code. If nobody can say what a check misses, mark the criterion "needs human review".

### AC-1 <Short title>

- Verify: 
- Proves: 
- Does not cover: 

```wf-verify
# One line per criterion:  AC-1: <command>
```
