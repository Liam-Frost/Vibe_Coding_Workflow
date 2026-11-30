---
id: YYYY-MM-DD-topic
depth: standard         # quick | standard | deep
round: 1
reviewer:               # tool and model that did the review, e.g. "codex / gpt-5.5"
---

# Review: <Topic>

Two layers. The contract review saw only the contract, the diff and the project contract. The code review looked for defects in the diff. Every finding cites a file and line.

## Verdict

<One paragraph: does the work fulfil the contract, and what stands in the way if not.>

## Findings

Each finding needs a concrete failure scenario that can occur in this project. `C-n` comes from the contract review, `F-n` from the code review. At most the configured number of findings, most severe first.

### F-1 <Short title>

- Severity: blocker | major | minor
- Location: path/to/file:line
- Failure scenario: <this input or state, reaching this line, gives this wrong outcome>
- Suggested fix: <the smallest change that removes it>

The block below is what the scripts read. Update the last field as findings are handled: `open`, `fixed`, `declined: <reason>`, `deferred: <where it is tracked>`, or `listed` for minor findings nobody will act on. A blocker left `open` stops delivery.

```wf-findings
# id | severity | location | disposition
```

## Contract review

### 1. Project contract

- 

### 2. Undeclared decisions

Choices visible in the diff that are missing from `decisions.md`.

- 

### 3. Documents out of date

- 

### 4. Acceptance evidence

The verification report as actually run.

### 5. Changes outside the touch list

- 

### 6. What the checks miss

- 

## Must-read for the owner

Files and line ranges worth reading personally, with one line each on why.

- 

## Not examined

What this review did not look at.

- 
