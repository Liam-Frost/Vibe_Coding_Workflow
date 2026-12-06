# AI-Assisted Software Engineering Workflow (Manual)

This manual is for people. The rules an agent reads live in the project's `AGENTS.md`, written there by the installer.

The workflow is built for long-running software projects that keep evolving. It is not tuned for one-off scripts or prototypes.

---

## 1. What it solves

| Problem | What addresses it |
|---|---|
| After a session ends or its context is compacted, the agent no longer knows the project state | State lives in files; it is re-injected at session start and after compaction |
| Options that were discussed and rejected leak into the implementation | Execution runs in a fresh session that reads one contract and nothing else |
| The agent quietly decides things when information is missing | Decisions are handled by tier, all are recorded, and the important ones are asked first |
| Documents keep growing and drift from the code | Only what code cannot tell you is written down; a consolidation pass runs at the end of each iteration |
| So many gates that confirming becomes a reflex | Three fixed gates per iteration; important decisions carry a reason you have reviewed |
| More and more review, and code that defends against everything | Review is sized to the risk; a finding must come with a real failure scenario |

## 2. Core ideas

- **Repository files are the single source of truth.** Chat is not long-term memory. Where chat and files disagree, files win.
- **Sessions are perishable.** Drop one and start another at any time. A new session needs nothing pasted into it.
- **The executing context sees conclusions only.** Explanations, research and rejected options stay in the planning session, a fork, or a file.
- **Rules sit at the layer that matches their cost.** Principles go in `AGENTS.md`, procedures in skills, checks that must happen in hooks, and the backstop in pre-commit checks and CI.
- **Every decision leaves a trace, and only the important ones interrupt you.** See section 5.
- **Writing and tidying are separate jobs.** Write as you work; tidy at the end of an iteration, in a fresh context.
- **You set how much autonomy the agent has.** Merging and releasing each have a policy switch; the workflow only supplies defaults.

## 3. Install

Requires Node 18 or later. The scripts have no third-party dependencies.

**An existing project**: run this from this repository to install the workflow into the target.

```
node init.mjs --target <project-dir> --lang en
```

Then open the project in your agent and run `/wf-adopt`. It first works out from the code what the project is today, then checks the existing documents against that, drafts the design freeze, proposes what to do with each document already there, and records the project's existing commit style and release process. It does not delete or rewrite your documents.

**When adopting an existing project, the code is the fact.** A project that adopts the workflow midway usually has documents that have fallen behind. `/wf-adopt` works by these rules:

- What the system does (behaviour, structure, data, interfaces) is settled from the code. Documents are leads and claims to check. Every such line of the design freeze cites the code: `[code: path:line]`.
- What the project intends (goals, non-goals, policies, reasons for a choice) cannot be seen in code. It may come from a document, labelled `[doc only: path]`, for you to confirm.
- Where a document and the code disagree, the design freeze follows the code and lists the document's claim beside it; you decide whether the document is stale or the code is wrong.
- What the code cannot settle is marked `[unverified: path]` and put to you, instead of a document's claim being passed off as fact.
- Each proposed hard constraint names where the code enforces it; one that only a document states is proposed as an intention.

`node scripts/workflow/doc-age.mjs` lists, for each document, when it last changed, how many code commits have landed since, and which code paths it mentions no longer exist, as a guide to which documents are likely stale. The document check warns when the design freeze cites documents but never the code.

**A new project**: create a repository from this one as a template and run this inside it.

```
node init.mjs --new --lang en --yes
```

It installs in place and then removes the template's own files. Describe the project to your agent and run `/wf-bootstrap`.

Options:

| Option | Effect |
|---|---|
| `--lang en\|zh` | Language of the human-facing documents. Default `en` |
| `--tools claude,codex` | Tools to generate adapters for. Default is these two; also `opencode`, `antigravity`, `all` |
| `--dry-run` | Print what would happen and write nothing |
| `--git-hook` | Install two git hooks: one checks commit messages, one checks the documents. An existing hook is never replaced |
| `--force-templates` | Also overwrite `docs/workflow/templates/` (your edits to the templates are lost) |
| `--force-template <name>` | Overwrite one named template only; may be repeated |

