# Vibe Coding Workflow

[中文](README.zh.md)

An engineering workflow for building long-running software projects with coding agents. It is made of repository files, scripts and agent skills, and its purpose is to keep a project from collapsing under lost context, hidden decisions and unchecked automation.

It is not a prompt collection, and it is not a trick for making an agent write faster.

---

## Quick start: paste this to your agent

Open your agent (Claude Code, Codex and others) in your project and paste the whole block:

```text
Install Vibe Coding Workflow into the current project and initialise it. Work through these steps in order, finishing each before the next:

1. Clone https://github.com/Liam-Frost/Vibe_Coding_Workflow into a temporary directory. Do not clone it inside this project.
2. Ask me two questions: should the documents be in English or Chinese, and besides Claude Code and Codex, should adapters for opencode and Antigravity be generated too.
3. From the cloned directory, preview without installing:
   node init.mjs --target <absolute path of this project> --lang <en or zh> --dry-run
   Show me the files it lists as created, appended and kept.
4. After I confirm, run it again without --dry-run. Never overwrite a file that already exists in this project.
5. Back in this project, run these two commands and tell me the results:
   node scripts/workflow/lint-docs.mjs
   node scripts/workflow/session-context.mjs
6. If this project already has code, read .agents/skills/wf-adopt/SKILL.md and follow it step by step.
   If it is empty, read .agents/skills/wf-bootstrap/SKILL.md and follow that instead.
   Wherever it tells you to ask me first, stop and ask.
7. Ask me one question: would I like a line added at the end of this project's README saying that the project
   is developed with Vibe Coding Workflow, linking to https://github.com/Liam-Frost/Vibe_Coding_Workflow .
   Add it only if I say yes, as a single line appended at the end, changing nothing else in the README.
   If I say no, skip it and do not ask again.
8. Do not commit and do not push. Finish by listing the files added and changed, and delete the temporary directory from step 1.

Remind me of two things: the newly installed hooks take effect after I restart the session, and if I use Codex I must trust them once under /hooks.
```

