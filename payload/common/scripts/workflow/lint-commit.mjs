#!/usr/bin/env node
// Checks a commit message against the project's convention. Meant to run from git's commit-msg
// hook, so it applies to people and to every agent alike.
//   node scripts/workflow/lint-commit.mjs <path-to-message-file>
//   node scripts/workflow/lint-commit.mjs --message "feat(api): add pagination"
// The convention comes from `commit` in docs/governance/workflow.config.json:
//   conventional (default)  type(scope)!: description
//   custom                  the subject must match commit.pattern
//   none                    only subject length and the blank second line are checked
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findRoot, loadConfig } from './lib/core.mjs';

/** Drop git's comment lines and anything below the scissors line. */
export function cleanMessage(raw) {
  const lines = String(raw).replace(/\r\n/g, '\n').split('\n');
  const cut = lines.findIndex((l) => /^# -{20,} >8 -{20,}/.test(l));
  return (cut >= 0 ? lines.slice(0, cut) : lines).filter((l) => !l.startsWith('#')).join('\n').trim();
}

// Messages git writes itself are not ours to police.
const GENERATED = /^(Merge |Revert "|fixup! |squash! |amend! )/;

export function parseConventional(subject, types) {
  const m = /^([a-z]+)(?:\(([^()\s][^()]*)\))?(!)?: (\S.*)$/.exec(subject);
  if (!m) return null;
  if (types && types.length && !types.includes(m[1])) return null;
  return { type: m[1], scope: m[2] || '', breaking: !!m[3], description: m[4] };
}

export function lintCommit(raw, cfg) {
  const c = cfg.commit || {};
  const message = cleanMessage(raw);
  const errors = [];
  if (!message) return { ok: false, errors: ['The commit message is empty.'] };
  const [subject, second = ''] = message.split('\n');
  if (GENERATED.test(subject)) return { ok: true, errors };

  const max = c.max_subject || 72;
  if (subject.length > max) errors.push(`Subject is ${subject.length} characters; the limit is ${max}.`);
  if (message.includes('\n') && second.trim() !== '') errors.push('Leave the second line blank between the subject and the body.');

  if (c.convention === 'conventional') {
    if (!parseConventional(subject, c.types)) {
      errors.push(
        `Subject does not follow Conventional Commits: "type(scope): description", with type one of ${(c.types || []).join(', ')}. ` +
          'Add "!" before the colon for a breaking change. Example: "fix(parser): handle empty input".',
      );
    }
  } else if (c.convention === 'custom' && c.pattern) {
    let re;
    try {
      re = new RegExp(c.pattern);
    } catch {
      errors.push(`commit.pattern is not a valid regular expression: ${c.pattern}`);
    }
    if (re && !re.test(subject)) errors.push(`Subject does not match the project's pattern: ${c.pattern}`);
  }
  return { ok: errors.length === 0, errors };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const idx = args.indexOf('--message');
  let raw;
  if (idx >= 0) raw = args[idx + 1] || '';
  else if (args[0]) raw = fs.readFileSync(args[0], 'utf8');
  else {
    console.error('usage: lint-commit.mjs <message-file> | --message "<text>"');
    process.exit(2);
  }
  const { ok, errors } = lintCommit(raw, loadConfig(findRoot(process.cwd())));
  if (!ok) {
    console.error('Commit message rejected:');
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }
}