Install rules:

- Nothing that already exists in the target is overwritten.
- The only exceptions are the workflow's own parts: `scripts/workflow/`, `.agents/skills/wf-*`, `docs/workflow/WORKFLOW.md`, and the marked block inside `AGENTS.md`.
- Running it again is an upgrade: it refreshes those parts and leaves your documents alone.
- Templates are upgraded according to whether you edited them: one you never touched is replaced with the new version; one you edited is kept, and the output says it differs. The installer records the version of each template it wrote in `docs/workflow/.templates.json` to tell the two apart. In a project installed before that record existed, every template that differs is kept and reported.
- An upgrade does not change documents you have written, so their structure may differ from the new templates, in section numbering for instance. The scripts are not affected; they do not rely on section numbers.

Git hooks live in the repository's shared hooks directory: every worktree and every branch of the same repository uses one copy, while a separate clone needs its own install (`node scripts/workflow/install-git-hooks.mjs`), and the session snapshot reminds you when they are missing. Each hook first checks that the workflow's scripts exist in the current checkout and does nothing when they do not, so a branch or worktree without the workflow is never blocked by them.

Worth knowing before you install:

- **It adds a fair number of files.** The core is about 60 files (scripts, skills, templates, the manual). The Claude Code adapter is about 20, of which 12 are a copy of the skills; each of the other three is about 6. `--dry-run` lists every file, adapters included. Use `--tools` to generate only the ones you use.
- **What agents read is always in English.** `--lang` decides only the human-facing documents. The workflow block in `AGENTS.md`, the skills, the subagent prompts and the headers of the generated decision index are in English.
- **What `language` covers** is the workflow's documents and the agent's replies. Commit messages, pull request text and the project's published documents keep the language the project already uses.
- **Check what your project ships.** If it packages every tracked file or builds an image from the repository root, exclude `scripts/workflow/`, `docs/workflow/` and the tool directories from what is released. `/wf-adopt` looks for this and proposes the exclusions.

## 4. What a project contains afterwards

```
AGENTS.md                         always-loaded rules and document index (workflow part between markers)
.github/pull_request_template.md  pull request body template (not installed if the project has its own)
docs/
  governance/
    PROJECT_CONTRACT.md           invariants, forbidden actions, decision tiers
    workflow.config.json          configuration the scripts read: tier paths, policy switches, budgets
    DECISION_INDEX.md             generated decision index; do not edit by hand
  spec/DESIGN_FREEZE.md           the design freeze
  adr/                            architecture-level decisions
  decisions/
    log.md                        decisions made outside an iteration
    briefs/                       decision briefs
  iterations/<date-topic>/        one directory per iteration
  releases/                       release records
  reviews/                        on-demand review reports you asked to keep
  workflow/
    WORKFLOW.md                   this manual
    templates/                    templates for every workflow document
scripts/workflow/                 all the checking logic
.agents/skills/wf-*               skills
.claude/ .codex/ …                per-tool adapters, generated
```

There is no `AI_CONTEXT.md`. The hand-written cold-start snapshot is now generated from files at session start by `scripts/workflow/session-context.mjs`. In a chat tool with no hooks, run that script yourself and paste its output.

## 5. Decision tiers

| Tier | Test | Examples | How it is handled |
|---|---|---|---|
| A — autonomous | Local, reversible, nobody would choose differently | Local naming, implementation detail inside the touch list | The agent decides. No record |
| B — decide and report | Reversible, but a future maintainer would care | Error-handling policy, defaults, a module's internal structure | The agent decides, logs it as unreviewed, and you review before merging |
| C — ask first | Hard to undo, or reaching beyond the iteration | Public API, data model, new dependency, files outside the touch list, acceptance criteria, CI configuration | The agent asks. A decision brief is written. The agent drafts the reason and you review it |
| D — ask every time | Governance documents and destructive operations | The project contract, confirmed frozen documents, confirmation status, force push | You are asked before every single change. Cannot be pre-approved. Subagents may only propose |

