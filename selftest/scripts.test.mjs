// Self-tests for the workflow scripts. Run with:  node --test selftest/
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Never let a test reach GitHub: the snapshot would otherwise start a background refresh through gh.
process.env.WF_OFFLINE = '1';

const here = path.dirname(fileURLToPath(import.meta.url));
const WF = path.resolve(here, '../payload/common/scripts/workflow');
const core = await import(new URL(`file://${WF.replace(/\\/g, '/')}/lib/core.mjs`));
const guard = await import(new URL(`file://${WF.replace(/\\/g, '/')}/lib/guard.mjs`));
const stop = await import(new URL(`file://${WF.replace(/\\/g, '/')}/lib/stop.mjs`));
const snapshot = await import(new URL(`file://${WF.replace(/\\/g, '/')}/lib/snapshot.mjs`));
const index = await import(new URL(`file://${WF.replace(/\\/g, '/')}/build-index.mjs`));
const linter = await import(new URL(`file://${WF.replace(/\\/g, '/')}/lint-docs.mjs`));
const verify = await import(new URL(`file://${WF.replace(/\\/g, '/')}/verify.mjs`));
const hook = await import(new URL(`file://${WF.replace(/\\/g, '/')}/hook.mjs`));

function write(root, rel, text) {
  const abs = path.join(root, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, text);
  return abs;
}

function setMtime(root, rel, msAgo) {
  const t = new Date(Date.now() - msAgo);
  fs.utimesSync(path.join(root, rel), t, t);
}

function makeProject({ phase = 'executing', contractStatus = 'confirmed' } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-test-'));
  execFileSync('git', ['init', '-q'], { cwd: root });
  execFileSync('git', ['config', 'user.email', 'test@example.invalid'], { cwd: root });
  execFileSync('git', ['config', 'user.name', 'Test'], { cwd: root });
  write(root, '.gitignore', '.workflow/\n');
  write(root, core.CONFIG_REL, JSON.stringify({ language: 'en', tiers: { C: ['src/schema/**', 'package.json'] } }, null, 2));
  write(root, 'AGENTS.md', '# Demo\n');
  write(
    root,
    'docs/governance/PROJECT_CONTRACT.md',
    '# Contract\n<!-- wf:hard-constraints:start -->\n- Never store plaintext passwords\n- [Invariant 2]\n<!-- wf:hard-constraints:end -->\n',
  );
  write(root, 'docs/spec/DESIGN_FREEZE.md', '---\nstatus: confirmed\n---\n# Freeze\n');
  write(
    root,
    'docs/iterations/2026-12-01-demo/contract.md',
    `---\nid: 2026-12-01-demo\nstatus: ${contractStatus}\nsummary: Demo iteration\ntouch:\n  - src/app/**\n  - tests/**\npreapproved: [src/schema/users.sql]\nprotected_tests:\n  - tests/acceptance/**\n---\n# Contract\n\n\`\`\`wf-verify\nAC-1: node -e "process.exit(0)"\nAC-2: node -e "process.exit(3)"\n\`\`\`\n`,
  );
  write(root, 'docs/iterations/2026-12-01-demo/state.md', `---\nid: 2026-12-01-demo\ntitle: Demo\nphase: ${phase}\nupdated: 2026-12-01\n---\n## Progress\n- step one done\n`);
  write(
    root,
    'docs/iterations/2026-12-01-demo/decisions.md',
    '# Decisions\n\n### D-20261201-retry-policy Retry three times\n- tier: B\n- decided_by: agent\n- reviewed: false\n- status: active\n\n### D-20261201-storage Use SQLite\n- tier: C\n- decided_by: human\n- reviewed: true\n- status: open\n',
  );
  write(root, 'src/app/main.js', 'console.log(1)\n');
  execFileSync('git', ['add', '-A'], { cwd: root });
  execFileSync('git', ['commit', '-q', '-m', 'init'], { cwd: root });
  return root;
}

