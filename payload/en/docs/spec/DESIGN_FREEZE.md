---
status: draft          # draft | confirmed. Setting "confirmed" is tier D: an agent asks first.
---

# Design Freeze

## Purpose

This document captures the **design boundaries** of the project: at the end of bootstrap for a new project, or as they stand today for a project being adopted. While `status` above is `draft`, nothing here is frozen yet.

It answers one question:

> “What have we decided must NOT change unless we intentionally reopen design?”

Once confirmed, this document:
- Prevents silent scope expansion
- Prevents AI from inventing new architectural assumptions
- Serves as the reference point for generating the initial document pack

---

## 1. Project Intent (Frozen)

- Core problem the project solves:
- Primary users / stakeholders:
- Core value proposition (1–2 sentences):

---

## 2. Explicit Goals (Frozen)

The project explicitly aims to achieve:

- [Goal 1]
- [Goal 2]
- [Goal 3]

These goals are considered **stable for the foreseeable future**.

---

## 3. Explicit Non-Goals (Frozen)

The project explicitly does NOT aim to:

- [Non-goal 1]
- [Non-goal 2]

These are not “later” items; they are intentionally excluded.

---

## 4. Architectural Direction (High-Level, Frozen)

At a high level, the project will follow:

- Architectural style / paradigm:
- Deployment model:
- State management approach:
- Integration boundaries:

(No low-level design details here.)

---

## 5. Key Constraints (Frozen)

The following constraints are considered binding:

- [Constraint 1]
- [Constraint 2]

(These may reference PROJECT_CONTRACT.)

---

## 6. Known Unknowns (TBD)

The following items are intentionally left unresolved:

- TBD-1:
- TBD-2:

These TBDs are acceptable at this stage and must not be silently resolved later.

---

## 7. Not Settled from the Code, Please Confirm

Only for a project being adopted; delete this section for a new one.

For an adopted project the code is the fact: every statement above about what the system does ends with `[code: path:line]`. This section lists what the code could not settle: intentions and policies taken only from a document (`[doc only: path]`), behaviour a document describes that could not be found in the code either way (`[unverified: path]`), and anything read from the code by interpretation. Each stays open until the owner confirms or corrects it.

- U-1:

---

## 8. Documents That Disagree with the Code

Only for a project being adopted; delete this section for a new one.

Each entry names the document and line, the code and line, and what each says. The statements above follow the code. For each entry the owner decides whether the document is out of date or the code is wrong.

- 

---

## 9. Freeze Confirmation

This document is confirmed when the `status` field at the top is changed to `confirmed` and that change is committed. The commit records who confirmed it and when.

- Notes (if any):

Once confirmed, this document is tier D. Changes require:
- Explicit discussion
- A new decision record (ADR or iteration-level contract)
