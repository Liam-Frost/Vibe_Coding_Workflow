<!-- workflow:start -->
## Engineering workflow

This project runs on a file-driven workflow. State lives in the repository, not in chat. Where chat and files disagree, files win. Where a document and the code disagree about what the system does, the code is the fact: say so and ask whether the document is stale or the code is wrong.

### Before you start

Run `node scripts/workflow/session-context.mjs` and read its output, unless a block titled "Workflow snapshot" is already in your context. It gives the hard constraints, the active iteration, open decisions and warnings.

### Language

Write the workflow's documents and your replies in the language named by `language` in `docs/governance/workflow.config.json`. Keep machine-read keys (frontmatter keys, decision field names) in English. Commit messages, pull request text and the project's own published documents stay in the language the project already uses for them.

### Size the change first

| Level | When | What to do |
|---|---|---|
| Trivial | No behaviour change | Do it |
| Local | Local behaviour change, no tier C path, fits in one session | Say what you will change, do it, log tier B decisions in `docs/decisions/log.md` |
| Structural | Touches a tier C path, crosses modules, or will outlast one session | Run a full iteration, starting with `/wf-brief` |

A full iteration is `/wf-brief`, `/wf-gap-scan`, `/wf-decide` per open question, `/wf-contract`, `/wf-execute` in a fresh session, `/wf-review`, `/wf-pr`, `/wf-consolidate`. Releases go through `/wf-release`.

### Decision tiers

| Tier | Meaning | What you do |
|---|---|---|
| A | Local, reversible, nobody would choose differently | Decide. No record |
| B | Reversible, but a future maintainer would care | Decide, then append a log entry with `decided_by: agent` and `reviewed: false` |
| C | Hard to undo or reaching beyond this iteration: public API, data model, new dependency, files outside the touch list, acceptance criteria | Ask first. Needs a decision brief. You draft `why`; the user reviews it |
| D | Governance documents, confirmed frozen documents, confirmation fields, destructive commands | Ask every time, naming the document and the exact change. Never pre-approved. Subagents may only propose |

The path-to-tier mapping is in `docs/governance/workflow.config.json` and hooks enforce it. A blocked edit is a question for the user, not an obstacle to route around.

Write the `why` of every decision you log, including one the user made at your request: draft it from what they said and leave the entry `reviewed: false` until they have read it. Never settle an unknown silently: record it as `status: open`.

### Where things are

Read these on demand, not up front.

| File | Read it when |
|---|---|
| `docs/governance/PROJECT_CONTRACT.md` | A change might touch an invariant |
| `docs/spec/DESIGN_FREEZE.md` | Deciding whether something is in scope for the project |
| `docs/iterations/<id>/contract.md` | Executing. It is your only brief |
| `docs/iterations/<id>/state.md` | Resuming work |
| `docs/governance/DECISION_INDEX.md` | Looking for a past decision (generated file) |
| `docs/decisions/briefs/` | You need the reasoning behind a tier C decision |
| `docs/adr/` | Architecture-level decisions |
| `docs/workflow/templates/` | Creating any workflow document |

### Writing back

- During an iteration, update `state.md` at each milestone: progress, next step, blockers. If nothing needs recording, add a line `no-update: <reason>`.
- Append decisions to the iteration's `decisions.md`, or to `docs/decisions/log.md` outside an iteration. Logs are append-only: change a `status`, never rewrite an entry.
- Do not hand-edit `DECISION_INDEX.md`. Regenerate it with `node scripts/workflow/build-index.mjs`.
- Record only what the code cannot tell a reader: intent, constraints, reasons, in-flight state, pitfalls.

### Explanations

When the user asks you to explain a technical choice and the answer would run past a few paragraphs, write it into a decision brief with `/wf-decide` instead of into this session. Then suggest they follow up in a side question, a fork, or a fresh session that reads the brief. The context that executes should hold conclusions, not the debate.

### Delivery

- Commit messages follow `commit` in the config (Conventional Commits unless changed). Pull request titles use the same format.
- Merging follows `delivery.merge`; tagging, publishing and deploying follow `release.mode`. Read the value; do not assume one.
- A failing check is fixed in the code. Changing an assertion, skipping a test, loosening a check, editing CI configuration or dismissing a scanning alert is tier C.
- Act on a review finding or a tool's suggestion only when it describes a failure that can really happen here. Validate where data enters the system; do not add defence against what internal callers already rule out.

### Reporting finished work

Evidence first (commands run and their output), then decisions and assumptions made, then what was not done or not verified, then the summary.
<!-- workflow:end -->
