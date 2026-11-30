---
name: wf-adopt
description: Bring an existing project under the workflow. Reads the code and the documents already there, drafts a design freeze that describes the current state, and proposes where each existing document should go. Use right after the workflow is installed into a repository that already has code.
---

# Adopt an existing project

An existing project already has a design, decisions and documents. Adoption writes down what is true today so later sessions can rely on it. It does not redesign anything.

## Steps

1. **Survey.** Read the README, the existing `AGENTS.md` or `CLAUDE.md`, everything under `docs/`, the dependency manifests, the CI configuration and the top-level layout. If there are many documents, delegate the reading to the `wf-retriever` subagent and ask it for a one-line summary of each.

2. **Draft `docs/spec/DESIGN_FREEZE.md`** from the installed template, with `status: draft`, describing the project as it is now. End every line with its basis:
   - `[source: path/to/doc.md]` when an existing document says it
   - `[inferred from: path]` when you concluded it from code

3. **List the inferred items separately** at the end of the draft under "Inferred, please confirm". These are the lines most likely to be wrong. Go through them with the user one by one.

4. **Write `docs/workflow/ADOPTION.md`**, a report with one row per existing document:

   | Existing document | What it holds | Proposal | Reason |
   |---|---|---|---|
   | `docs/STATUS.md` | hand-written status | archive | the session snapshot replaces it |

   Proposals are `keep`, `merge into <file>` or `archive`. A hand-maintained status or context file is usually replaced by the generated snapshot. A decision record is migrated, see the next step.

5. **Migrate existing decisions** into `docs/decisions/log.md`. One entry per decision, with `decided_by: human`, `reviewed: true`, `status: active` and an extra line `migrated_from: <path>`. Copy the original reasoning into `why` verbatim. Do not invent a reason that the source does not give; leave `why` empty and list the entry for the user.

6. **Propose the governance content**, and ask before each edit because both files are tier D:
   - Hard constraints for `docs/governance/PROJECT_CONTRACT.md`, drawn from what the code and documents already enforce.
   - Tier C path globs for `docs/governance/workflow.config.json`: schema and migration directories, public API definitions, dependency manifests.
   - `smoke` commands the project already uses to check itself.
   - **Commit convention.** Read the last fifty commit subjects (`git log -50 --format=%s`). If most already follow Conventional Commits, keep the default. If the project has another consistent style, show the user a few examples and ask which to use from now on: switch to Conventional Commits, or keep theirs by setting `commit.convention` to `custom` with a matching `commit.pattern`. History is never rewritten.
   - **Merge policy.** Ask once what `delivery.merge` should be: `manual`, `ask` or `auto`. Do not pick for them.
   - **Release process.** Look for release workflows, scripts, tags and documents. Record what the project already does in `release.commands` and `release.verify`, and ask what `release.mode` should be. Do not replace an existing process.

7. **Confirm and finish.** Marking the freeze `status: confirmed` is tier D: ask, naming the document. Then run `node scripts/workflow/build-index.mjs` and `node scripts/workflow/lint-docs.mjs`.

8. **Optional acknowledgement.** If the user has not already been asked in this session, ask once whether they would like a line at the end of the project's README saying it is developed with this workflow:

   ```markdown
   This project is developed with [Vibe Coding Workflow](https://github.com/Liam-Frost/Vibe_Coding_Workflow).
   ```

   Add it only on a yes: one line appended at the end, written in the README's own language, with nothing else in the README changed. On a no, drop it and do not ask again.

## Rules

- Never delete, move or rewrite a document that was already in the project. `ADOPTION.md` proposes; the user decides and carries it out or tells you to. The acknowledgement line in step 8 is the one exception, and only with the user's yes.
- Keep the project's existing `AGENTS.md` content. The workflow block sits between its own markers.
- If the code and a document disagree, record both and ask. Do not pick a winner.