- The tiers are described in `PROJECT_CONTRACT.md`. The path-to-tier mapping is `tiers` in `workflow.config.json`.
- No tier is forbidden outright.
- The difference between C and D: an iteration contract can pre-approve tier C paths, never tier D.
- CI configuration (`.github/workflows/**`) is tier C by default, so a failing check cannot be passed by editing the check.

The agent writes the `why` of every decision it logs, including the ones you make at its request: it drafts the reason from what you said and from the decision brief, keeps your wording where you gave one, and marks the entry unreviewed until you have read it. You review and correct; you do not have to write it. If, reading the draft, you cannot tell whether it is right, you do not understand the decision yet; go to section 7.

## 6. Sizing a change, and iterations

First judge how large the change is:

| Level | Test | Process |
|---|---|---|
| Trivial | No behaviour change | Just do it |
| Local | Local behaviour change, no tier C path, fits in one session | The agent says what it will change, does it, and logs tier B decisions in `docs/decisions/log.md` |
| Structural | Touches a tier C path, crosses modules, or will outlast one session | A full iteration |

A full iteration:

| Step | Command | Led by | Output |
|---|---|---|---|
| 1. Brief | `/wf-brief` | You | `brief.md` |
| 2. Gap scan | `/wf-gap-scan` | The agent | `gap-scan.md` |
| 3. Decisions | `/wf-decide` | You | Decision briefs, log entries |
| 4. Contract | `/wf-contract` | The agent drafts, you confirm | `contract.md` |
| 5. Execution | `/wf-execute` | The agent, ideally in a fresh session | Code, `state.md`, `decisions.md` |
| 6. Review | `/wf-review` | Reviewing subagents, then you | `review.md` |
| 7. Delivery | `/wf-pr` | The agent, under your merge policy | Pull requests, merges |
| 8. Wrap-up | `/wf-consolidate` | The agent tidies, you review | A diff to review |

You have three fixed gates:

1. **Committing the brief.** Goals and non-goals are in your words. The agent copies them and does not rephrase. If you cannot state them yet, have it interview you.
2. **Confirming the contract.** Read two things closely: the explicit assumptions, and each criterion's "Does not cover" line. Confirming means changing `status` to `confirmed` and committing.
3. **Merging.** By default you merge. You can hand that to the agent in the configuration; see section 10.

Every other interruption is a tier C or tier D question.

An iteration's phase is the `phase` field of its `state.md`: `brief`, `scanning`, `deciding`, `contracted`, `executing`, `reviewing`, `delivering`, `done`. The scripts rely on this field to know where things stand.

**Parallel iterations.** Run each iteration on its own branch or worktree. An iteration's files live in its own directory and decision ids are a date plus a short name, so parallel branches do not collide. Two conventions: do not have two iterations in the executing phase in the same checkout, and do not run `/wf-consolidate` while a session is executing.

## 7. When you do not understand a technical decision

Run `/wf-decide <question>`. A research subagent writes a decision brief under `docs/decisions/briefs/`; the main session keeps only the path and a three-line summary.

The brief has a "Your first guess" section. Fill it in before reading on. If you still have questions afterwards, pick a channel by size:

| Situation | Channel |
|---|---|
| One or two sentences will answer it | A side question (`/btw` in Claude Code and opencode, `/side` in Codex) |
| You need to go back and forth | A fork of the session (most tools have `/fork`) |
| The tool has neither | A fresh session told to read the brief |

The brief stands alone, so a fresh session works about as well as a fork. If a follow-up turns up something that changes the picture, have it added to the brief file: the brief is the only thing that travels back.

Once decided, state the conclusion in the main session. The agent drafts the reason for the log and shows it to you.

## 8. The decision log

- Decisions made during an iteration go in that iteration's `decisions.md`; others go in `docs/decisions/log.md`.
- Both are append-only. To change a decision, mark the old entry `superseded` and add a new one.
- An entry with `status: open` is what used to be called a TBD.
- `DECISION_INDEX.md` is generated: `node scripts/workflow/build-index.mjs`.
- Log a decision when choosing differently would matter to a future maintainer.
- A field's value may contain `#`, and a long reason may continue on indented lines under its field, with blank lines between paragraphs.

