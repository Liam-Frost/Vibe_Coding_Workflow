---
name: wf-adopt
description: Bring an existing project under the workflow. Establishes the current state from the code, checks the existing documents against it, drafts a design freeze that describes what the code does, and proposes where each existing document should go. Use right after the workflow is installed into a repository that already has code.
---

# Adopt an existing project

An existing project already has a design, decisions and documents. Adoption writes down what is true today so later sessions can rely on it. It does not redesign anything.

## The code is the fact; documents are leads

A project that adopts the workflow midway usually has documents that have fallen behind the code. Everything adoption writes becomes the ground later sessions stand on, so it must describe what the code does, not what a document says it does.

- **What the system does** (behaviour, structure, data, interfaces, what runs where): settle it from the code. A document is a pointer to where to look and a claim to check, never the evidence.
- **What the project intends** (goals, non-goals, policies, why something was chosen): the code cannot show it. Take it from the documents, label it as coming only from a document, and have the user confirm it.
- **When a document and the code disagree**, describe what the code does, record the document's claim beside it, and ask the user which is wrong: a stale document, or a bug in the code. Do not decide that yourself.
- **When you cannot settle something from the code**, say so and ask. Do not fill the gap from a document and present it as fact.

## Steps

1. **Survey the code first.** Before reading any prose, build your own picture from the code: entry points and how the program starts; the main components and how they call each other; the data model and where it is stored; external interfaces (HTTP routes, CLI commands, files written, other services called); configuration and its defaults; the tests and what they cover; CI and the build. Note where each thing lives, by path and line.

   Then **read the documents** (README, the existing `AGENTS.md` or `CLAUDE.md`, everything under `docs/`) in full, as a list of claims to check against that picture. Run `node scripts/workflow/doc-age.mjs` first: it shows, for each document, when it last changed, how many code commits have landed since, and which code paths it mentions that no longer exist. A document with many code commits since its last change, or with dead paths, is likely stale; check it with extra care. Only when the documents run past roughly ten thousand lines, use the `wf-retriever` subagent to tell you which ones matter, and then read those in full yourself.

   Also find out **what the project ships**: packaging scripts, `.dockerignore`, `MANIFEST.in`, a `files` list in a package manifest, release workflows. Installing the workflow added files to the repository (`scripts/workflow/`, `docs/workflow/`, `.agents/` and the tool directories). If the project packages every tracked file, or builds an image from the repository root, those files would go out with the next release. Note what needs excluding and put it in the report. Do not edit the packaging yourself.

2. **Draft `docs/spec/DESIGN_FREEZE.md`** from the installed template, with `status: draft`, describing the project as the code shows it today. End every line with its basis:
   - `[code: path:line]`: you found it in the code. Cite the place that shows it, not just a file name. This should be the basis of most lines about what the system does.
   - `[doc only: path]`: an intent, goal, policy or process that code cannot show. Allowed, and listed for the user to confirm.
   - `[unverified: path]`: a document describes behaviour and you could not confirm or refute it in the code. Goes to the user.

   Never mark a statement about behaviour with only a document as its basis because the document sounds authoritative. If the README says the program never sends without approval, find the code path that holds the send back, or the line goes to the user as unverified.

3. **Fill the template's two adoption sections.**
   - "Not settled from the code, please confirm": every `[doc only]` and `[unverified]` line, and anything you concluded from code by interpretation rather than reading it directly. Go through them with the user one by one.
   - "Documents that disagree with the code": every place where a document says one thing and the code does another, with the document's path and line, the code's path and line, and what each says. The draft itself follows the code. Ask the user, for each one, whether the document is stale or the code is wrong.

