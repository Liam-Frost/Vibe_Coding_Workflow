// Self-tests for delivery, review and release support. Run with:  node --test "selftest/*.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

process.env.WF_OFFLINE = '1'; // keep the tests away from GitHub

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WF = path.join(REPO, 'payload/common/scripts/workflow');
const load = (rel) => import(new URL(`file://${WF.replace(/\\/g, '/')}/${rel}`));
const core = await load('lib/core.mjs');
const guard = await load('lib/guard.mjs');
const delivery = await load('lib/delivery.mjs');
const release = await load('lib/release.mjs');
const snapshot = await load('lib/snapshot.mjs');
const commitLint = await load('lint-commit.mjs');
const gitHooks = await load('install-git-hooks.mjs');
const linter = await load('lint-docs.mjs');
const index = await load('build-index.mjs');
const { install } = await import(new URL(`file://${REPO.replace(/\\/g, '/')}/init.mjs`));

const sh = (root, ...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' });

function write(root, rel, text) {
  const abs = path.join(root, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, text);
}

function repo() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-del-'));
  sh(root, 'init', '-q');
  sh(root, 'config', 'user.email', 'test@example.invalid');
  sh(root, 'config', 'user.name', 'Test');
  sh(root, 'config', 'commit.gpgsign', 'false');
  write(root, '.gitignore', '.workflow/\n');
  return root;
}

function commit(root, message, file = 'f.txt') {
  fs.appendFileSync(path.join(root, file), `${message}\n`);
  sh(root, 'add', '-A');
  sh(root, 'commit', '-q', '-m', message);
}

/** A project with one iteration in the given phase. */
function project(phase, extra = {}) {
  const root = repo();
  write(root, core.CONFIG_REL, JSON.stringify({ language: 'en', ...extra.config }, null, 2));
  write(root, 'docs/spec/DESIGN_FREEZE.md', '---\nstatus: confirmed\n---\n');
  const it = 'docs/iterations/2026-12-01-demo';
  write(root, `${it}/contract.md`, '---\nid: 2026-12-01-demo\nstatus: confirmed\nsummary: Demo\ntouch:\n  - src/app/**\n---\n# Contract\n\n### AC-1 Import\n\n- Verify: npm test\n- Proves: the import works\n- Does not cover: concurrent imports\n');
  write(root, `${it}/state.md`, `---\nid: 2026-12-01-demo\ntitle: Demo\nphase: ${phase}\nupdated: 2026-12-01\nexecutor: ${extra.executor || ''}\nprs: ${extra.prs || '[]'}\n---\n## Progress\n- done\n`);
  write(root, `${it}/decisions.md`, '# Decisions\n\n### D-20261201-storage Use SQLite\n- tier: C\n- decided_by: human\n- reviewed: true\n- status: active\n- why: need field queries\n');
  if (extra.review) write(root, `${it}/review.md`, extra.review);
  write(root, index.INDEX_REL, index.renderIndex(root));
  sh(root, 'add', '-A');
  sh(root, 'commit', '-q', '-m', 'chore: init');
  return root;
}

test('frontmatter: a value that is only a comment is empty', () => {
  const { data } = core.parseFrontmatter('---\nexecutor:        # tool and model\nprs: []          # numbers\nreviewer: codex / gpt   # who\n---\n');
  assert.equal(data.executor, '');
  assert.deepEqual(data.prs, []);
  assert.equal(data.reviewer, 'codex / gpt');
});

test('commit lint: Conventional Commits', () => {
  const cfg = core.DEFAULT_CONFIG;
  const ok = (m) => assert.deepEqual(commitLint.lintCommit(m, cfg).errors, [], m);
  const bad = (m, re) => assert.match(commitLint.lintCommit(m, cfg).errors.join('\n'), re, m);
  ok('feat: add pagination');
  ok('fix(parser): handle empty input');
  ok('refactor(core)!: drop the legacy loader\n\nBREAKING CHANGE: loaders must be async.');
  ok('Merge branch "main" into feature');
  ok('Revert "feat: add pagination"');
  ok('fixup! feat: add pagination');
  ok('feat: add pagination\n\n# Please enter the commit message\n# On branch main\n');
  bad('add pagination', /Conventional Commits/);
  bad('Feat: add pagination', /Conventional Commits/);
  bad('feature: add pagination', /Conventional Commits/);
  bad('feat:add pagination', /Conventional Commits/);
  bad(`feat: ${'x'.repeat(80)}`, /limit is 72/);
  bad('feat: add pagination\nbody without a blank line', /second line blank/);
  bad('# only a comment\n', /empty/);
});

