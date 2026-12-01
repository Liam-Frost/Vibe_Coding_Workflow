# Decision Log

Decisions made outside an iteration. Decisions made during an iteration go in that iteration's `decisions.md`.

This file is append-only. To change a decision, set the old entry's `status` to `superseded` and add a new entry. `docs/governance/DECISION_INDEX.md` is generated from every log; do not edit it by hand.

Log a decision when choosing differently would matter to whoever maintains this later. Anything smaller is not worth an entry.

Entry format (field names stay in English because scripts read them):

```markdown
### D-20261201-short-name One-line statement of the decision
- tier: C                 # B | C | D
- decided_by: human       # human | agent
- reviewed: true          # an agent's decision starts as false until the owner has looked at it
- status: active          # open | active | superseded
- why: the reason, written by the owner in their own words for tier C
- rejected: option X (why not); option Y (why not)
- brief: docs/decisions/briefs/D-20261201-short-name.md
- paths: src/storage/**
```

Everything after the colon is the value, including a `#` (so "see issue #12" is kept whole). A long value may continue on indented lines under its field, with blank lines between paragraphs as long as each paragraph stays indented. For the four fields with a fixed vocabulary (`tier`, `decided_by`, `reviewed`, `status`) only the first word is read.

`status: open` marks a question that is still waiting for an answer. Open entries are what this project used to call TBDs.

---

