// Regression tests for the problems the first pilot adoption turned up.
// Run with:  node --test "selftest/*.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

process.env.WF_OFFLINE = '1'; // keep the tests away from GitHub

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const COMMON = path.join(REPO, 'payload/common');
const WF = path.join(COMMON, 'scripts/workflow');
const load = (rel) => import(new URL(`file://${WF.replace(/\\/g, '/')}/${rel}`));
const core = await load('lib/core.mjs');
const release = await load('lib/release.mjs');
const snapshot = await load('lib/snapshot.mjs');
const commitLint = await load('lint-commit.mjs');
const gitHooks = await load('install-git-hooks.mjs');
const linter = await load('lint-docs.mjs');
const index = await load('build-index.mjs');
const sync = await load('sync-adapters.mjs');
const { install, summarize } = await import(new URL(`file://${REPO.replace(/\\/g, '/')}/init.mjs`));

const sh = (root, ...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' });
const node = (root, args, input) => spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', input });

function write(root, rel, text) {
  const abs = path.join(root, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, text);
}

function repo() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-pilot-'));
  sh(root, 'init', '-q', '-b', 'main');
  sh(root, 'config', 'user.email', 'test@example.invalid');
  sh(root, 'config', 'user.name', 'Test');
  sh(root, 'config', 'commit.gpgsign', 'false');
  return root;
}

function commit(root, message) {
  fs.appendFileSync(path.join(root, 'f.txt'), `${message}\n`);
  sh(root, 'add', '-A');
  sh(root, 'commit', '-q', '-m', message);
}

test('frontmatter: " #" inside a value is content; an aligned comment is still a comment', () => {
  const { data } = core.parseFrontmatter('---\nsummary: Fix issue #12 properly\nstatus: draft          # draft | confirmed\ntitle: "Quoted #1"   # note\n---\n');
  assert.equal(data.summary, 'Fix issue #12 properly');
  assert.equal(data.status, 'draft');
  assert.equal(data.title, 'Quoted #1');
});

test('decisions: values keep "#", may span indented lines, and enum fields read one word', () => {
  const text = [
    '### D-20261201-x Use the release PR flow (#133)',
    '- tier: C                 # B | C | D',
    '- decided_by: human',
    '- reviewed: true',
    '- status: active',
    '- why: see the release PR (#133) and issue #12 for details,',
    '  which also covers the rollback path',
    '',
    '  A second paragraph, still indented, belongs to the same value.',
    '- rejected: tagging from CI (#98)',
    '',
    'Unindented text ends the value.',
    '  so this indented line belongs to nothing',
  ].join('\n');
  const [d] = core.parseDecisions(text, 'log.md');
  assert.equal(d.title, 'Use the release PR flow (#133)');
  assert.equal(d.fields.tier, 'C');
  assert.equal(
    d.fields.why,
    'see the release PR (#133) and issue #12 for details, which also covers the rollback path\n\nA second paragraph, still indented, belongs to the same value.',
  );
  assert.equal(d.fields.rejected, 'tagging from CI (#98)');
});

test('upgrade: a template the project never edited is updated, an edited one is kept and reported', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-pilot-'));
  await install(root, { lang: 'en' });
  const manifestFile = path.join(root, 'docs/workflow/.templates.json');
  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  const untouched = 'docs/workflow/templates/ci-example.yml';
  const edited = 'docs/workflow/templates/ADR.md';
  assert.ok(manifest[untouched] && manifest[edited]);

  // Pretend an older version of the workflow installed both, and the project then edited one.
  const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
  const old = '# an older template\n';
  fs.writeFileSync(path.join(root, untouched), old.replace(/\n/g, '\r\n'), 'utf8'); // as git may check it out
  fs.writeFileSync(path.join(root, edited), '# our own ADR format\n');
  fs.writeFileSync(manifestFile, JSON.stringify({ ...manifest, [untouched]: sha(old), [edited]: sha(old) }));

  const preview = await install(root, { lang: 'en', dry: true });
  const upgrade = await install(root, { lang: 'en' });
  assert.deepEqual(preview.log, upgrade.log, 'the preview of an upgrade matches the upgrade');
  assert.ok(upgrade.log.some((l) => l.startsWith('updated') && l.includes(untouched)));
  assert.match(fs.readFileSync(path.join(root, untouched), 'utf8'), /pr-title/);
  assert.ok(upgrade.log.some((l) => l.startsWith('kept') && l.includes(edited) && l.includes('you edited it') && l.includes('--force-template ADR.md')));
  assert.equal(fs.readFileSync(path.join(root, edited), 'utf8'), '# our own ADR format\n');

  // A project installed before manifests existed: nothing is known, so a differing template is kept.
  fs.rmSync(manifestFile);
  fs.writeFileSync(path.join(root, untouched), old);
  const legacy = await install(root, { lang: 'en' });
  assert.ok(legacy.log.some((l) => l.startsWith('kept') && l.includes(untouched) && l.includes('no record of whether you edited it')));
  assert.equal(fs.readFileSync(path.join(root, untouched), 'utf8'), old);

  // One template can be taken on its own, leaving the edited one alone.
  const one = await install(root, { lang: 'en', forceTemplate: ['ci-example.yml'] });
  assert.ok(one.log.some((l) => l.startsWith('updated') && l.includes(untouched)));
  assert.equal(fs.readFileSync(path.join(root, edited), 'utf8'), '# our own ADR format\n');

  const forced = await install(root, { lang: 'en', forceTemplates: true });
  assert.match(fs.readFileSync(path.join(root, edited), 'utf8'), /^---\nid: ADR-0001/);
  const again = await install(root, { lang: 'en' });
  assert.ok(!again.log.some((l) => /^(created|updated|appended)/.test(l)), 'nothing left to change');
});

