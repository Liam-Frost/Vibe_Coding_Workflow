// Regression tests for the fixes made in the pilot project's adoption pull request and ported back:
// three from an AI review, three from CodeQL, and two found by running the workflow.
// Run with:  node --test "selftest/*.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

process.env.WF_OFFLINE = '1';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const COMMON = path.join(REPO, 'payload/common');
const WF = path.join(COMMON, 'scripts/workflow');
const load = (rel) => import(new URL(`file://${WF.replace(/\\/g, '/')}/${rel}`));
const core = await load('lib/core.mjs');
const guard = await load('lib/guard.mjs');
const release = await load('lib/release.mjs');
const snapshot = await load('lib/snapshot.mjs');
const index = await load('build-index.mjs');
const verify = await load('verify.mjs');
const commitLint = await load('lint-commit.mjs');
const sync = await load('sync-adapters.mjs');

function write(root, rel, text) {
  const abs = path.join(root, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, text);
}

function project() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-port-'));
  execFileSync('git', ['init', '-q'], { cwd: root });
  write(root, core.CONFIG_REL, '{}');
  write(root, 'docs/spec/DESIGN_FREEZE.md', '---\nstatus: draft          # draft | confirmed\n---\n# Freeze\n');
  write(root, 'docs/governance/PROJECT_CONTRACT.md', '# Contract\n');
  return root;
}

const runHook = (root, tool, event, input) =>
  spawnSync(process.execPath, [path.join(WF, 'hook.mjs'), tool, event], { input: JSON.stringify(input), encoding: 'utf8', cwd: root });

test('confirmation is judged on the edited document, not on the new text alone', () => {
  const root = project();
  const file = 'docs/spec/DESIGN_FREEZE.md';
  // "status:" is not in the new text, yet the edit confirms the document.
  const sneaky = guard.evaluateEdit(root, file, { replacements: [{ old_string: 'draft          #', new_string: 'confirmed      #' }] });
  assert.equal(sneaky.tier, 'D');
  assert.match(sneaky.reason, /marks .* as confirmed/);
  assert.equal(guard.evaluateEdit(root, file, { replacements: [{ old_string: '# Freeze', new_string: '# Design freeze' }] }).decision, 'allow');
  // A replacement that does not apply, or applies twice, leaves the result unknown: ask.
  assert.equal(guard.evaluateEdit(root, file, { replacements: [{ old_string: 'nowhere', new_string: 'x' }] }).tier, 'D');
  assert.equal(guard.applyReplacements('a a', [{ old_string: 'a', new_string: 'b' }]), null);
  assert.equal(guard.applyReplacements('a a', [{ old_string: 'a', new_string: 'b', replace_all: true }]), 'b b');
  assert.equal(guard.applyReplacements('x', [{ old_string: 'x', new_string: '$&$&' }]), '$&$&', 'replacement text is literal');

  // End to end through the Claude Code hook.
  const out = runHook(root, 'claude', 'pre-edit', {
    cwd: root,
    tool_name: 'Edit',
    tool_input: { file_path: path.join(root, file), old_string: 'status: draft', new_string: 'status: confirmed' },
  });
  assert.equal(JSON.parse(out.stdout).hookSpecificOutput.permissionDecision, 'ask');
  const multi = runHook(root, 'claude', 'pre-edit', {
    cwd: root,
    tool_name: 'MultiEdit',
    tool_input: { file_path: path.join(root, file), edits: [{ old_string: 'draft  ', new_string: 'confirmed' }] },
  });
  assert.equal(JSON.parse(multi.stdout).hookSpecificOutput.permissionDecision, 'ask');
});