test('frontmatter: scalars, inline lists, block lists, comments', () => {
  const { data, body, has } = core.parseFrontmatter('---\nid: X-1\nstatus: draft   # note\ntags: [a, b]\ntouch:\n  - src/**\n  - "docs/a b.md"\nempty:\n---\nBody\n');
  assert.equal(has, true);
  assert.equal(data.id, 'X-1');
  assert.equal(data.status, 'draft');
  assert.deepEqual(data.tags, ['a', 'b']);
  assert.deepEqual(data.touch, ['src/**', 'docs/a b.md']);
  assert.deepEqual(core.asList(data.empty), []);
  assert.equal(body, 'Body\n');
  assert.equal(core.parseFrontmatter('no frontmatter').has, false);
});

test('globs', () => {
  assert.ok(core.matchAny('src/app/a/b.js', ['src/app/**']));
  assert.ok(core.matchAny('docs/iterations/x/contract.md', ['docs/iterations/*/contract.md']));
  assert.ok(!core.matchAny('docs/iterations/x/y/contract.md', ['docs/iterations/*/contract.md']));
  assert.ok(core.matchAny('a/migrations/1.sql', ['**/migrations/**']));
  assert.ok(core.matchAny('migrations/1.sql', ['**/migrations/**']));
  assert.ok(core.matchAny('README.zh.md', ['README*.md']));
  assert.ok(!core.matchAny('src/app.js', ['src/app/**']));
});

test('decisions: parsing and classification', () => {
  const root = makeProject();
  const ds = core.collectDecisions(root);
  assert.equal(ds.length, 2);
  assert.equal(ds[0].date, '2026-12-01');
  assert.equal(ds.filter(core.isUnreviewed).length, 1);
  assert.equal(ds.filter(core.isOpen).length, 1);
});

test('guard: tier D paths and frozen documents always ask', () => {
  const root = makeProject();
  assert.equal(guard.evaluateEdit(root, 'docs/governance/PROJECT_CONTRACT.md').tier, 'D');
  assert.equal(guard.evaluateEdit(root, 'scripts/workflow/hook.mjs').tier, 'D');
  assert.equal(guard.evaluateEdit(root, 'docs/spec/DESIGN_FREEZE.md').tier, 'D');
  assert.equal(guard.evaluateEdit(root, 'docs/iterations/2026-12-01-demo/contract.md').tier, 'D');
});

test('guard: marking a draft as confirmed asks, editing a draft does not', () => {
  const root = makeProject({ phase: 'contracted', contractStatus: 'draft' });
  const file = 'docs/iterations/2026-12-01-demo/contract.md';
  assert.equal(guard.evaluateEdit(root, file, { newText: 'summary: tweak' }).decision, 'allow');
  assert.equal(guard.evaluateEdit(root, file, { newText: 'status: confirmed' }).tier, 'D');
  assert.equal(guard.evaluateEdit(root, file, { newText: '+status: confirmed\n' }).tier, 'D');
});

test('guard: tier C, pre-approval, touch list, protected tests, docs exemption', () => {
  const root = makeProject();
  assert.equal(guard.evaluateEdit(root, 'src/schema/orders.sql').tier, 'C');
  assert.equal(guard.evaluateEdit(root, 'src/schema/users.sql').decision, 'ask', 'pre-approved but outside touch list');
  assert.equal(guard.evaluateEdit(root, 'src/app/main.js').decision, 'allow');
  assert.equal(guard.evaluateEdit(root, 'src/other/x.js').tier, 'C');
  assert.equal(guard.evaluateEdit(root, 'tests/acceptance/a.test.js').tier, 'C');
  assert.equal(guard.evaluateEdit(root, 'tests/unit/a.test.js').decision, 'allow');
  assert.equal(guard.evaluateEdit(root, 'docs/iterations/2026-12-01-demo/state.md').decision, 'allow');
  assert.equal(guard.evaluateEdit(root, 'docs/adr/ADR-0001.md').decision, 'allow');
  assert.equal(guard.evaluateEdit(root, path.join(os.tmpdir(), 'outside.txt')).decision, 'allow');
});