test('decisions: a migrated entry waits for review like an agent decision, and may name several sources', () => {
  assert.deepEqual(core.migratedSources('README.md; `docs/release.md` (section 3), docs/a.md#why'), ['README.md', 'docs/release.md', 'docs/a.md']);
  const entry = (extra) => core.parseDecisions(`### D-20261201-x T\n- tier: C\n- decided_by: human\n${extra}`, 'log.md')[0];
  assert.equal(core.isUnreviewed(entry('- reviewed: false\n- status: active\n- migrated_from: README.md\n')), true);
  assert.equal(core.isUnreviewed(entry('- reviewed: true\n- status: active\n')), false);
  assert.equal(core.isUnreviewed(entry('- reviewed: false\n- status: open\n')), false, 'an open question is counted separately');
  assert.equal(core.isUnreviewed(entry('- reviewed: false\n- status: superseded\n')), false);

  const root = adopted('- why: x\n- migrated_from: docs/guide.md; AGENTS.md\n');
  assert.deepEqual(linter.lint(root).errors, []);
  fs.appendFileSync(path.join(root, 'docs/decisions/log.md'), '\n### D-20261201-old Carried over\n- tier: B\n- decided_by: human\n- reviewed: false\n- status: active\n- migrated_from: docs/guide.md\n');
  assert.match(snapshot.buildSnapshot(root), /migrated entries not yet reviewed by the user: 1/);
});

test('adapters: the Codex trust reminder appears only when its hooks change', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-pilot-'));
  const first = sync.syncAdapters(root, { tools: ['codex'], source: COMMON });
  assert.ok(first.notes.some((n) => n.includes('review and trust')));
  const second = sync.syncAdapters(root, { tools: ['codex'], source: COMMON });
  assert.ok(second.notes.every((n) => !n.includes('review and trust')));
});

test('commit lint: dependency bots may write long subjects, people may not', () => {
  const cfg = core.DEFAULT_CONFIG;
  const bot = 'chore(deps): bump vue-i18n from 11.4.18 to 11.4.23 in /frontend in the interface group';
  assert.ok(bot.length > 72);
  assert.equal(commitLint.lintCommit(bot, cfg).ok, true);
  assert.equal(commitLint.lintCommit(`build(deps-dev): ${'x'.repeat(90)}`, cfg).ok, true);
  assert.match(commitLint.lintCommit(`fix(parser): ${'x'.repeat(90)}`, cfg).errors.join('\n'), /limit is 72/);
});

