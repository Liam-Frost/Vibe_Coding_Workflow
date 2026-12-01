#!/usr/bin/env node
// How far each of the project's own documents may have fallen behind the code.
// For each tracked Markdown document outside the workflow's own directories it reports:
//   - when the document last changed
//   - how many commits have changed code (anything that is not Markdown or under docs/) since then
//   - which code paths the document mentions in backticks that no longer exist
// These are signals, not verdicts: a document that is far behind or names dead paths deserves a
// careful check against the code, which is the fact.
//   node scripts/workflow/doc-age.mjs           table, most code commits since first
//   node scripts/workflow/doc-age.mjs --json
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { findRoot, git } from './lib/core.mjs';

// The workflow's own documents are kept current by the workflow and are not checked here.
const OWN = /^(docs\/(workflow|governance|decisions|iterations|spec|releases|reviews|adr)\/|AGENTS\.md$|CLAUDE\.md$|\.agents\/|\.claude\/|\.codex\/|\.opencode\/|scripts\/workflow\/)/;
const CODE_ONLY = ['.', ':(exclude)*.md', ':(exclude)docs', ':(exclude).agents', ':(exclude).claude', ':(exclude).codex', ':(exclude).opencode'];

// Extensions of files a document is likely to name. Restricting to these keeps CSS selectors,
// version numbers, domains and dotted identifiers from being mistaken for file names.
const FILE_EXT = new Set(
  'js mjs cjs ts tsx jsx vue svelte py pyi json jsonc yml yaml toml md mdx css scss less html sh ps1 bat go rs java kt rb php sql ini cfg conf env xml lock txt csv proto graphql'.split(' '),
);

/**
 * Backticked tokens that look like repository paths: either a path with "/" that does not start
 * with "/" (which would be a URL route), or a bare file name with a known extension. URLs, globs,
 * placeholders, anchors and line suffixes are dropped.
 */
export function mentionedPaths(text) {
  const out = new Set();
  const re = /`([^`\s]+)`/g;
  let m;
  while ((m = re.exec(text))) {
    let p = m[1].replace(/#.*$/, '').replace(/:\d+(-\d+)?$/, '').replace(/^\.\//, '').replace(/\/$/, '');
    if (!p || /^[a-z]+:\/\//i.test(p) || /[*?<>{}$|%=,()@]/.test(p) || /^[-~/.]/.test(p)) continue;
    // Placeholders such as `NN-Name.vue` or `releases/X.json` name a pattern, not a file.
    if (p.split('/').some((s) => /^(N+|X+)([-.]|$)/.test(s))) continue;
    const ext = /\.([A-Za-z0-9]+)$/.exec(p)?.[1]?.toLowerCase();
    if (p.includes('/') || (ext && FILE_EXT.has(ext))) out.add(p);
  }
  return [...out];
}

/**
 * Which mentioned paths no longer exist. A path with "/" counts only when its first segment is a
 * directory the repository actually has, so routes, time zones and the like are ignored. A bare
 * file name counts as missing only when no tracked file anywhere has that name.
 */
export function deadPaths(paths, tracked, docDir) {
  const files = new Set(tracked);
  const dirs = new Set();
  const names = new Set();
  for (const f of tracked) {
    const parts = f.split('/');
    names.add(parts[parts.length - 1]);
    for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join('/'));
  }
  const exists = (p) => files.has(p) || dirs.has(p);
  const roots = new Set([...dirs].map((d) => d.split('/')[0]));
  return paths.filter((p) => {
    if (!p.includes('/')) return !names.has(p);
    const rel = docDir && docDir !== '.' ? path.posix.normalize(`${docDir}/${p}`) : p;
    if (exists(p) || exists(rel)) return false;
    return roots.has(p.split('/')[0]) || (rel !== p && roots.has(rel.split('/')[0]) && dirs.has(rel.split('/').slice(0, -1).join('/')));
  });
}

// A directory-only pattern such as `dist/` matches a missing path only when git is told it is a
// directory, so the path is also tried as a directory.
// (`check-ignore -q` accepts only one path, hence two calls.)
function isIgnored(root, p) {
  return [p, `${p}/x`].some((q) => spawnSync('git', ['check-ignore', '-q', '--no-index', '--', q], { cwd: root }).status === 0);
}

export function docAge(root) {
  const listed = git(root, ['ls-files', '-z', '--', '*.md']);
  if (listed === null) return null;
  const docs = listed.split('\0').filter((f) => f && !OWN.test(f));
  const tracked = (git(root, ['ls-files', '-z']) || '').split('\0').filter(Boolean);
  const rows = [];
  for (const doc of docs) {
    const last = git(root, ['log', '-1', '--format=%H %cs', '--', doc]);
    if (!last) continue;
    const [sha, date] = last.split(' ');
    const since = Number(git(root, ['rev-list', '--count', `${sha}..HEAD`, '--', ...CODE_ONLY]) || 0);
    let text = '';
    try {
      text = fs.readFileSync(path.join(root, doc), 'utf8');
    } catch {
      continue;
    }
    // A missing path the project ignores is build output or local data, not a sign of staleness.
    const dead = deadPaths(mentionedPaths(text), tracked, path.posix.dirname(doc)).filter((p) => !isIgnored(root, p));
    rows.push({ doc, lastChanged: date, codeCommitsSince: since, deadPaths: dead });
  }
  // A path that no longer exists is direct evidence; elapsed commits are only a hint.
  return rows.sort((a, b) => b.deadPaths.length - a.deadPaths.length || b.codeCommitsSince - a.codeCommitsSince);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const rows = docAge(findRoot(process.cwd()));
  if (rows === null) {
    console.error('Not a git repository: document age cannot be measured.');
    process.exit(2);
  }
  if (process.argv.includes('--json')) console.log(JSON.stringify(rows, null, 2));
  else {
    console.log('| Document | Last changed | Code commits since | Mentioned paths that no longer exist |');
    console.log('|---|---|---|---|');
    for (const r of rows) {
      const dead = r.deadPaths.length ? r.deadPaths.slice(0, 5).map((p) => `\`${p}\``).join(', ') + (r.deadPaths.length > 5 ? `, and ${r.deadPaths.length - 5} more` : '') : '';
      console.log(`| ${r.doc} | ${r.lastChanged} | ${r.codeCommitsSince} | ${dead} |`);
    }
    console.log('\nThese are signals, not verdicts. Check every claim that matters against the code.');
  }
}