test('guard: no touch-list scoping outside the executing phase', () => {
  const root = makeProject({ phase: 'deciding', contractStatus: 'draft' });
  assert.equal(guard.evaluateEdit(root, 'src/other/x.js').decision, 'allow');
  assert.equal(guard.evaluateEdit(root, 'package.json').tier, 'C');
});

test('guard: destructive commands and consent tokens', () => {
  const root = makeProject();
  assert.equal(guard.evaluateCommand(root, 'git push --force origin main').tier, 'D');
  assert.equal(guard.evaluateCommand(root, 'git push -f origin main').tier, 'D');
  assert.equal(guard.evaluateCommand(root, 'git reset --hard HEAD~1').tier, 'D');
  assert.equal(guard.evaluateCommand(root, 'git clean -fd').tier, 'D');
  assert.equal(guard.evaluateCommand(root, 'git branch -D old').tier, 'D');
  assert.equal(guard.evaluateCommand(root, 'git branch -d old').decision, 'allow');
  assert.equal(guard.evaluateCommand(root, 'git push origin main').decision, 'allow');
  assert.equal(guard.evaluateCommand(root, 'git status').decision, 'allow');
  assert.equal(guard.takeConsent(root, 'package.json'), false);
  guard.grantConsent(root, 'package.json', 'user agreed');
  assert.equal(guard.takeConsent(root, 'package.json'), true);
  assert.equal(guard.takeConsent(root, 'package.json'), false, 'tokens are one-shot');

  // A batch is all or nothing: with one consent missing, the consent that exists is not spent.
  guard.grantConsent(root, 'a.md', 'yes');
  assert.deepEqual(guard.takeConsents(root, ['a.md', 'b.md']), ['b.md']);
  assert.equal(guard.listConsents(root).length, 1, 'a.md is still there');
  guard.grantConsent(root, 'b.md', 'yes');
  assert.deepEqual(guard.takeConsents(root, ['a.md', 'b.md']), []);
  assert.equal(guard.listConsents(root).length, 0);
});

test('stop: stale only when code is newer than state.md', () => {
  const root = makeProject();
  assert.equal(stop.evaluateStop(root).stale, false, 'clean tree');
  setMtime(root, 'docs/iterations/2026-12-01-demo/state.md', 60_000);
  write(root, 'src/app/main.js', 'console.log(2)\n');
  const r = stop.evaluateStop(root);
  assert.equal(r.stale, true);
  assert.match(r.message, /state\.md/);
  fs.appendFileSync(path.join(root, 'docs/iterations/2026-12-01-demo/state.md'), 'no-update: trivial\n');
  assert.equal(stop.evaluateStop(root).stale, false);
  write(root, 'docs/notes.md', 'x\n');
  assert.equal(stop.evaluateStop(root).stale, false, 'docs do not count as code');
});

test('snapshot: constraints, iteration, decisions, warnings', () => {
  const root = makeProject();
  const text = snapshot.buildSnapshot(root);
  assert.match(text, /Never store plaintext passwords/);
  assert.doesNotMatch(text, /Invariant 2/, 'template placeholders are dropped');
  assert.match(text, /Active iteration: 2026-12-01-demo \(phase: executing\)/);
  assert.match(text, /Touch list: src\/app\/\*\*, tests\/\*\*/);
  assert.match(text, /Open, waiting for the user: 1/);
  assert.match(text, /not yet reviewed by the user: 1/);
  assert.ok(text.split('\n').length <= 60);

  for (let i = 0; i < 5; i++) snapshot.buildSnapshot(root, { count: true });
  assert.match(snapshot.buildSnapshot(root), /sessions since the last consolidation/);
  snapshot.markConsolidated(root);
  assert.doesNotMatch(snapshot.buildSnapshot(root), /sessions since the last consolidation/);
});

test('snapshot: a project that is not bootstrapped says so', () => {
  const root = makeProject();
  fs.rmSync(path.join(root, 'docs/spec/DESIGN_FREEZE.md'));
  assert.match(snapshot.buildSnapshot(root), /wf-bootstrap/);
});

