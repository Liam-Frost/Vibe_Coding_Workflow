---
name: wf-decide
description: Research one technical decision and write a self-contained decision brief to a file, so the user can understand the options without the explanation filling the working session. Use for any tier C question, or whenever the user asks for a long explanation of a technical choice.
---

# Decide one thing

The explanation belongs in a file. The session that will later execute should carry the conclusion only, otherwise rejected options linger in context and leak into the implementation.

## Steps

1. **Name the decision.** Give it an id `D-YYYYMMDD-short-name`. If no log entry exists yet, append one with `status: open` to the iteration's `decisions.md`, or to `docs/decisions/log.md` outside an iteration.

2. **Delegate the research** to the `wf-researcher` subagent. Give it the question, the relevant hard constraints, the relevant lines of the brief, and the output path `docs/decisions/briefs/<id>.md`. It starts from the template `docs/workflow/templates/decision-brief.md`.

3. **Do not paste the brief into the conversation.** Reply with its path and at most three lines: what the options are and which one the brief recommends. Leave the "Your first guess" section of the brief for the user to fill before they read further.

4. **Point to a side channel for follow-up questions**, in this order of preference:
   - a side question, for something one or two sentences will answer
   - a fork of this session, for back-and-forth
   - a fresh session told to read the brief, where neither exists

   If a follow-up uncovers something that changes the picture, add it to the brief file. That file is the only thing that travels back.

5. **Record the outcome** when the user decides. Update the log entry: `status: active`, `decided_by: human`, `rejected:` with one clause per rejected option, `brief:` with the path.
   - **Draft `why:` yourself.** Base it on what the user said when deciding and on the brief. Where the user gave a reason, keep their wording. Where they gave none, write the reason the brief supports and say in the draft that it is your reading.
   - Show the user the draft and set `reviewed: false`. When they accept it, or correct it, write the final wording and set `reviewed: true`.

6. **If the decision is architectural**, also create an ADR from `docs/workflow/templates/ADR.md` and link it from the log entry.

7. Run `node scripts/workflow/build-index.mjs`.

## Rules

- The user reviews the reason; they do not have to write it. If, reading your draft, they cannot tell whether it is right, the decision is not understood yet: go back to step 4 rather than recording it.
- Never record a reason as settled before the user has read it.
- The brief compares consequences in this project, under its constraints. Generic pros and cons are not enough.
- A tier B question does not need this skill. Decide it, log it, move on.