4. **Write `docs/workflow/ADOPTION.md`**, a report with one row per existing document:

   | Existing document | What it holds | Matches the code? | Proposal | Reason |
   |---|---|---|---|---|
   | `docs/notes/in-progress.md` | what is being worked on and what comes next | mostly; names two modules since removed | archive | the session snapshot now reports this |

   "Matches the code?" summarises what you found in step 3 for that document: yes; mostly, with the stale parts named; or no. A stale document that is kept should say so: propose that the user updates it or marks it as outdated, and list exactly what is out of date.

   Proposals are `keep`, `merge into <file>` or `archive`. Archiving means moving the file to `docs/archive/`; the user does it, or tells you to. A move breaks the file's own relative links and every link that points to it, so list those with the proposal; they have to be fixed in the same change or the document check fails.

   A file is replaced by the generated snapshot only if all it records is where the work stands: the current phase, what is in progress, what is next. A file that other documents, CI or a pull request template refer to is kept, whatever it is called: a verification ledger, a changelog and a roadmap are not status notes. Search for references to a file before proposing to archive it.

5. **Migrate existing decision records** into `docs/decisions/log.md`.
   - **What counts**: an ADR, a decision log, or a passage that states a choice together with what it was chosen over.
   - **If the project keeps no such records**, do not mine its prose for decisions. Migrate at most the handful that a document states outright and that constrain future changes, and say in the report that they were taken from running text.
   - **Check each one against the code before migrating it.** A recorded decision may since have been reversed in practice. If the code still follows it, migrate it as `active` and cite the code in a `paths:` line. If the code no longer follows it, do not migrate it as active: list it for the user, who decides whether the decision was abandoned (migrate it as `superseded`) or the code drifted (a bug to fix).
   - **Fields**: `decided_by: human`, `status: active`, and an extra line `migrated_from: <path>`, naming a file that exists; several sources are separated with `;`. Set `reviewed: false`: the decision is the owner's, but the wording of the entry is yours, and they have not seen it yet. Go through the migrated entries with the user and set `reviewed: true` on each as they confirm it.
   - **Date** of the id: the date the source gives; failing that, the date the decision took effect if the git history shows it (the commit or release that introduced it); failing that, today's.
   - **Tier**: C when the decision would be expensive to undo. That covers a data model, a public interface, a dependency, the release process, and the architecture itself, such as how the system is split into processes or which component owns what. Otherwise B.
   - **`rejected`**: only when the source names the alternatives.
   - **`why`**: the source's own words where it gives a reason. Where it gives none, draft the reason the code and the history support, and start it with "Draft:" so the user sees it is your reading, not the record's. Either way the entry stays `reviewed: false` until the user has read it. A long reason may continue on indented lines under the field, with blank lines between paragraphs.
   - Run `node scripts/workflow/build-index.mjs` as soon as the entries are written. The document check fails until the index is regenerated.