test('git hooks: a branch or worktree without the workflow is not blocked', () => {
  const root = repo();
  commit(root, 'plain first commit');
  sh(root, 'switch', '-q', '-c', 'with-workflow');
  fs.cpSync(WF, path.join(root, 'scripts/workflow'), { recursive: true });
  sh(root, 'add', '-A');
  sh(root, 'commit', '-q', '-m', 'chore: add the workflow');

  const log = gitHooks.installGitHooks(root).join('\n');
  assert.doesNotMatch(log, /worktrees/, 'a single checkout gets no worktree note');
  const hook = fs.readFileSync(path.join(gitHooks.hooksDir(root), 'commit-msg'), 'utf8');
  assert.match(hook, /\[ -f scripts\/workflow\/lint-commit\.mjs \] \|\| exit 0/);

  fs.writeFileSync(path.join(root, 'a.txt'), 'a\n');
  sh(root, 'add', '-A');
  assert.notEqual(spawnSync('git', ['commit', '-q', '-m', 'not conventional'], { cwd: root }).status, 0, 'enforced where the workflow is');
  sh(root, 'commit', '-q', '-m', 'feat: add a');

  // The same hooks directory serves a branch that has no scripts/workflow/.
  sh(root, 'switch', '-q', 'main');
  fs.writeFileSync(path.join(root, 'b.txt'), 'b\n');
  sh(root, 'add', '-A');
  const free = spawnSync('git', ['commit', '-q', '-m', 'anything goes on this branch'], { cwd: root, encoding: 'utf8' });
  assert.equal(free.status, 0, free.stderr);

  // And a linked worktree shares them too, which the installer says out loud.
  const other = `${root}-wt`;
  sh(root, 'worktree', 'add', '-q', other, 'with-workflow');
  assert.equal(gitHooks.worktreeCount(root), 2);
  assert.match(gitHooks.installGitHooks(other).join('\n'), /2 worktrees and they share these hooks/);
});

test('adapters: a dry run lists every file and writes none', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-pilot-'));
  const { files, notes } = sync.syncAdapters(root, { tools: ['all'], dry: true, source: COMMON });
  const rels = files.map((f) => f.rel);
  for (const rel of ['CLAUDE.md', '.claude/settings.json', '.claude/skills/wf-adopt/SKILL.md', '.codex/hooks.json', '.opencode/plugins/workflow.js', '.agents/hooks.json', '.agents/agents/wf-reviewer.md']) {
    assert.ok(rels.includes(rel), `${rel} should be previewed`);
  }
  assert.ok(files.every((f) => f.action === 'created'));
  assert.equal(notes.length, 4);
  assert.deepEqual(fs.readdirSync(root), []);
});

test('install: the preview matches the real run, and the log mentions CLAUDE.md', async () => {
  const preview = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-pilot-'));
  const real = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-pilot-'));
  const opts = { lang: 'en', tools: ['all'], toolsGiven: true };
  const dry = await install(preview, { ...opts, dry: true });
  const wet = await install(real, opts);
  const created = (log) => log.filter((l) => l.startsWith('created')).map((l) => l.replace(/^created\s+/, '')).sort();
  assert.deepEqual(created(dry.log), created(wet.log));
  assert.ok(created(wet.log).includes('CLAUDE.md'));
  assert.ok(created(wet.log).includes('.claude/settings.json'));
  assert.deepEqual(fs.readdirSync(preview), []);
  assert.match(summarize(dry.log, true), /^Would create \d+ file\(s\), change 0, kept 0 existing\.$/);
  assert.match(summarize(wet.log, false), /^Created \d+ file\(s\)/);
});

test('commit lint: the squash suffix is not counted, and pull request titles can be checked', () => {
  const cfg = core.DEFAULT_CONFIG;
  const body = 'x'.repeat(72 - 'feat: '.length);
  assert.equal(commitLint.lintCommit(`feat: ${body} (#1234)`, cfg).ok, true);
  assert.equal(commitLint.lintCommit(`feat: ${body}y (#1234)`, cfg).ok, false);

  const root = repo();
  write(root, core.CONFIG_REL, '{}');
  const good = node(root, [path.join(WF, 'lint-commit.mjs'), '--title', 'fix(api): handle an empty page (#12)']);
  assert.equal(good.status, 0, good.stderr);
  const bad = node(root, [path.join(WF, 'lint-commit.mjs'), '--title', 'Handle an empty page']);
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /Pull request title rejected/);
});

function adopted(extra = '') {
  const root = repo();
  write(root, '.gitignore', '.workflow/\ndocs/private/\n');
  write(root, core.CONFIG_REL, '{}');
  write(root, 'AGENTS.md', '# Demo\n');
  write(root, 'docs/governance/PROJECT_CONTRACT.md', '# Contract\n<!-- wf:hard-constraints:start -->\n- [Invariant 1 — describe precisely]\n<!-- wf:hard-constraints:end -->\n');
  write(root, 'docs/decisions/log.md', `# Log\n\n### D-20261201-flow Release through a pull request\n- tier: C\n- decided_by: human\n- reviewed: true\n- status: active\n${extra}`);
  write(root, 'docs/private/notes.md', 'See [nothing](./does-not-exist.md).\n');
  write(root, 'docs/guide.md', 'See [the contract](./governance/PROJECT_CONTRACT.md).\n');
  write(root, index.INDEX_REL, index.renderIndex(root));
  return root;
}