Requires Node 18 or later. To install by hand, see [Manual install](#manual-install).

---

## The problems this addresses

Using an agent for an afternoon script goes well. Using one on a project that runs for months hits the same problems again and again, and none of them is about how well the prompt was written.

**1. Context gets lost, silently.**
A long session is compacted, or you open a new one, and the agent no longer knows what phase the project is in, which constraints apply, or what was decided last week. It does not tell you it forgot. It fills the gap with a guess.

**2. Rejected options leak into the implementation.**
You discuss three approaches and pick one. The details of the other two are still in context, and during execution the agent may blend them in. The more thorough the discussion, the worse this gets.

**3. The agent decides for you when information is missing.**
Where a requirement is unclear it does not stop and ask; it picks something reasonable and continues. Each choice is small: a default value, an error-handling style, which of two conflicting requirements wins. A few weeks later the project is full of decisions nobody made.

**4. Documents fall behind, and then mislead.**
Ask an agent to maintain a "current state" document and it grows without limit while drifting from the code. A stale document is worse than none, because the next session believes it.

**5. Confirming becomes a reflex.**
The obvious fix for the above is to make the agent ask about everything. Ask often enough and you approve without reading. As models improve, obvious errors become rarer and output gives you fewer reasons to pause. You end up with tidy code and passing tests, and nobody who can say why the system is the way it is.

**6. Switching tools means starting over.**
Rules written into one tool's proprietary configuration stop holding when you change tools or use several.

## How it addresses them

| Problem | Approach |
|---|---|
| Lost context | All project state lives in repository files. At session start and after compaction a script builds a snapshot from those files and injects it. You paste nothing |
| Rejected options leaking | Planning and execution run in separate sessions. Planning ends in a frozen contract; the executing session reads only that |
| Hidden decisions | Four decision tiers. Reversible local choices are made by the agent and logged for your review; hard-to-undo ones are asked first; governance documents and destructive commands are asked every time |
| Document drift | Only what code cannot tell you is written down. The hand-written state document is replaced by one generated at session start. Each iteration ends with a pass that checks documents against the code |
| Reflexive confirmation | Three fixed gates per iteration. The reason for an important decision is drafted by the agent and reviewed by you. Acceptance criteria state what each check does not cover, before any code exists |
| Tool lock-in | The rules are Markdown and the checks are dependency-free Node scripts. Each tool gets only a thin, generated adapter |

Delivery has rules too: a git hook checks the commit message format; the pull request body is generated from the iteration's files; a failing check cannot be passed by changing the test or the check; the session snapshot reports main-line CI and open security alerts. Whether the agent may merge or release is yours to set in the configuration.

Rules sit at the layer that matches what breaking them costs: principles in `AGENTS.md`, procedures in skills, checks that must happen in hooks, and the backstop in pre-commit checks and CI.

## What an iteration looks like

Small changes are just done. A change that touches a data model or a public interface, or will not fit in one session, goes through a full iteration:

| Step | Command | What happens |
|---|---|---|
| 1 | `/wf-brief` | You write the goals and non-goals in your own words |
| 2 | `/wf-gap-scan` | The agent lists missing information, conflicts and what it refuses to guess. No solution yet |
| 3 | `/wf-decide` | A subagent researches each important question and writes a decision brief to a file. You read the file; the working session stays clean |
| 4 | `/wf-contract` | The agent drafts the contract: scope, files it may touch, acceptance criteria. You confirm and it is frozen |
| 5 | `/wf-execute` | A fresh session starts from the contract alone. Files outside the list, acceptance tests and governance documents all trigger a question |
| 6 | `/wf-review` | Fresh-context subagents review in two layers: was the contract fulfilled, and does the code itself have defects. You are told which parts to read yourself |
| 7 | `/wf-pr` | Opens the pull request, waits for the checks, fixes or re-runs what fails, handles scanning alerts and bot review comments, and merges under your merge policy |
| 8 | `/wf-consolidate` | Duplicate decisions are merged, documents are checked against code, finished work is archived, as a diff you review |

You have three fixed gates: committing the brief, confirming the contract, merging. Merging is yours by default and can be handed to the agent in the configuration.

Two things work outside an iteration:

- **Code review on demand.** `/wf-review` reviews any scope you name (paths, a commit range, a pull request) at any time. Every finding must come with a failure scenario that can really happen, and unnecessary defensive code is itself a kind of finding.
- **Releases.** `/wf-release` runs a readiness check, derives the version and change notes from the commits, has the rollback plan written before anything is executed, verifies afterwards and leaves a record.

## Decision tiers

| Tier | Examples | Handling |
|---|---|---|
| A — autonomous | Local naming, implementation detail | The agent decides. No record |
| B — decide and report | Defaults, error-handling policy | The agent decides and logs it; you review before merging |
| C — ask first | Data model, public API, new dependency | You are asked first, with a decision brief; the agent drafts the reason and you review it |
| D — ask every time | The project contract, frozen documents, force push | You are asked every single time; cannot be pre-approved |

## Supported tools

| | Claude Code | Codex | opencode | Antigravity |
|---|---|---|---|---|
| Project snapshot at session start | Yes | Yes | Yes | Yes |
| Ask by tier before an edit | Yes | Denied, then retried with a one-shot consent | Yes | Yes |
| Reminder to update progress at end of turn | Yes | Yes | Folded into the snapshot | Partial |
| How far verified | Simulated events | Simulated events | Written from documentation | Written from documentation |

It also works in a chat tool with no hooks: run `node scripts/workflow/session-context.mjs` and paste the output.

## Manual install

Add it to an existing project:

```
node init.mjs --target path/to/your/project --lang en
```

Then open the project in your agent and run `/wf-adopt`. It reads the existing code and documents, drafts the design freeze, and proposes what to do with each document already there. It does not delete or rewrite your documents.

Start a new project from this repository as a template:

```
node init.mjs --new --lang en --yes
```

Then describe the project to your agent and run `/wf-bootstrap`.

| Option | Effect |
|---|---|
| `--lang en\|zh` | Language of the human-facing documents |
| `--tools all` | Also generate the opencode and Antigravity adapters |
| `--dry-run` | Preview without writing |
| `--git-hook` | Install two git hooks: one checks commit messages (Conventional Commits by default), one checks the documents |

Nothing that already exists in the target is overwritten. Running it again is an upgrade: only scripts, skills and adapters are refreshed.

## Who this is for

A good fit:

- Engineers building non-trivial systems that keep evolving
- Solo developers who use agents over long time horizons
- Teams that want agent help without giving up architectural control

Not a good fit:

- One-off scripts
- Prototypes that will be thrown away
- Letting an agent run to the end on its own with no intention of looking at the result

## Read next

- [WORKFLOW.md](WORKFLOW.md): the manual. Install details, decision tiers, the iteration loop, what is enforced where, configuration, per-tool notes.
- [REDESIGN.md](REDESIGN.md): the design rationale for this version and where the implementation differs from it (Chinese).

## Repository layout

```
init.mjs                 installer for both entry points
payload/common/          language-independent parts: scripts, skills, subagent prompts, AGENTS.md block
payload/en, payload/zh   human-facing document templates
selftest/                tests for the scripts and the installer
```

Run the tests with `node --test "selftest/*.test.mjs"`

## Status

- The scripts and the installer are covered by self-tests, including simulated hook events in the Claude Code, Codex and Antigravity formats.
- The opencode and Antigravity adapters were written from those tools' documentation and have not yet been run inside them.
- Installation and `/wf-adopt` have been run once on a real project and revised from what that turned up (see section 18 of REDESIGN.md). The other skills and the subagent prompts have not been run for real yet.
- No hook has yet been confirmed to load and fire inside a real tool.
- The workflow as a whole has not yet been through a full iteration on a real project.

## If it helps you

If the workflow is useful to you, a line at the end of your project's README helps others find it:

```markdown
This project is developed with [Vibe Coding Workflow](https://github.com/Liam-Frost/Vibe_Coding_Workflow).
```

The agent asks about this during installation. Saying no is perfectly fine.

## Philosophy

> AI should assist engineering decisions, not silently make them.