test('index and lint', () => {
  const root = makeProject();
  let r = linter.lint(root);
  assert.ok(r.errors.some((e) => e.includes('DECISION_INDEX.md is out of date')));
  fs.writeFileSync(path.join(root, index.INDEX_REL), index.renderIndex(root));
  assert.ok(index.indexIsCurrent(root));
  r = linter.lint(root);
  assert.deepEqual(r.errors, []);

  fs.appendFileSync(
    path.join(root, 'docs/iterations/2026-12-01-demo/decisions.md'),
    '\n### D-20261202-bad Bad entry\n- tier: Z\n- decided_by: robot\n- reviewed: maybe\n- status: active\n\n### D-20261201-storage Duplicate\n- tier: C\n- decided_by: human\n- reviewed: true\n- status: active\n',
  );
  write(root, 'docs/broken.md', 'See [missing](./nope.md) and [ok](./governance/PROJECT_CONTRACT.md) and [web](https://example.com).\n');
  r = linter.lint(root);
  const all = r.errors.join('\n');
  assert.match(all, /tier must be one of/);
  assert.match(all, /decided_by must be human or agent/);
  assert.match(all, /duplicate id/);
  assert.match(all, /needs a "why"/);
  assert.match(all, /broken link to \.\/nope\.md/);
  assert.doesNotMatch(all, /PROJECT_CONTRACT\.md\)/);
});

test('lint: phase and contract must agree', () => {
  const root = makeProject({ phase: 'executing', contractStatus: 'draft' });
  assert.ok(linter.lint(root).errors.some((e) => e.includes('contract.md is not confirmed')));
});

test('verify: parses the wf-verify block and reports failures', () => {
  const root = makeProject();
  const it = core.readIteration(root, '2026-12-01-demo');
  const checks = verify.parseVerifyBlock(it.contract.text);
  assert.deepEqual(checks.map((c) => c.id), ['AC-1', 'AC-2']);
  const results = verify.runChecks(root, checks);
  assert.equal(results[0].ok, true);
  assert.equal(results[1].ok, false);
  assert.match(verify.renderReport('demo', results), /FAIL \(exit 3\)/);
});

test('hook: edit extraction for each tool', () => {
  const patch = '*** Begin Patch\n*** Update File: src/a.js\n@@\n-old\n+new line\n*** Add File: docs/x.md\n+status: confirmed\n*** End Patch\n';
  assert.deepEqual(hook.parsePatch(patch).map((t) => t.file), ['src/a.js', 'docs/x.md']);
  assert.match(hook.parsePatch(patch)[1].newText, /status: confirmed/);
  // Write carries the whole content; Edit carries a replacement the guard can apply.
  assert.deepEqual(hook.extractEdits('claude', { tool_input: { file_path: 'a.md', content: 'x' } }), [{ file: 'a.md', newText: 'x' }]);
  const edit = { file_path: 'a.md', old_string: 'draft', new_string: 'confirmed' };
  assert.deepEqual(hook.extractEdits('claude', { tool_input: edit }), [{ file: 'a.md', replacements: [edit], newText: 'confirmed' }]);
  assert.equal(hook.extractEdits('claude', { tool_input: { file_path: 'a.md', new_string: 'x' } })[0].blind, true, 'no old text: the result is unknown');
  assert.equal(hook.extractEdits('codex', { tool_input: { command: patch } }).length, 2);
  assert.deepEqual(hook.extractEdits('antigravity', { toolCall: { name: 'write_to_file', args: { TargetFile: 'b.md', CodeContent: 'y' } } }), [
    { file: 'b.md', newText: 'y', blind: false },
  ]);
  assert.equal(
    hook.extractEdits('antigravity', { toolCall: { name: 'replace_file_content', args: { TargetFile: 'b.md', ReplacementContent: 'y' } } })[0].blind,
    true,
  );
  assert.deepEqual(hook.extractEdits('claude', { tool_input: { command: 'ls' } }), []);
});

function runHook(root, tool, event, input) {
  const r = spawnSync(process.execPath, [path.join(WF, 'hook.mjs'), tool, event], { input: JSON.stringify(input), encoding: 'utf8', cwd: root });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim() ? JSON.parse(r.stdout) : null;
}