test('lint: ignored directories are left alone, a template contract warns, every active tier C decision needs a reason', () => {
  const missingWhy = linter.lint(adopted());
  assert.match(missingWhy.errors.join('\n'), /needs a "why"\. The agent drafts it/);
  assert.doesNotMatch(missingWhy.errors.join('\n'), /does-not-exist/, 'docs/private/ is gitignored');
  assert.match(missingWhy.warnings.join('\n'), /PROJECT_CONTRACT\.md records no hard constraints yet/);

  // A migrated entry is no exception: the agent drafts a reason for the owner to review.
  assert.match(linter.lint(adopted('- migrated_from: docs/guide.md\n')).errors.join('\n'), /needs a "why"/);
  assert.deepEqual(linter.lint(adopted('- why: Draft: keeps the release reviewable\n- migrated_from: docs/guide.md\n')).errors, []);

  // migrated_from must point at a file that exists.
  const bogus = linter.lint(adopted('- why: x\n- migrated_from: docs/never-existed.md\n'));
  assert.match(bogus.errors.join('\n'), /migrated_from points to docs\/never-existed\.md, which does not exist/);

  const filled = adopted('- why: reviewers see the notes before the tag exists\n');
  write(filled, 'docs/governance/PROJECT_CONTRACT.md', '<!-- wf:hard-constraints:start -->\n- Never store plaintext passwords\n<!-- wf:hard-constraints:end -->\n');
  const ok = linter.lint(filled);
  assert.deepEqual([ok.errors, ok.warnings], [[], []]);
});

test('hooks: unreadable input and unrecognised events leave a record, and the snapshot reports it', () => {
  const root = adopted('- why: x\n');
  const hook = path.join(WF, 'hook.mjs');
  assert.doesNotMatch(snapshot.buildSnapshot(root), /hook problem/);

  const garbage = node(root, [hook, 'claude', 'pre-edit'], '{"tool_input": {"file_path": "a.md}');
  assert.equal(garbage.status, 0, 'still fails open');
  assert.equal(garbage.stdout.trim(), '');
  const drifted = node(root, [hook, 'claude', 'pre-edit'], JSON.stringify({ cwd: root, tool_name: 'Edit', tool_input: { target: 'a.md' } }));
  assert.equal(drifted.status, 0);

  const kinds = core.readLog(root, 'hook-errors.jsonl').map((r) => r.kind);
  assert.deepEqual(kinds, ['unreadable-input', 'no-target']);
  assert.match(snapshot.buildSnapshot(root), /2 hook problem\(s\) in the last 7 days \(latest: claude pre-edit, no-target\)/);

  const fine = node(root, [hook, 'claude', 'pre-edit'], JSON.stringify({ cwd: root, tool_name: 'Edit', tool_input: { file_path: 'docs/guide.md', new_string: 'x' } }));
  assert.equal(fine.stdout.trim(), '');
  assert.equal(core.readLog(root, 'hook-errors.jsonl').length, 2, 'a normal event records nothing');

  // The same holds for shell events and for an event name the hook does not know.
  const renamed = node(root, [hook, 'claude', 'pre-shell'], JSON.stringify({ cwd: root, tool_name: 'Bash', tool_input: { cmd: 'git push --force' } }));
  assert.equal(renamed.stdout.trim(), '', 'nothing to guard on, so it lets the call through');
  node(root, [hook, 'claude', 'pre-write'], JSON.stringify({ cwd: root }));
  const normal = node(root, [hook, 'claude', 'pre-shell'], JSON.stringify({ cwd: root, tool_name: 'Bash', tool_input: { command: 'git status' } }));
  assert.equal(normal.stdout.trim(), '');
  assert.deepEqual(core.readLog(root, 'hook-errors.jsonl').map((r) => r.kind), ['unreadable-input', 'no-target', 'no-target', 'unknown-event']);
});

