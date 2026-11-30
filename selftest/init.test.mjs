// Self-tests for the installer. Run with:  node --test "selftest/*.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

process.env.WF_OFFLINE = '1'; // keep the tests away from GitHub

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { install } = await import(new URL(`file://${REPO.replace(/\\/g, '/')}/init.mjs`));

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'wf-init-'));
const read = (root, rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const has = (root, rel) => fs.existsSync(path.join(root, rel));
const node = (root, ...args) => spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8' });

test('empty directory, Chinese, default tools', async () => {
  const root = tmp();
  await install(root, { lang: 'zh' });

  assert.match(read(root, 'AGENTS.md'), /<!-- workflow:start -->[\s\S]*<!-- workflow:end -->/);
  assert.equal(JSON.parse(read(root, 'docs/governance/workflow.config.json')).language, 'zh');
  assert.match(read(root, 'docs/governance/PROJECT_CONTRACT.md'), /项目宪章/);
  assert.match(read(root, 'docs/workflow/templates/iteration/contract.md'), /wf-verify/);
  assert.match(read(root, '.gitignore'), /^\.workflow\/$/m);
  assert.equal(read(root, 'CLAUDE.md').trim(), '@AGENTS.md');

  for (const rel of [
    'scripts/workflow/hook.mjs',
    'scripts/workflow/lib/core.mjs',
    '.agents/skills/wf-brief/SKILL.md',
    '.claude/skills/wf-brief/SKILL.md',
    '.claude/agents/wf-reviewer.md',
    '.codex/hooks.json',
    '.codex/agents/wf-researcher.toml',
    'docs/decisions/log.md',
    'docs/spec/DESIGN_FREEZE.md',
  ]) assert.ok(has(root, rel), `${rel} should exist`);
  assert.ok(!has(root, '.opencode'), 'opencode is not a default tool');
  assert.ok(!has(root, '.agents/hooks.json'), 'antigravity is not a default tool');

  const settings = JSON.parse(read(root, '.claude/settings.json'));
  assert.equal(settings.hooks.SessionStart[0].hooks[0].command, 'node');
  assert.ok(settings.hooks.SessionStart[0].hooks[0].args[0].endsWith('scripts/workflow/hook.mjs'));
  assert.equal(settings.hooks.PreToolUse.length, 2);
  assert.ok(JSON.parse(read(root, '.codex/hooks.json')).hooks.Stop);
  assert.match(read(root, '.claude/agents/wf-reviewer.md'), /^tools: Read, Grep, Glob, Bash, Write, Edit$/m);
  assert.match(read(root, '.claude/agents/wf-retriever.md'), /^tools: Read, Grep, Glob$/m);

  const lint = node(root, 'scripts/workflow/lint-docs.mjs');
  assert.equal(lint.status, 0, lint.stdout + lint.stderr);
  const snap = node(root, 'scripts/workflow/session-context.mjs');
  assert.equal(snap.status, 0, snap.stderr);
  assert.match(snap.stdout, /DESIGN_FREEZE\.md is still a draft/);
  assert.match(snap.stdout, /Language for documents and replies: zh/);
});

test('existing project: nothing of the project is overwritten, and a second run is idempotent', async () => {
  const root = tmp();
  fs.mkdirSync(path.join(root, 'docs/governance'), { recursive: true });
  fs.mkdirSync(path.join(root, '.claude'), { recursive: true });
  fs.mkdirSync(path.join(root, '.agents/skills/my-own-skill'), { recursive: true });
  fs.writeFileSync(path.join(root, 'AGENTS.md'), '# My project\n\nHouse rules: tabs, not spaces.\n');
  fs.writeFileSync(path.join(root, 'CLAUDE.md'), 'Existing Claude notes.\n');
  fs.writeFileSync(path.join(root, 'docs/governance/PROJECT_CONTRACT.md'), 'MY OWN CONTRACT\n');
  fs.writeFileSync(path.join(root, '.agents/skills/my-own-skill/SKILL.md'), 'mine\n');
  fs.writeFileSync(path.join(root, '.gitignore'), 'node_modules/\n');
  fs.writeFileSync(
    path.join(root, '.claude/settings.json'),
    JSON.stringify({ model: 'x', hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'echo mine' }] }] } }),
  );

  const first = await install(root, { lang: 'en' });
  assert.ok(first.adapterNotes.some((n) => n.includes('CLAUDE.md exists')));
  assert.match(read(root, 'AGENTS.md'), /House rules: tabs, not spaces\.[\s\S]*<!-- workflow:start -->/);
  assert.equal(read(root, 'docs/governance/PROJECT_CONTRACT.md'), 'MY OWN CONTRACT\n');
  assert.equal(read(root, 'CLAUDE.md'), 'Existing Claude notes.\n');
  assert.equal(read(root, '.agents/skills/my-own-skill/SKILL.md'), 'mine\n');
  assert.match(read(root, '.gitignore'), /node_modules\/\n[\s\S]*\.workflow\//);

  let settings = JSON.parse(read(root, '.claude/settings.json'));
  assert.equal(settings.model, 'x');
  assert.equal(settings.hooks.PreToolUse.length, 3, 'the existing hook plus two workflow hooks');
  assert.equal(settings.hooks.PreToolUse[0].hooks[0].command, 'echo mine');

  const agentsBefore = read(root, 'AGENTS.md');
  const second = await install(root, { lang: 'en' });
  assert.equal(read(root, 'AGENTS.md'), agentsBefore);
  settings = JSON.parse(read(root, '.claude/settings.json'));
  assert.equal(settings.hooks.PreToolUse.length, 3, 'no duplicate hooks after a second run');
  assert.equal((read(root, '.gitignore').match(/\.workflow\//g) || []).length, 1);
  assert.ok(!second.log.some((l) => l.startsWith('created')), 'a second run creates nothing');
});

test('all four tools', async () => {
  const root = tmp();
  await install(root, { lang: 'en', tools: ['all'], toolsGiven: true });
  assert.deepEqual(JSON.parse(read(root, 'docs/governance/workflow.config.json')).adapters, ['claude', 'codex', 'opencode', 'antigravity']);
  assert.ok(has(root, '.opencode/plugins/workflow.js'));
  assert.match(read(root, '.opencode/agents/wf-researcher.md'), /mode: subagent[\s\S]*docs\/decisions\/briefs\/\*\*/);
  const ag = JSON.parse(read(root, '.agents/hooks.json'));
  assert.equal(ag.workflow.SessionStart[0].command, 'node scripts/workflow/hook.mjs antigravity session-start');
  assert.match(read(root, '.agents/agents/wf-reviewer.md'), /subagent: true[\s\S]*mainAgent: false/);
  assert.match(read(root, '.codex/agents/wf-reviewer.toml'), /^developer_instructions = '''/m);
});

test('dry run writes nothing', async () => {
  const root = tmp();
  const r = await install(root, { lang: 'en', dry: true });
  assert.ok(r.log.length > 10);
  assert.deepEqual(fs.readdirSync(root), []);
});