6. **Propose the governance content.** Put the proposals in the report first. `PROJECT_CONTRACT.md` and `workflow.config.json` are tier D: the user's answers to the report settle what goes in, and you still ask at the moment you write to each file, saying what you are about to write.
   - **Hard constraints.** For each one, say where the code enforces it (path and line: a check, a test, a schema constraint, a configuration default). One that a document states but nothing in the code enforces is an intention, not yet a fact: propose it marked as such, and say what would enforce it. One that the code contradicts is not proposed as a constraint at all; it goes to the user with the other disagreements. Propose permanent non-goals only where a document states them, marked as coming only from a document. Leave the stability checkboxes for the user to tick.
   - **Tier C paths.** State the cost first: a change that touches a tier C path becomes a structural change, with a full iteration and a deep review. So propose narrow paths that define something (schemas, migrations, dependency manifests, published interface definitions, CI configuration), and not a hub file that most changes pass through. Then measure, and let the user choose with the numbers in view:
     - For each candidate, count the recent commits that touched it: `git rev-list --count --since="3 months ago" HEAD -- <path>`, against the total from `git rev-list --count --since="3 months ago" HEAD`.
     - Also count the commits that touched at least one path of the whole proposed set. Above about a quarter of recent commits, a large share of everyday work would turn into full iterations. Treat that as a signal to put in front of the user, not as a limit to enforce.
     - First narrow what can be narrowed: a directory down to the files in it that define something, a manifest left out when a bot maintains it.
     - Some of what is left cannot be narrowed: a single file that holds the data model and changes often is a real case. Do not drop it and do not keep it on your own judgement. Show the user the number and the choices: keep it in tier C and accept that those changes run as full iterations; or leave it out, so that changes to it are tier B, logged and reviewed afterwards; or keep it and plan to pre-approve it in the contracts of iterations that are expected to touch it. Record their choice and the reason as a decision.
     - Read the numbers before presenting them. A generated file, a hand-edited changelog and a dependency manifest that a bot bumps all look busier than the decisions they hold. Say so where it applies.
   - **`smoke` commands** the project already uses to check itself.
   - **Commit convention.** Read the last fifty commit subjects (`git log -50 --format=%s`). If most already follow Conventional Commits, keep the default. If the project has another consistent style, show the user a few examples and ask which to use from now on: switch to Conventional Commits, or keep theirs by setting `commit.convention` to `custom` with a matching `commit.pattern`, or `none`. If their subjects run long, raise `commit.max_subject` to fit. History is never rewritten. If the repository squash-merges, say that the commit on the main line takes the pull request's title, so the title is what needs checking (see `docs/workflow/templates/ci-example.yml`).
   - **Merge policy.** Ask once what `delivery.merge` should be: `manual`, `ask` or `auto`. Do not pick for them.
   - **Release process.** Look for release workflows, scripts, tags and documents. Do not replace an existing process. Record its steps in `release.commands`, in order and in the project's own terms, including steps a person performs; record runnable post-release checks in `release.verify`. If the project decides its own version numbers and change notes, set `release.versioning` to `project`. Ask what `release.mode` should be, and point out any existing project rule it would contradict.
   - **Pull request template.** If the project has its own, it stays. Note any section or checkbox that CI depends on, so `/wf-pr` keeps it.
   - **Language.** `language` covers the workflow's documents and your replies. Commit messages, pull request text and the project's published documents keep the language the project already uses; the workflow block in `AGENTS.md` already says this. Propose a sentence for the project part of `AGENTS.md` only if it needs to name the languages or settle a case the rule leaves open.
   - **Whether the workflow's documents are committed.** They are meant to be: the snapshot, other tools and a fresh clone all depend on them. If the repository is public, say so, and let the user decide knowing that decision logs and briefs become public with it.

7. **Confirm and finish.** Marking the freeze `status: confirmed` is tier D: ask, naming the document. Then run `node scripts/workflow/build-index.mjs` and `node scripts/workflow/lint-docs.mjs`.

8. **Optional acknowledgement.** If the user has not already been asked in this session, ask once whether they would like a line at the end of the project's README saying it is developed with this workflow:

   ```markdown
   This project is developed with [Vibe Coding Workflow](https://github.com/Liam-Frost/Vibe_Coding_Workflow).
   ```

   Add it only on a yes: one line appended at the end, written in the README's own language, with nothing else in the README changed. If the README exists in several languages, add the line to each in its language. On a no, drop it and do not ask again.

## Rules

- Never delete, move or rewrite a document that was already in the project. `ADOPTION.md` proposes; the user decides and carries it out or tells you to. The acknowledgement line in step 8 is the one exception, and only with the user's yes.
- Keep the project's existing `AGENTS.md` content. The workflow block sits between its own markers.
- Where a project rule and a workflow default pull in different directions, the project rule stands until the user says otherwise. Record the conflict in the report.
- Do not correct an existing document to match the code, even when it is plainly stale. Report it; the user decides.
- Collect everything that needs the user's answer into one numbered list at the end of the report, and present that list instead of asking piecemeal. The list decides what to write. It does not replace the question you ask each time you write to a tier D file.
