---
scope:                  # what was reviewed: paths, a commit range, a pull request, the staged changes
depth: quick            # quick | standard | deep
date: YYYY-MM-DD
reviewer:               # tool and model that did the review
---

# Code review: <Scope>

An on-demand review outside an iteration. It covers code quality only; there is no contract to check against.

## Summary

<Two or three sentences: the state of the code in this scope and the one thing most worth attention.>

## Findings

Each finding needs a concrete failure scenario that can occur in this project. Most severe first.

### F-1 <Short title>

- Severity: blocker | major | minor
- Location: path/to/file:line
- Failure scenario: 
- Suggested fix: 

```wf-findings
# id | severity | location | disposition
```

## Not examined

- 

What to change, and how, follows the usual sizing of a change: trivial, local or structural.
