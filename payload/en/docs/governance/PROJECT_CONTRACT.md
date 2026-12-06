# Project Contract

## Purpose

This document defines the **hard constraints** of the project.

It serves as the project’s constitutional layer:
- What must never change
- What is explicitly forbidden
- What all future decisions and implementations must comply with

If there is any conflict between:
- code
- discussions
- iteration documents
- AI suggestions

**This document takes precedence.**

---

## 1. Invariants (Must Always Hold)

The following invariants must hold at all times:

<!-- wf:hard-constraints:start -->
- [Invariant 1 — describe precisely]
- [Invariant 2]
- [Invariant 3]
<!-- wf:hard-constraints:end -->

The lines between the markers are injected into every agent session. Keep each one short and self-contained.

Notes:
- Invariants are stable properties of the system.
- If an invariant needs to change, that is a **project-level decision**, not an iteration-level change.

---

## 2. Forbidden Actions (Explicitly Disallowed)

The following actions are explicitly forbidden unless this document is formally updated:

<!-- wf:hard-constraints:start -->
- [Forbidden action 1 — phrase it as "Do not ..."]
- [Forbidden action 2]
- [Forbidden action 3]
<!-- wf:hard-constraints:end -->

Examples (replace with project-specific rules):
- Changing public APIs without a major version bump
- Altering persisted data schema without migration strategy
- Introducing a new runtime dependency category

---

## 3. Non-Goals (Permanent)

The project explicitly does **not** aim to support or provide:

- [Non-goal 1]
- [Non-goal 2]

These are not “out of scope for now” items; they are intentionally excluded.

---

## 4. Stability Expectations

This project prioritizes:

- [ ] Long-term maintainability
- [ ] Backward compatibility
- [ ] Deterministic behavior
- [ ] Explicit over implicit behavior

(Check and adapt as appropriate.)

---

## 5. Decision Tiers

Who may decide what. The path-to-tier mapping that hooks enforce lives in `docs/governance/workflow.config.json`.

| Tier | Test | Examples | How it is handled |
|---|---|---|---|
| A — autonomous | Local, reversible, nobody would choose differently | Local naming, implementation detail inside the touch list | The agent decides. No record |
| B — decide and report | Reversible, but a future maintainer would care | Error-handling policy, defaults, internal structure of a module | The agent decides and logs it as unreviewed. You review before merging |
| C — ask first | Hard to undo, or reaching beyond the iteration | Public API, data model, new dependency, files outside the touch list, acceptance criteria | The agent asks. A decision brief is written. The agent drafts the reason and you review it |
| D — ask every time | Governance documents and destructive operations | This contract, confirmed frozen documents, confirmation fields, force push | The agent asks before every single change. A contract cannot pre-approve it. Subagents may only propose |

Project-specific tier C areas (mirror these as globs in `workflow.config.json`):

- [e.g. `src/db/schema/**` — persisted data model]
- [e.g. `package.json` — dependencies]

An iteration contract may pre-approve specific tier C paths for that iteration. It can never pre-approve tier D.

---

## 6. How This Document Changes

- Changes to this document are **rare**.
- This document is tier D: an agent must ask before every change and say what will change.
- Any change requires:
  - An explicit decision record (ADR)
  - A clear migration or impact plan
- Iteration-level documents must not override this contract.

---

_Last updated: YYYY-MM-DD_
