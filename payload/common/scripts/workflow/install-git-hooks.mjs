#!/usr/bin/env node
// Installs the workflow's two git hooks into this clone: commit-msg (commit convention) and
// pre-commit (document checks). Git hooks are local to a clone, so each clone runs this once.
// An existing hook is never replaced; the script prints the line to add to it instead.
//   node scripts/workflow/install-git-hooks.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findRoot, git } from './lib/core.mjs';

export const HOOKS = {
  'commit-msg': 'node scripts/workflow/lint-commit.mjs "$1"',
  'pre-commit': 'node scripts/workflow/lint-docs.mjs --quiet',
};

export function hooksDir(root) {
  const rel = git(root, ['rev-parse', '--git-path', 'hooks']);
  return rel ? path.resolve(root, rel) : null;
}

/** Which workflow hooks this clone has. `null` when the directory is not a git repository. */
export function hookStatus(root) {
  const dir = hooksDir(root);
  if (!dir) return null;
  const out = {};
  for (const [name, line] of Object.entries(HOOKS)) {
    const file = path.join(dir, name);
    out[name] = fs.existsSync(file) && fs.readFileSync(file, 'utf8').includes(line.split(' ')[1]);
  }
  return out;
}

export function installGitHooks(root, { dry = false } = {}) {
  const dir = hooksDir(root);
  if (!dir) return ['skipped   git hooks (not a git repository)'];
  const log = [];
  for (const [name, line] of Object.entries(HOOKS)) {
    const file = path.join(dir, name);
    if (fs.existsSync(file)) {
      const has = fs.readFileSync(file, 'utf8').includes(line.split(' ')[1]);
      log.push(has ? `kept      ${name} hook (already installed)` : `kept      ${name} hook (yours; add this line to it: ${line})`);
      continue;
    }
    log.push(`created   ${name} hook`);
    if (dry) continue;
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file, `#!/bin/sh\n# Installed by scripts/workflow/install-git-hooks.mjs\n${line}\n`, { mode: 0o755 });
  }
  return log;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const l of installGitHooks(findRoot(process.cwd()))) console.log(l);
}