"Unreviewed" means settled but not yet seen by you: an agent's decisions, and entries migrated from older documents during adoption, where the decision was yours and the wording is an agent's. When unreviewed entries exceed the limit (10 by default), the session snapshot warns and `/wf-brief` refuses to open a new iteration. When output outruns what you can stand behind, another session does not help.

**Not every decision can be guaranteed to reach the log.** The only ones caught for certain are changes that land on specific paths. Small decisions made in passing are caught by three nets: the agent reports them during execution, the review reads them back out of the diff, and consolidation checks once more. Some will still slip through.

## 9. Code review

Review costs tokens and, done carelessly, pushes code toward defending against things that cannot happen. So it is sized to the risk, limited in rounds, and held to one standard: a finding must describe a failure that can really occur in this project.

### Three layers

| Layer | What it checks | Who does it |
|---|---|---|
| Contract review | Whether the contract was fulfilled: project-contract violations, unlogged decisions, documents left behind, whether verification really passes, changes outside the touch list, what the checks miss | A reviewing subagent with a fresh context |
| Code review | Correctness, security at the boundaries, errors that disappear, tests that do not test, unnecessary complexity | A code-reviewing subagent with a fresh context |
| External review | CodeQL, review bots on the pull request | Tools already running; `/wf-pr` handles their results |

### Three depths

| Depth | What the reviewer reads | Default for |
|---|---|---|
| `quick` | The diff | On-demand reviews |
| `standard` | The diff and the code it directly calls or is called by | Structural iterations |
| `deep` | As standard, plus an independent second pass by a different model or tool | Iterations that touch a tier C path |

Trivial and local changes are not reviewed by default. If you state a depth, that is the one used.

### On-demand review

`/wf-review` does not need an iteration. Ask it at any time to review a scope you name, at the depth you want:

- The scope can be paths, a commit range, a pull request, the staged changes, or a branch against the main line.
- There is no contract, so only the code review layer runs.
- The result comes back as a reply and no file is written, unless you ask to keep it; then it goes under `docs/reviews/`.
- It does not start fixing. What to change, and how, follows the sizing in section 6.

### What a finding looks like

Severity, file and line, failure scenario, and the smallest fix. Three severities:

| Severity | Meaning | Handling |
|---|---|---|
| `blocker` | Wrong results, data loss, a security hole or a crash on a path that will be exercised | Must be fixed, or declined with a reason. You settle a declined blocker |
| `major` | A real defect on a less common path, or a test that does not test what it claims | The implementer decides: fix, decline with a reason, or defer |
| `minor` | Worth knowing | Listed for you; not acted on by default |

Dispositions are recorded in the `wf-findings` block of `review.md`. While a blocker is unresolved the document check fails and `/wf-pr` will not start.

### Keeping code from becoming over-defensive

- **A finding needs a concrete failure scenario**: this input or state, reaching this line, giving this wrong outcome, and reachable in this project. No scenario, no finding.
- **At most 10 findings per review**, most severe first.
- **Trust what internal callers guarantee and validate where data enters the system.** A reviewer may not ask for: argument validation on internal calls, exception handling around calls that cannot fail, null checks on values that are never null, options or abstraction layers for needs nobody stated, compatibility code the contract does not require.
- **Unnecessary defence is itself a kind of finding.** Unreachable branches, exception handlers that hide errors and single-use abstractions are flagged, with what to delete.
- **New defensive code needs a test** showing that the failure it prevents can happen. If that test cannot be written, the finding was not a blocker.
- **The implementer may decline**, giving the reason in the disposition.

### Keeping the cost down

- The diff is reviewed, not the repository. Lock files and generated files are skipped.
- One reviewer, one pass by default. No parallel swarm.
- The re-check after fixes covers only the fixes, and only the blocker findings.
- At most two rounds of review and fixing. If blockers remain, it stops and hands them to you.
- If the project's pull requests already get a bot review, set `review.external` to `true` and the default depth drops one step.

### Reviewing with a different model

Recommended, not required. Two ways:

- Run `/wf-review` in a different tool. The review reads only files, so any tool can pick it up.
- Give the review subagents their own model per tool in `review.model`, then run `node scripts/workflow/sync-adapters.mjs`.

The implementer's tool and model are recorded as `executor` in `state.md`, the reviewer's as `reviewer` in `review.md`. The document check notes when they are the same, and fails a `deep` review where they are.

To test whether you understand what you are about to merge, run `/wf-quiz`.

## 10. Delivery: commits, pull requests, CI and merging

This part supports GitHub only and needs the `gh` CLI, signed in.

### Commit messages

Conventional Commits by default: `type(scope): description`, with `!` before the colon for a breaking change.

| `commit.convention` | Meaning |
|---|---|
| `conventional` (default) | The type must be one of `commit.types`: feat, fix, docs, refactor, perf, test, build, ci, chore, revert |
| `custom` | The subject must match the regular expression in `commit.pattern` |
| `none` | Only the subject length and the blank second line are checked |

The check runs from git's commit-msg hook, so it applies to you and to every tool. Merge, revert and fixup commits are not checked. An existing project's history is left as it is.

Pull request titles use the same format. Where the repository squash-merges, the commit that lands on the main line takes the pull request's title, and no local hook ever sees it, so it is checked separately: `/wf-pr` runs `node scripts/workflow/lint-commit.mjs --title "<title>"` before opening the pull request, and `docs/workflow/templates/ci-example.yml` shows the same check in CI. The ` (#123)` that GitHub appends on a squash merge does not count toward the subject length. Dependency bots write long titles that nobody edits, so a title matching `commit.long_subject_ok` is not checked for length; by default that is anything starting with `chore(deps…)` or `build(deps…)`.

### What `/wf-pr` does

1. **Preconditions**: no unresolved blocker in the review; the verify commands pass.
2. **Opens the pull request**, following the contract's PR plan, one at a time. The body is built from the iteration's files and has seven fixed sections: summary, iteration and contract, evidence, decisions, what the checks do not cover, must-read, rollback. If the project has its own pull request template, that template is the base: all its sections and checkboxes are kept, and the sections it lacks are added below.
3. **Waits for the checks** and classifies each failure before acting:

   | Kind | Handling |
   |---|---|
   | Caused by this change | Fix and push |
   | Flaky | Re-run, at most twice for the same job, and note it in `state.md` |
   | Failing before this change | Not fixed in this pull request; reported to you |
   | Infrastructure | Re-run once; report if it fails again |

4. **Handles scanning alerts and review comments**, each with a disposition, by the same standard as the internal review. A suggestion is not applied just because a tool made it.
5. **Merges** according to your merge policy.
6. **After a merge**, waits for the run it triggered on the default branch. If that fails it reports at once and does not start the next pull request on a broken main line.

### What the agent may do on its own

| Action | Handling |
|---|---|
| Push fix commits to a pull request branch it opened | On its own |
| Re-run failed jobs | On its own, up to a limit |
| Reply to a bot's review comment | On its own |
| Reply to a person's review comment | Drafts it; you send it |
| Change a test's assertion, skip or delete a test, loosen a check, edit CI configuration, dismiss a scanning alert | Tier C: asks first |
| Force-push | Tier D |
| Merge | According to `delivery.merge` |

### Merge policy

| `delivery.merge` | Meaning |
|---|---|
| `manual` (default) | The agent does not merge. It reports that the pull request is ready and stops |
| `ask` | It asks you once per pull request |
| `auto` | It enables GitHub's own auto-merge, gated by the repository's required checks |

`auto` never bypasses branch protection. Where the repository has no required checks, auto-merge would merge immediately, so that case is handled as `ask`.

### When the agent stays and when it leaves

| Situation | What happens |
|---|---|
| The iteration has several pull requests and the merge policy is `auto` | The agent stays in the session: waits for each merge, confirms the main line is healthy, moves to the next |
| Anything else | It ends after opening the pull request and handling the first round of results. Later status appears in the snapshot at the next session start |

### Delivery status in the session snapshot

At every session start the snapshot carries:

- whether the latest CI on the default branch passed
- the checks and merge state of the current iteration's pull requests
- counts of open alerts: code scanning, dependency vulnerabilities, leaked secrets

The data comes from a cache refreshed in the background, so it does not slow the start; the snapshot says how old it is. To refresh immediately, run `node scripts/workflow/delivery-status.mjs --refresh`. Without `gh`, or when it is not signed in, the section is left out.

The snapshot reports; it does not fix. Alerts at high severity or above raise a warning and block a release. Fixing a dependency alert means changing the dependency manifest, which goes through the normal change process.

## 11. Releases and deployments

The workflow does not decide how you release. It decides what is checked first, who gives the go-ahead, what is verified afterwards and what is written down. Run `/wf-release`.

1. **Readiness** (`node scripts/workflow/release-check.mjs`):

   | Check | If it fails |
   |---|---|
   | The working tree is clean | Blocking |
   | No iteration is in the executing, reviewing or delivering phase | Blocking |
   | No unresolved blocker findings | Blocking |
   | No unreviewed agent decisions | Blocking |
   | CI passes on the default branch at the current commit | Blocking |
   | No open alerts at high severity or above | Blocking |
   | The smoke commands pass | Blocking |

   You may accept a blocking failure and release anyway, but only you can, and it goes into the release record.

2. **Version and change notes** (`node scripts/workflow/changelog.mjs`): derived from the commits since the last tag. feat bumps the minor version, fix and perf the patch version, a breaking change the major version. Before 1.0.0 a breaking change bumps only the minor version; going to 1.0.0 is your call. The notes have two extra sections: the tier C decisions in this release, and the gaps the contracts declared in their checks.
   If the project has its own versioning and change notes, set `release.versioning` to `project` and this step follows the project's process instead. When most commits do not follow Conventional Commits, the script does not force a version out of them; it says that none can be derived.
3. **Rollback plan**: written before anything is executed, including whether you pre-authorize the agent to roll back on its own if verification fails.
4. **Execution**: according to the release policy.
5. **Verification**: waits for the release or deployment workflow, then runs the commands in `release.verify`.
6. **Record**: written to `docs/releases/<version>.md` and only appended to afterwards.

| `release.mode` | Meaning |
|---|---|
| `manual` | The agent prepares and hands you the commands |
| `ask` (default) | It asks you once per release |
| `auto` | It executes when every readiness check passes and the bump is not a major version |

With `release.commands` empty, a release means a tag and a GitHub release. If the project has its own release process, list its steps there in order. They are steps for the agent to follow, not a script: some may be steps a person performs, and the agent stops at those. `release.verify` holds commands that can be run as they are, with `node scripts/workflow/verify.mjs --release`.

Where a rule of the project is stricter than the release policy, the project's rule wins. If only the owner pushes tags, for example, the agent prepares everything else and stops before the tag.

**A hotfix** may skip the brief and the gap scan and go through as a local change. It may not skip a blocker finding or the readiness check. Afterwards, add a decision entry saying what was skipped.

## 12. Consolidation

`/wf-consolidate` runs at the end of an iteration, and the snapshot suggests it every five sessions. In a fresh context it does five things:

1. Merges duplicate or contradictory decision entries
2. Compares factual statements in documents with the code
3. Finds unlogged decisions in diffs and commit history
4. Archives finished iterations, brings `AGENTS.md` back under its line budget, regenerates the index
5. Where the same kind of problem appears twice, proposes making it a rule, a hook check or a test. It looks in particular at review findings repeated across two iterations and at checks recorded as flaky

It never rewrites anything silently. Its output is an uncommitted diff and a report for you to review. History documents (decision logs, ADRs, release records) can only be appended to and have their status changed; the project contract and confirmed frozen documents are off limits to it, and it can only propose.

## 13. Manual edits

The workflow does not require every change to go through an agent. After editing code by hand:

- Do not violate `PROJECT_CONTRACT.md`.
- If the edit affects a decision or an assumption, append an entry to `docs/decisions/log.md` with `decided_by: human`.
- What you forget is picked up from commit history at the next `/wf-consolidate` and listed for you to confirm.