test('hook end to end: Claude Code', () => {
  const root = makeProject();
  const start = runHook(root, 'claude', 'session-start', { cwd: root, source: 'startup' });
  assert.match(start.hookSpecificOutput.additionalContext, /Workflow snapshot/);
  const ask = runHook(root, 'claude', 'pre-edit', { cwd: root, tool_name: 'Edit', tool_input: { file_path: path.join(root, 'docs/governance/PROJECT_CONTRACT.md'), new_string: 'x' } });
  assert.equal(ask.hookSpecificOutput.permissionDecision, 'ask');
  assert.equal(runHook(root, 'claude', 'pre-edit', { cwd: root, tool_name: 'Edit', tool_input: { file_path: 'src/app/main.js', new_string: 'x' } }), null);
  const shell = runHook(root, 'claude', 'pre-shell', { cwd: root, tool_name: 'Bash', tool_input: { command: 'git push -f origin main' } });
  assert.equal(shell.hookSpecificOutput.permissionDecision, 'ask');
  assert.equal(runHook(root, 'claude', 'stop', { cwd: root }), null, 'fresh state says nothing');

  setMtime(root, 'docs/iterations/2026-12-01-demo/state.md', 60_000);
  write(root, 'src/app/main.js', 'changed\n');
  assert.ok(runHook(root, 'claude', 'stop', { cwd: root }).systemMessage, 'remind mode shows a note without blocking');
  write(root, core.CONFIG_REL, JSON.stringify({ strictness: { check_stop: 'block' } }));
  assert.equal(runHook(root, 'claude', 'stop', { cwd: root }).decision, 'block');
  assert.equal(runHook(root, 'claude', 'stop', { cwd: root, stop_hook_active: true }).decision, undefined, 'blocks only once');
});

test('hook end to end: Codex denies until a consent token exists', () => {
  const root = makeProject();
  const patch = '*** Begin Patch\n*** Update File: docs/governance/PROJECT_CONTRACT.md\n+x\n*** End Patch\n';
  const input = { cwd: root, tool_name: 'apply_patch', tool_input: { command: patch } };
  const denied = runHook(root, 'codex', 'pre-edit', input);
  assert.equal(denied.hookSpecificOutput.permissionDecision, 'deny');
  assert.match(denied.hookSpecificOutput.permissionDecisionReason, /consent\.mjs grant/);
  const grant = spawnSync(process.execPath, [path.join(WF, 'consent.mjs'), 'grant', 'docs/governance/PROJECT_CONTRACT.md', '--note', 'user said yes'], { cwd: root, encoding: 'utf8' });
  assert.equal(grant.status, 0, grant.stderr);
  assert.equal(runHook(root, 'codex', 'pre-edit', input), null, 'token lifts the denial once');
  assert.equal(runHook(root, 'codex', 'pre-edit', input).hookSpecificOutput.permissionDecision, 'deny');
  assert.deepEqual(runHook(root, 'codex', 'stop', { cwd: root }), {}, 'Codex Stop always gets JSON');
});

test('hook end to end: Antigravity', () => {
  const root = makeProject();
  const start = runHook(root, 'antigravity', 'session-start', { workspacePaths: [root] });
  assert.match(start.injectSteps[0].systemMessage.systemMessage, /Workflow snapshot/);
  const ask = runHook(root, 'antigravity', 'pre-edit', { workspacePaths: [root], toolCall: { name: 'write_to_file', args: { TargetFile: path.join(root, 'package.json'), CodeContent: '{}' } } });
  assert.equal(ask.decision, 'ask');
  const cmd = runHook(root, 'antigravity', 'pre-shell', { workspacePaths: [root], toolCall: { name: 'run_command', args: { CommandLine: 'git reset --hard' } } });
  assert.equal(cmd.decision, 'ask');
});

test('hook fails open on garbage input', () => {
  const root = makeProject();
  const r = spawnSync(process.execPath, [path.join(WF, 'hook.mjs'), 'claude', 'pre-edit'], { input: 'not json', encoding: 'utf8', cwd: root });
  assert.equal(r.status, 0);
  assert.equal(r.stdout.trim(), '');
});