test('commit lint: custom pattern and none', () => {
  const custom = { commit: { convention: 'custom', pattern: '^[A-Z][a-z]+: .+', max_subject: 72 } };
  assert.equal(commitLint.lintCommit('Preparation: research takes the time it takes', custom).ok, true);
  assert.equal(commitLint.lintCommit('feat: x', custom).ok, false);
  const none = { commit: { convention: 'none', max_subject: 72 } };
  assert.equal(commitLint.lintCommit('whatever you like', none).ok, true);
});

test('git hooks: installed once, never replacing an existing hook, and enforced by git', () => {
  const root = repo();
  fs.cpSync(WF, path.join(root, 'scripts/workflow'), { recursive: true });
  assert.deepEqual(gitHooks.hookStatus(root), { 'commit-msg': false, 'pre-commit': false });
  fs.writeFileSync(path.join(gitHooks.hooksDir(root), 'pre-commit'), '#!/bin/sh\nexit 0\n');
  const log = gitHooks.installGitHooks(root).join('\n');
  assert.match(log, /created +commit-msg hook/);
  assert.match(log, /kept +pre-commit hook \(yours/);
  assert.equal(fs.readFileSync(path.join(gitHooks.hooksDir(root), 'pre-commit'), 'utf8'), '#!/bin/sh\nexit 0\n');
  assert.equal(gitHooks.hookStatus(root)['commit-msg'], true);

  fs.writeFileSync(path.join(root, 'a.txt'), 'a\n');
  sh(root, 'add', '-A');
  const rejected = spawnSync('git', ['commit', '-q', '-m', 'did some stuff'], { cwd: root, encoding: 'utf8' });
  assert.notEqual(rejected.status, 0);
  assert.match(rejected.stderr, /Conventional Commits/);
  const accepted = spawnSync('git', ['commit', '-q', '-m', 'feat: add a'], { cwd: root, encoding: 'utf8' });
  assert.equal(accepted.status, 0, accepted.stderr);
});

const STATUS = {
  at: Date.now() - 5 * 60_000,
  available: true,
  repo: 'acme/app',
  branch: 'main',
};

test('delivery: summaries from GitHub-shaped data', () => {
  const runs = [
    { workflowName: 'CI', status: 'completed', conclusion: 'failure', headSha: 'abc1234' },
    { workflowName: 'Deploy', status: 'in_progress', conclusion: '', headSha: 'abc1234' },
    { workflowName: 'CI', status: 'completed', conclusion: 'success', headSha: 'old' },
    { workflowName: 'Lint', status: 'completed', conclusion: 'success', headSha: 'abc1234' },
  ];
  assert.deepEqual(delivery.summarizeRuns(runs), { workflows: 3, failing: ['CI'], running: ['Deploy'], headSha: 'abc1234' });
  assert.equal(delivery.summarizeRuns(null), null);

  const code = delivery.summarizeAlerts(
    [{ rule: { security_severity_level: 'critical' } }, { rule: { severity: 'warning' } }, { rule: { severity: 'error' } }],
    delivery.codeSeverity,
  );
  assert.deepEqual([code.total, code.critical, code.high, code.medium], [3, 1, 1, 1]);
  assert.equal(delivery.summarizeAlerts(null, delivery.codeSeverity), null, 'a feature that is off stays unknown');
  assert.equal(delivery.atOrAbove(code, 'high'), 2);
  assert.equal(delivery.atOrAbove(null, 'high'), 0);

  const pr = delivery.summarizePr({
    number: 12, title: 'feat: x', state: 'OPEN', mergedAt: null, reviewDecision: 'APPROVED', autoMergeRequest: { enabledAt: 'x' },
    statusCheckRollup: [{ name: 'build', conclusion: 'SUCCESS' }, { name: 'lint', conclusion: 'FAILURE' }, { name: 'e2e', status: 'IN_PROGRESS' }, { context: 'legacy', state: 'ERROR' }],
  });
  assert.deepEqual([pr.total, pr.failing, pr.pending, pr.autoMerge], [4, ['lint', 'legacy'], 1, true]);
});

test('delivery: rendering and warnings', () => {
  const cfg = core.DEFAULT_CONFIG;
  const healthy = delivery.renderDelivery(
    { ...STATUS, ci: { workflows: 2, failing: [], running: [], headSha: 'a' }, prs: [], alerts: { code: { total: 0 }, deps: null, secrets: { total: 0 } } },
    cfg,
  );
  assert.match(healthy.lines.join('\n'), /Default branch main CI: passing/);
  assert.match(healthy.lines.join('\n'), /dependencies unavailable/);
  assert.deepEqual(healthy.warnings, []);

  const sick = delivery.renderDelivery(
    {
      ...STATUS,
      ci: { workflows: 2, failing: ['CI'], running: [], headSha: 'a' },
      prs: [{ number: 12, title: 'feat: x', state: 'OPEN', merged: false, total: 3, failing: ['lint'], pending: 0, review: '', autoMerge: true }],
      alerts: { code: { total: 5, critical: 0, high: 2, medium: 3, low: 0 }, deps: { total: 1, critical: 1, high: 0, medium: 0, low: 0 }, secrets: { total: 0 } },
    },
    cfg,
  );
  const text = sick.lines.join('\n');
  assert.match(text, /CI: FAILING \(CI\)/);
  assert.match(text, /PR #12 feat: x: open · checks 2\/3 passing · failing: lint · auto-merge on/);
  assert.match(text, /code scanning 5 \(2 high, 3 medium\) · dependencies 1 \(1 critical\) · secrets 0/);
  assert.equal(sick.warnings.length, 3);
  assert.match(sick.warnings.join('\n'), /3 open security alert\(s\) at "high" or above/);
});

test('snapshot: shows cached delivery status and the missing-hook notice', () => {
  const root = project('executing');
  assert.doesNotMatch(snapshot.buildSnapshot(root), /## Delivery/, 'nothing cached yet');
  delivery.writeCachedStatus(root, { ...STATUS, at: Date.now(), ci: { workflows: 1, failing: ['CI'], running: [], headSha: 'a' }, prs: [], alerts: {} });
  const text = snapshot.buildSnapshot(root);
  assert.match(text, /## Delivery \(acme\/app, checked just now\)/);
  assert.match(text, /CI is failing on main/);
  assert.match(text, /commit-msg hook is not installed/);
});

test('guard: the touch list also binds review and delivery, and CI config is tier C by default', () => {
  for (const phase of ['reviewing', 'delivering']) {
    const root = project(phase);
    assert.equal(guard.evaluateEdit(root, 'src/app/a.js').decision, 'allow', phase);
    assert.equal(guard.evaluateEdit(root, 'src/other/a.js').tier, 'C', phase);
  }
  const root = project('brief');
  assert.equal(guard.evaluateEdit(root, '.github/workflows/ci.yml').tier, 'C');
});

const REVIEW = (rows, front = 'depth: standard\nreviewer: codex / gpt') =>
  `---\nid: 2026-12-01-demo\n${front}\n---\n# Review\n\n\`\`\`wf-findings\n# id | severity | location | disposition\n${rows.join('\n')}\n\`\`\`\n`;

test('findings: parsing and the delivery gate', () => {
  const rows = ['C-1 | blocker | src/a.js:10 | open', 'F-1 | major | src/b.js:2 | declined: callers guarantee it', 'F-2 | minor | src/c.js:5 | listed'];
  const parsed = core.parseFindings(REVIEW(rows));
  assert.deepEqual(parsed.map((f) => [f.id, f.severity, f.disposition]), [['C-1', 'blocker', 'open'], ['F-1', 'major', 'declined'], ['F-2', 'minor', 'listed']]);
  assert.equal(core.openBlockers(REVIEW(rows)).length, 1);

  assert.deepEqual(linter.lint(project('reviewing', { review: REVIEW(rows) })).errors, [], 'an open blocker is fine while still reviewing');
  assert.match(linter.lint(project('delivering', { review: REVIEW(rows) })).errors.join('\n'), /open blocker cannot go to delivery/);
  rows[0] = 'C-1 | blocker | src/a.js:10 | fixed';
  assert.deepEqual(linter.lint(project('delivering', { review: REVIEW(rows) })).errors, []);
  assert.match(linter.lint(project('delivering')).warnings.join('\n'), /there is no review\.md/);
  assert.match(linter.lint(project('reviewing', { review: REVIEW(['X-1 | severe | a:1 | maybe']) })).errors.join('\n'), /severity must be one of[\s\S]*disposition must start with/);
});

test('review: the same tool and model for both sides warns, and fails a deep review', () => {
  const same = { executor: 'claude-code / opus' };
  const std = linter.lint(project('reviewing', { ...same, review: REVIEW([], 'depth: standard\nreviewer: Claude-Code / Opus') }));
  assert.deepEqual(std.errors, []);
  assert.match(std.warnings.join('\n'), /same tool and model/);
  const deep = linter.lint(project('reviewing', { ...same, review: REVIEW([], 'depth: deep\nreviewer: claude-code / opus') }));
  assert.match(deep.errors.join('\n'), /deep review needs a different one/);
  const other = linter.lint(project('reviewing', { ...same, review: REVIEW([], 'depth: deep\nreviewer: codex / gpt') }));
  assert.deepEqual([other.errors, other.warnings.filter((w) => w.includes('same tool'))], [[], []]);
});

test('release: version arithmetic', () => {
  const c = (type, breaking = false) => ({ type, breaking });
  const v = (s) => release.parseVersion(s);
  assert.deepEqual(release.nextVersion(null, [c('feat')]), { version: '0.1.0', bump: 'initial' });
  assert.equal(release.nextVersion(v('v1.2.3'), [c('fix')]).version, '1.2.4');
  assert.equal(release.nextVersion(v('v1.2.3'), [c('fix'), c('feat')]).version, '1.3.0');
  assert.equal(release.nextVersion(v('v1.2.3'), [c('feat', true)]).version, '2.0.0');
  assert.equal(release.nextVersion(v('v0.4.1'), [c('feat', true)]).version, '0.5.0', 'pre-1.0 never jumps to 1.0 on its own');
  assert.equal(release.nextVersion(v('v1.2.3'), [c('docs')]).bump, 'none');
  assert.equal(release.parseVersion('release-1.2.3', 'release-').minor, 2);
});

test('release: proposal and change notes from a real git history', () => {
  const root = project('done');
  // The release is dated before the fixture's decision and iteration (2026-12-01), whatever today is.
  execFileSync('git', ['commit', '-q', '--amend', '--no-edit', '--date', '2026-11-01T12:00:00'], {
    cwd: root,
    env: { ...process.env, GIT_COMMITTER_DATE: '2026-11-01T12:00:00' },
  });
  sh(root, 'tag', 'v1.0.0');
  commit(root, 'feat(import): resume interrupted imports');
  commit(root, 'fix: handle an empty file');
  commit(root, 'refactor(core)!: drop the legacy loader');
  commit(root, 'tidy up some things');

  const p = release.proposeRelease(root, core.DEFAULT_CONFIG);
  assert.equal(p.tag, 'v1.0.0');
  assert.equal(p.commits.length, 4);
  assert.equal(p.version, '2.0.0');
  assert.equal(p.tagName, 'v2.0.0');
  assert.deepEqual(p.decisions.map((d) => d.id), ['D-20261201-storage']);
  assert.deepEqual(p.gaps.map((g) => g.text), ['concurrent imports']);

  const notes = release.renderChangelog({ version: p.version, date: '2026-12-02', ...p });
  assert.match(notes, /^# 2\.0\.0 \(2026-12-02\)/);
  assert.match(notes, /## Breaking changes\n\n- \*\*core\*\*: drop the legacy loader/);
  assert.match(notes, /## Features\n\n- \*\*import\*\*: resume interrupted imports/);
  assert.match(notes, /## Other changes\n\n- tidy up some things/);
  assert.match(notes, /## Decisions in this release\n\n- D-20261201-storage Use SQLite — need field queries/);
  assert.match(notes, /## Known gaps in the checks[\s\S]*- concurrent imports \(2026-12-01-demo\)/);
  assert.match(notes, /## Upgrade notes/);

  const cli = spawnSync(process.execPath, [path.join(WF, 'changelog.mjs')], { cwd: root, encoding: 'utf8' });
  assert.equal(cli.status, 0, cli.stderr);
  assert.match(cli.stdout, /Proposed version: 2\.0\.0 \(bump: major\)/);
  assert.match(cli.stdout, /do not follow Conventional Commits/);
});

test('release: readiness', () => {
  const ok = (root, opts) => Object.fromEntries(release.releaseReadiness(root, core.loadConfig(root), opts).map((r) => [r.id, r]));
  const green = { ...STATUS, ci: { workflows: 1, failing: [], running: [], headSha: '' }, alerts: { code: { total: 0 }, deps: { total: 0 }, secrets: { total: 0 } } };

  let root = project('done');
  let r = ok(root, { status: green, smoke: [{ id: 'SMOKE-1', ok: true }] });
  assert.ok(Object.values(r).every((x) => x.ok), JSON.stringify(r));

  r = ok(root, {});
  assert.equal(r['ci-green'].ok, false, 'no GitHub answer is not a pass');
  assert.equal(r['ci-green'].blocking, true);
  assert.equal(r['no-serious-alerts'].blocking, false);
  assert.equal(r.smoke.blocking, false);

  fs.writeFileSync(path.join(root, 'dirty.txt'), 'x');
  assert.equal(ok(root, { status: green })['clean-tree'].ok, false);

  root = project('executing');
  assert.equal(ok(root, { status: green })['no-open-iterations'].ok, false);

  root = project('done');
  fs.appendFileSync(path.join(root, 'docs/iterations/2026-12-01-demo/decisions.md'), '\n### D-20261202-x Something\n- tier: B\n- decided_by: agent\n- reviewed: false\n- status: active\n');
  assert.equal(ok(root, { status: green })['decisions-reviewed'].ok, false);

  const red = { ...green, ci: { workflows: 1, failing: ['CI'], running: [], headSha: '' }, alerts: { ...green.alerts, deps: { total: 1, critical: 1 } } };
  r = ok(project('done'), { status: red });
  assert.equal(r['ci-green'].ok, false);
  assert.equal(r['no-serious-alerts'].ok, false);

  const cli = spawnSync(process.execPath, [path.join(WF, 'release-check.mjs'), '--offline'], { cwd: project('done'), encoding: 'utf8' });
  assert.equal(cli.status, 1, 'CI could not be confirmed offline, so it is not ready');
  assert.match(cli.stdout, /\| ci-green \| BLOCKING \|/);
});

test('install: pull request template, review model, default tier C', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-del-init-'));
  await install(root, { lang: 'zh' });
  assert.match(fs.readFileSync(path.join(root, '.github/pull_request_template.md'), 'utf8'), /## 验收证据/);
  const cfgFile = path.join(root, core.CONFIG_REL);
  const cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
  assert.deepEqual(cfg.tiers.C, ['.github/workflows/**']);
  assert.equal(cfg.delivery.merge, 'manual');
  assert.equal(cfg.release.mode, 'ask');
  assert.ok(fs.existsSync(path.join(root, '.agents/skills/wf-pr/SKILL.md')));
  assert.ok(fs.existsSync(path.join(root, '.claude/skills/wf-release/SKILL.md')));
  assert.doesNotMatch(fs.readFileSync(path.join(root, '.claude/agents/wf-code-reviewer.md'), 'utf8'), /^model:/m);

  cfg.review.model = { claude: 'opus', codex: 'gpt-5.5' };
  fs.writeFileSync(cfgFile, JSON.stringify(cfg, null, 2));
  const sync = await import(new URL(`file://${root.replace(/\\/g, '/')}/scripts/workflow/sync-adapters.mjs`));
  sync.syncAdapters(root);
  assert.match(fs.readFileSync(path.join(root, '.claude/agents/wf-code-reviewer.md'), 'utf8'), /^model: opus$/m);
  assert.match(fs.readFileSync(path.join(root, '.claude/agents/wf-reviewer.md'), 'utf8'), /^model: opus$/m);
  assert.doesNotMatch(fs.readFileSync(path.join(root, '.claude/agents/wf-researcher.md'), 'utf8'), /^model:/m, 'only review subagents get the review model');
  assert.match(fs.readFileSync(path.join(root, '.codex/agents/wf-code-reviewer.toml'), 'utf8'), /^model = "gpt-5\.5"$/m);

  const own = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-del-init-'));
  write(own, '.github/PULL_REQUEST_TEMPLATE.md', 'ours\n');
  const r = await install(own, { lang: 'en' });
  assert.ok(r.log.some((l) => /kept +pull request template/.test(l)));
  assert.ok(!fs.existsSync(path.join(own, '.github/pull_request_template.md')) || fs.readFileSync(path.join(own, '.github/PULL_REQUEST_TEMPLATE.md'), 'utf8') === 'ours\n');
});
