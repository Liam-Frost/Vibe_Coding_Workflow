# Acceptance Tests

## Purpose

This document defines **how we decide whether the system is “done.”**

It translates requirements into verifiable acceptance criteria.
If a requirement is not testable here, it is not complete.

---

## 1. Acceptance Principles

- Acceptance criteria must be objective
- “Looks correct” is not acceptable
- Manual and automated checks are both allowed
- Each criterion should map to one or more requirements
- "Does not cover" is written before implementation. A criterion whose gap nobody can state needs human review, not a quick approval

---

## 2. Acceptance Criteria

### AC-1: [Short title]

- Related requirement(s): FR-1
- Verify: [a command, or manual steps with the expected result]
- Proves: [what a passing check establishes]
- Does not cover: [what a passing check leaves unchecked]
- Notes (if any):

---

### AC-2: [Short title]

- Related requirement(s): FR-2
- Verify:
- Proves:
- Does not cover:
- Notes:

---

## 3. Failure Conditions

The following conditions explicitly indicate failure:

- ...
- ...

---

## 4. Deferred / Conditional Acceptance

Criteria that are acknowledged but deferred:

- AC-X: Reason for deferral

These must not be silently ignored.

---

## 5. Relationship to Smoke Checklist

- Smoke checklist covers minimal regression safety
- Acceptance tests cover feature-level correctness
- Passing smoke checks does not imply acceptance is satisfied

---

_Status: Draft / Active_