## 14. Where the checks run

All logic lives in `scripts/workflow/`. Tool hooks, git hooks and CI call the same code.

| When | What happens |
|---|---|
| Session start, and after context compaction | The cold-start snapshot is injected, including delivery status |
| Before a file edit | Tier D asks every time; tier C asks unless pre-approved; files outside the touch list ask; acceptance tests ask |
| Before a command | Destructive commands such as force push and hard reset ask |
| End of a turn | A reminder if code changed and `state.md` did not |
| At commit (git hooks) | Whether the commit message follows the convention; whether the documents are structurally sound |
| CI | `lint-docs.mjs` as the backstop; see `docs/workflow/templates/ci-example.yml` |

The touch list applies during the executing, reviewing and delivering phases, so fixes made after review are bound by it too.

A hook that runs into trouble does not block the session, but it leaves a record. Input it cannot parse, an edit event with no file path in it, a command event with no command in it, or a call with an event name it does not know is written to `.workflow/hook-errors.jsonl`, and the next session snapshot warns about it. That is how you find out when a tool has changed its event format and the guard has stopped guarding.

The end-of-turn check has three strictness levels, set in `strictness.check_stop`: `off`, `remind` (the default, a note only), `block` (stop once so the agent updates first). Run two iterations on `remind` before deciding whether to tighten it. The check looks only at files: the agent either updates `state.md` or adds a line `no-update: <reason>` to it.

## 15. Tool support

| Capability | Claude Code | Codex | opencode | Antigravity |
|---|---|---|---|---|
| Snapshot at start | Hook | Hook | Plugin, sent with every request | Hook |
| Ask before an edit | Hook prompts directly | Hook can only deny; see below | Permission hook escalates to a prompt | Hook prompts directly |
| End-of-turn reminder | Yes | Yes | Folded into the snapshot | Only in `block` mode |
| Skills | `.claude/skills` (generated copy) | `.agents/skills` | `.agents/skills` | `.agents/skills` |
| Subagents | `.claude/agents` | `.codex/agents` | `.opencode/agents` | `.agents/agents` |

Things to know:

- **Codex hooks cannot prompt.** For tiers C and D in Codex, the hook denies the edit, the agent asks you in the conversation, and after you agree it runs `node scripts/workflow/consent.mjs grant <path> --note "..."` to record a one-shot consent, then retries. The consent covers the next attempt only, expires after 15 minutes, and every grant is logged locally. This step depends on the agent following the rule, so enforcement is weaker than in the other three tools.
- **Codex hooks must be trusted first.** After installing, open `/hooks` in Codex once and review them, or they will not run.
- **Codex does not delegate to subagents on its own.** The skills name the subagent to use at each step.
- **The opencode and Antigravity adapters were written from the official documentation and have not been run inside those tools yet.** Treat the first use as a test.
- **Hooks only guard edit tools and known destructive commands.** An agent that changes a file through a shell command is not stopped; you will see it in the diff.
- **Waiting for pull request checks** uses `gh`'s blocking wait commands as the baseline, which work in all four tools. Where a tool can subscribe to pull request events or schedule a wake-up, the skill says to prefer that.
- **The backstop when a tool lacks something**: the rules in `AGENTS.md`, plus the git hooks and CI.

After changing prompts, skills, the tool list or the review model, run `node scripts/workflow/sync-adapters.mjs` to regenerate the adapters. Do not edit the adapters by hand.

## 16. Configuration

`docs/governance/workflow.config.json` (itself tier D):