test('release: no version is proposed when commits cannot carry one', () => {
  const root = repo();
  write(root, core.CONFIG_REL, '{}');
  commit(root, 'chore: init');
  sh(root, 'tag', 'v2.1.2');
  commit(root, 'A mail the applicant sent is not read as mail from an employer');
  commit(root, 'calendar: month to plan, week on a time grid');
  commit(root, 'Release 2.1.3');

  const p = release.proposeRelease(root, core.loadConfig(root));
  assert.equal(p.derivable, false);
  assert.equal(p.version, null);
  assert.match(p.reason, /only 0 of 3 commits follow Conventional Commits/);

  const cli = node(root, [path.join(WF, 'changelog.mjs')]);
  assert.equal(cli.status, 0, cli.stderr);
  assert.match(cli.stdout, /Proposed version: none\. A version cannot be derived here/);
  assert.match(cli.stdout, /^# Unreleased/m);
  assert.match(node(root, [path.join(WF, 'changelog.mjs'), '--version', '2.1.3']).stdout, /Version: 2\.1\.3 \(given\)[\s\S]*^# 2\.1\.3/m);

  commit(root, 'feat: something conventional');
  commit(root, 'fix: another');
  commit(root, 'fix: a third');
  assert.equal(release.proposeRelease(root, core.loadConfig(root)).version, '2.2.0', 'derivable again once most commits are conventional');
  write(root, core.CONFIG_REL, JSON.stringify({ release: { versioning: 'project' } }));
  assert.match(release.proposeRelease(root, core.loadConfig(root)).reason, /this project versions itself/);
});

test('doc-age: documents behind the code and dead paths are surfaced; the workflow\'s own docs are skipped', async () => {
  const docAge = await load('doc-age.mjs');
  assert.deepEqual(
    docAge.mentionedPaths(
      'See `src/app.py`, `src/gone/`, `README.md#usage`, `npm test`, `https://x.io/a`, `src/*.py`, `v1.2`, `db.py:40`, `.ell`, `button.ghost.sm`, `/settings/x`, `evil.io`, `US/Pacific`, `views/NN-Name.vue`, `releases/X.json`.',
    ),
    ['src/app.py', 'src/gone', 'README.md', 'db.py', 'US/Pacific'],
  );
  const tracked = ['src/app.py', 'src/lib/db.py', 'README.md'];
  assert.deepEqual(docAge.deadPaths(['src/app.py', 'src/gone', 'db.py', 'old.py', 'US/Pacific', 'lib/db.py'], tracked, 'src'), ['src/gone', 'old.py']);

  const root = repo();
  write(root, 'src/app.py', 'x\n');
  write(root, 'README.md', 'Run `src/app.py`.\n');
  write(root, '.gitignore', 'src/build/\n');
  write(root, 'docs/design.md', 'Storage lives in `src/storage.py` and `src/app.py`; output goes to `src/build/out.js`.\n');
  write(root, 'docs/governance/PROJECT_CONTRACT.md', 'workflow-managed `src/nowhere.py`\n');
  sh(root, 'add', '-A');
  sh(root, 'commit', '-q', '-m', 'docs and code');
  write(root, 'src/app.py', 'y\n');
  sh(root, 'commit', '-qam', 'code change one');
  write(root, 'src/app.py', 'z\n');
  sh(root, 'commit', '-qam', 'code change two');
  write(root, 'README.md', 'Run `src/app.py` now.\n');
  sh(root, 'commit', '-qam', 'readme refreshed');

  const rows = docAge.docAge(root);
  assert.deepEqual(rows.map((r) => r.doc), ['docs/design.md', 'README.md'], 'workflow-managed documents are skipped');
  assert.equal(rows[0].codeCommitsSince, 2);
  assert.deepEqual(rows[0].deadPaths, ['src/storage.py']);
  assert.equal(rows[1].codeCommitsSince, 0, 'a document edited after the code is not behind it');
});

test('lint: a design freeze that cites only documents warns', () => {
  const root = adopted('- why: x\n');
  write(root, 'docs/spec/DESIGN_FREEZE.md', '---\nstatus: draft\n---\n- Sends only after approval [doc only: README.md]\n');
  assert.match(linter.lint(root).warnings.join('\n'), /cites documents but never the code/);
  write(root, 'docs/spec/DESIGN_FREEZE.md', '---\nstatus: draft\n---\n- Holds sends until approved [code: src/send.py:42]\n- Aims at students [doc only: README.md]\n');
  assert.doesNotMatch(linter.lint(root).warnings.join('\n'), /never the code/);
});

test('verify --release runs the configured post-release checks', () => {
  const root = repo();
  write(root, core.CONFIG_REL, JSON.stringify({ release: { verify: ['node -e "process.exit(0)"', 'node -e "process.exit(4)"'] } }));
  const r = node(root, [path.join(WF, 'verify.mjs'), '--release']);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /\| RELEASE-1 \|[^\n]*\| pass \|/);
  assert.match(r.stdout, /\| RELEASE-2 \|[^\n]*FAIL \(exit 4\)/);
});