test('Codex: a batch that is only partly consented spends no consent', () => {
  const root = project();
  const patch =
    '*** Begin Patch\n*** Update File: docs/governance/PROJECT_CONTRACT.md\n+a\n*** Update File: docs/governance/workflow.config.json\n+b\n*** End Patch\n';
  const input = { cwd: root, tool_name: 'apply_patch', tool_input: { command: patch } };
  guard.grantConsent(root, 'docs/governance/PROJECT_CONTRACT.md', 'yes');
  const denied = JSON.parse(runHook(root, 'codex', 'pre-edit', input).stdout);
  assert.equal(denied.hookSpecificOutput.permissionDecision, 'deny');
  assert.doesNotMatch(denied.hookSpecificOutput.permissionDecisionReason, /PROJECT_CONTRACT\.md" --note/, 'only the missing target is asked for');
  assert.equal(guard.listConsents(root).length, 1, 'the existing consent survives the denial');
  guard.grantConsent(root, 'docs/governance/workflow.config.json', 'yes');
  assert.equal(runHook(root, 'codex', 'pre-edit', input).stdout.trim(), '');
  assert.equal(guard.listConsents(root).length, 0);
});

test('release readiness: alerts that could not be read are "not checked", never a pass', () => {
  const root = project();
  const ci = { workflows: 1, failing: [], running: [], headSha: '' };
  const zero = { total: 0, critical: 0, high: 0, medium: 0, low: 0 };
  const status = (alerts) => ({ available: true, branch: 'main', ci, alerts });
  const check = (alerts) => release.releaseReadiness(root, core.loadConfig(root), { status: status(alerts) }).find((r) => r.id === 'no-serious-alerts');
  assert.equal(check({ code: zero, deps: zero, secrets: zero }).ok, true);
  const partial = check({ code: zero, deps: null, secrets: zero });
  assert.equal(partial.ok, false);
  assert.equal(partial.blocking, false);
  assert.match(partial.detail, /could not be checked: dependencies/);
  const serious = check({ code: { ...zero, total: 1, high: 1 }, deps: null, secrets: zero });
  assert.equal(serious.blocking, true, 'a real alert still blocks');
});

test('escaping: index cells, nested comments and verification output', () => {
  const root = project();
  write(root, 'docs/decisions/log.md', '### D-20261201-x A\\|B pipe\n- tier: B\n- decided_by: agent\n- reviewed: false\n- status: active\n');
  assert.match(index.renderIndex(root), /\| A\\\\\\\|B pipe \|/, 'backslash and pipe both escaped');

  assert.equal(snapshot.stripHtmlComments('a<!-<!---->-- hidden -->b'), 'ab');
  assert.equal(snapshot.stripHtmlComments('keep<!-- unterminated'), 'keep');
  assert.deepEqual(snapshot.meaningfulLines('- real\n<!<!-- x -->-- sneaky -->\n', 5), ['- real']);

  const report = verify.renderReport('t', [{ id: 'AC-1', cmd: 'echo "```" | grep x', ok: false, code: 1, seconds: '0.1', output: 'line with ``` inside' }]);
  assert.match(report, /^\| AC-1 \| FAIL \(exit 1\) \| 0\.1 \|$/m);
  assert.match(report, /^````\necho "```" \| grep x\n````$/m, 'the fence is longer than any backtick run inside');
  assert.match(report, /Failure output\n\n````\nline with ``` inside\n````/);
});

test('pull request titles are checked as written', () => {
  const cfg = core.DEFAULT_CONFIG;
  assert.equal(commitLint.lintCommit('Merge branch main into feature', cfg).ok, true, 'a merge commit is fine locally');
  assert.equal(commitLint.lintCommit('Merge branch main into feature', cfg, { prTitle: true }).ok, false);
  assert.equal(commitLint.lintCommit('fixup! feat: x', cfg, { prTitle: true }).ok, false);
  const title = `feat: ${'x'.repeat(66)}`;
  assert.equal(commitLint.lintCommit(`${title} (#12)`, cfg).ok, true, 'the squash suffix is not counted in a commit');
  assert.equal(commitLint.lintCommit(`${title} (#12)`, cfg, { prTitle: true }).ok, false, 'a title has no suffix to discount');

  const custom = { commit: { convention: 'custom', pattern: '^Release \\d+\\.\\d+\\.\\d+$', max_subject: 72 } };
  assert.equal(commitLint.lintCommit('Release 2.1.3 (#190)', custom).ok, true, 'the pattern also matches without the suffix');
  assert.equal(commitLint.lintCommit('Release 2.1.3 and more', custom).ok, false);
});

test('Codex on Windows finds the repository root itself', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-port-'));
  sync.syncAdapters(root, { tools: ['codex'], source: COMMON });
  const hooks = JSON.parse(fs.readFileSync(path.join(root, '.codex/hooks.json'), 'utf8')).hooks;
  const win = hooks.SessionStart[0].hooks[0].commandWindows;
  assert.match(win, /^node -e "/);
  assert.match(win, /git', \['rev-parse', '--show-toplevel'\]/);
  assert.match(win, /'codex', 'session-start'/);

  // Run it from a subdirectory of a real repository, the way Codex would.
  execFileSync('git', ['init', '-q'], { cwd: root });
  fs.cpSync(WF, path.join(root, 'scripts/workflow'), { recursive: true });
  write(root, core.CONFIG_REL, '{}');
  fs.mkdirSync(path.join(root, 'frontend'));
  const inner = win.replace(/^node -e "/, '').replace(/"$/, '');
  const r = spawnSync(process.execPath, ['-e', inner], { cwd: path.join(root, 'frontend'), input: '{"source":"startup"}', encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(JSON.parse(r.stdout).hookSpecificOutput.additionalContext, /Workflow snapshot/);
});