| Key | Meaning | Default |
|---|---|---|
| `language` | Language for the workflow's documents and the agent's replies. Does not govern commit messages, pull request text or the project's published documents | Chosen at install |
| `adapters` | Tools to generate adapters for | `claude`, `codex` |
| `tiers.C` | Tier C paths, as globs | CI configuration; add the rest per project |
| `tiers.D` | Tier D paths | The project contract, this file, the workflow scripts, each tool's hook configuration |
| `freezable` | Documents that become tier D once `status: confirmed` | The design freeze and every iteration contract |
| `destructive_commands` | Commands that ask first, as regular expressions | Force push, hard reset, forced clean, forced branch delete |
| `strictness.check_stop` | Strictness of the end-of-turn check | `remind` |
| `wip.max_unreviewed_decisions` | Limit on unreviewed agent decisions | 10 |
| `consolidate.every_sessions` | Sessions before consolidation is suggested | 5 |
| `budgets.agents_md_lines` | Line budget for `AGENTS.md` | 150 |
| `budgets.session_context_lines` | Line budget for the snapshot | 60 |
| `smoke` | Smoke-check commands | Empty |
| `commit.convention` | Commit message convention | `conventional` |
| `commit.pattern`, `commit.types`, `commit.max_subject` | Custom pattern, allowed types, subject length limit | Empty, ten types, 72 |
| `commit.long_subject_ok` | Subjects matching these patterns are not checked for length | Dependency-bot titles |
| `delivery.merge` | Merge policy | `manual` |
| `delivery.max_reruns`, `delivery.max_fix_attempts` | Limits on re-runs and on fixes for the same check | 2, 2 |
| `delivery.github` | Whether the snapshot queries GitHub | `true` |
| `delivery.alert_threshold` | Severity at which alerts warn and block a release | `high` |
| `delivery.status_ttl_minutes` | Age at which cached delivery status counts as stale | 60 |
| `review.max_findings`, `review.max_rounds` | Findings per review; rounds of review and fixing | 10, 2 |
| `review.depth` | Default depth when review is triggered automatically | `standard` for structural, `deep` when tier C is touched |
| `review.external` | Whether pull requests already get a bot review | `false` |
| `review.model` | Model for the review subagents, per tool | Empty |
| `review.skip` | Files left out of review | Lock files, build output, snapshot files |
| `release.mode` | Release policy | `ask` |
| `release.versioning` | Whether the version is derived from commits (`conventional`) or set by the project (`project`) | `conventional` |
| `release.commands`, `release.verify` | The project's own release steps, written for the agent; runnable checks after a release | Empty |
| `release.tag_prefix`, `release.require_ci` | Tag prefix; whether passing CI is required | `v`, `true` |

## 17. Scripts

All under `scripts/workflow/`, run with `node`.

| Script | Purpose |
|---|---|
| `session-context.mjs` | Print the cold-start snapshot |
| `guard-path.mjs <path…>` | Show which tier some paths fall in |
| `check-stop.mjs` | Check whether `state.md` is behind the code |
| `doc-age.mjs` | Signals that the project's own documents may be stale: last change, code commits since, code paths mentioned that no longer exist |
| `lint-docs.mjs` | Structural checks on the documents, including unresolved blocker findings |
| `lint-commit.mjs` | Check a commit message; called from the commit-msg hook. `--title` checks a pull request title |
| `install-git-hooks.mjs` | Install the two git hooks, shared by the repository's worktrees |
| `build-index.mjs` | Generate the decision index; `--check` only verifies it is current |
| `verify.mjs` | Run the acceptance commands of the current contract; `--smoke` runs the smoke commands; `--release` runs the post-release checks |
| `delivery-status.mjs` | Query delivery status; `--refresh` fetches now |
| `release-check.mjs` | Release readiness; `--offline` skips GitHub |
| `changelog.mjs` | Propose the next version and generate the change notes |
| `consent.mjs` | Record a one-shot consent (only for tools that cannot prompt) |
| `sync-adapters.mjs` | Regenerate the per-tool adapters; `--dry-run` only previews |
| `hook.mjs` | Common entry point for every tool's hooks; not run by hand |

## 18. Known limits

- Not every decision can be guaranteed to reach the log. See section 8.
- Path guarding has blind spots. See section 15.
- The end-of-turn check looks only at uncommitted changes. An agent that commits code and then stops is not reminded.
- Delivery and release support GitHub only.
- One query fetches at most 100 alerts; beyond that the count shows as "100+".
- Watching a pull request unattended depends on what each tool offers. The workflow provides blocking waits and a check at every session start.
- Whether a confirmation reflects real understanding is, in the end, up to you. What the workflow can do is make the part you need to read smaller and more specific.
