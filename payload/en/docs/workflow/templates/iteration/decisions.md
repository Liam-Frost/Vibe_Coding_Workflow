# Decisions: <Topic>

Decisions made during this iteration. Append-only: to change one, set its `status` to `superseded` and add a new entry.

Format, with field names in English:

```markdown
### D-20261201-short-name One-line statement of the decision
- tier: B                 # B | C | D
- decided_by: agent       # human | agent
- reviewed: false         # false until the owner has looked at it
- status: active          # open | active | superseded
- why: the reason, drafted by the agent and reviewed by the owner
- rejected: option X (why not)
- paths: src/example/**
```

A long value may continue on indented lines under its field, with blank lines between paragraphs as long as each paragraph stays indented.

---

