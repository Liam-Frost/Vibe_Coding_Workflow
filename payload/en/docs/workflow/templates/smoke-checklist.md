# Smoke Checklist

## Purpose

This checklist defines the **minimum safety checks** that must pass after any change.

Its goal is not completeness, but to ensure:
- The system still runs
- Core paths are not broken
- No obvious regression was introduced

---

## When to Run

- After any PR is merged
- Before tagging a release
- Before starting a new iteration (optional but recommended)

---

## Automated Checks

Anything a command can check belongs in the `smoke` list of `docs/governance/workflow.config.json` and is run with:

```
node scripts/workflow/verify.mjs --smoke
```

The list below is for what cannot be automated yet. Move an item out of it as soon as it gains a command.

---

## Smoke Checks

### Environment & Startup

- [ ] Project builds successfully
- [ ] Application starts without fatal errors
- [ ] Required environment variables are documented and present

---

### Core Functionality

- [ ] Primary user flow works end-to-end
- [ ] No runtime exceptions in common paths
- [ ] Basic error handling behaves as expected

---

### Data & State (if applicable)

- [ ] No unexpected data loss
- [ ] Existing data remains readable
- [ ] State transitions are sane

---

### Observability (if applicable)

- [ ] Logs are emitted for key actions
- [ ] Errors are visible and understandable

---

## Notes

- Passing smoke checks does NOT imply acceptance criteria are met
- Smoke checks are intentionally shallow
- Add checks sparingly; keep this list lightweight
