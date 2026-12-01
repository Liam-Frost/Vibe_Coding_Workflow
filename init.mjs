#!/usr/bin/env node
// Installs the workflow into a project. One payload, two entry points:
//
//   Existing project   node init.mjs --target <project-dir> [--lang en|zh] [--tools claude,codex]
//   New project        (in a repository created from this template)  node init.mjs --new [--lang en|zh] --yes
//
// Options
//   --lang <en|zh>          language of the human-facing documents (default: en)
//   --tools <list|all>      tools to generate adapters for (default: claude,codex)
//   --dry-run               print what would happen and change nothing
//   --force-templates       also overwrite docs/workflow/templates/ (your edits there are lost)
//   --force-template <name> overwrite one template, by file name or path; may be repeated
//   --git-hook              add git hooks for the commit convention and the document checks, where none exist
//   --yes                   required with --new, which deletes this template's own files afterwards
//
// Rules: nothing that already exists in the target is overwritten, except the workflow's own machinery
// (scripts/workflow/, .agents/skills/wf-*, docs/workflow/WORKFLOW.md) and the marked block in AGENTS.md.
// Running it again upgrades that machinery and leaves your documents alone.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Records the version of each template this installer last wrote, so an upgrade can tell a template
// the project left alone from one it edited.
const MANIFEST_REL = 'docs/workflow/.templates.json';
// Line endings are normalised first: git may check a template out with CRLF.
const digest = (buf) => crypto.createHash('sha256').update(buf.toString('utf8').replace(/\r\n/g, '\n')).digest('hex');

const SELF = path.dirname(fileURLToPath(import.meta.url));
const PAYLOAD = path.join(SELF, 'payload');
const LANGS = ['en', 'zh'];
const BLOCK_START = '<!-- workflow:start -->';
const BLOCK_END = '<!-- workflow:end -->';
// Files that belong to this template repository and have no place in a project created from it.
const TEMPLATE_ONLY = ['payload', 'selftest', 'init.mjs', 'REDESIGN.md', 'WORKFLOW.md', 'WORKFLOW.zh.md', 'README.md', 'README.zh.md'];

function parseArgs(argv) {
  const opts = { lang: 'en', tools: ['claude', 'codex'], toolsGiven: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--target') opts.target = argv[++i];
    else if (a === '--lang') opts.lang = argv[++i];
    else if (a === '--tools') {
      opts.tools = (argv[++i] || '').split(',').map((s) => s.trim()).filter(Boolean);
      opts.toolsGiven = true;
    } else if (a === '--new') opts.isNew = true;
    else if (a === '--dry-run') opts.dry = true;
    else if (a === '--force-templates') opts.forceTemplates = true;
    else if (a === '--force-template') (opts.forceTemplate ||= []).push((argv[++i] || '').replace(/\\/g, '/'));
    else if (a === '--git-hook') opts.gitHook = true;
    else if (a === '--yes') opts.yes = true;
    else if (a === '--help' || a === '-h') opts.help = true;
    else throw new Error(`Unknown option: ${a}`);
  }
  return opts;
}

const posix = (p) => p.replace(/\\/g, '/');

function listFiles(dir, base = dir, out = []) {
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) listFiles(p, base, out);
    else out.push(posix(path.relative(base, p)));
  }
  return out;
}

export async function install(target, opts = {}) {
  const lang = opts.lang || 'en';
  if (!LANGS.includes(lang)) throw new Error(`--lang must be one of ${LANGS.join(', ')}`);
  if (!fs.existsSync(PAYLOAD)) throw new Error(`payload/ not found next to init.mjs (${PAYLOAD})`);
  const log = [];
  const dry = !!opts.dry;
  const note = (verb, rel) => log.push(`${verb.padEnd(9)} ${rel}`);

  const put = (srcAbs, rel, { overwrite }) => {
    const dest = path.join(target, rel);
    const exists = fs.existsSync(dest);
    if (exists && !overwrite) return note('kept', rel);
    if (exists && fs.readFileSync(dest).equals(fs.readFileSync(srcAbs))) return;
    note(exists ? 'updated' : 'created', rel);
    if (dry) return;
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(srcAbs, dest);
  };

  if (!dry) fs.mkdirSync(target, { recursive: true });

  // 1. Machinery: always brought up to date.
  const common = path.join(PAYLOAD, 'common');
  for (const rel of listFiles(path.join(common, 'scripts'))) put(path.join(common, 'scripts', rel), `scripts/${rel}`, { overwrite: true });
  const skillsSrc = path.join(common, '.agents/skills');
  const skillsDest = path.join(target, '.agents/skills');
  if (!dry && fs.existsSync(skillsDest)) {
    const current = new Set(fs.readdirSync(skillsSrc));
    for (const d of fs.readdirSync(skillsDest, { withFileTypes: true })) {
      // A wf-* skill that no longer ships is removed; skills with other names are the project's own.
      if (d.isDirectory() && d.name.startsWith('wf-') && !current.has(d.name)) fs.rmSync(path.join(skillsDest, d.name), { recursive: true, force: true });
    }
  }
  for (const rel of listFiles(skillsSrc)) put(path.join(skillsSrc, rel), `.agents/skills/${rel}`, { overwrite: true });

  // 2. Human-facing documents in the chosen language: never overwrite what the project already has.
  //    Templates are the exception: one the project never edited is brought up to date, and one it
  //    did edit is kept and reported. A manifest of what was installed tells the two apart.
  const langDir = path.join(PAYLOAD, lang);
  const manifestFile = path.join(target, MANIFEST_REL);
  let manifest = {};
  try {
    manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  } catch {
    // No manifest yet: a first install, or one made before manifests existed.
  }
  const before = JSON.stringify(manifest);
  for (const rel of listFiles(langDir)) {
    const src = path.join(langDir, rel);
    if (!rel.startsWith('docs/workflow/templates/')) {
      put(src, rel, { overwrite: false });
      continue;
    }
    const dest = path.join(target, rel);
    const next = digest(fs.readFileSync(src));
    if (!fs.existsSync(dest)) {
      put(src, rel, { overwrite: true });
      manifest[rel] = next;
      continue;
    }
    const current = digest(fs.readFileSync(dest));
    if (current === next) manifest[rel] = next;
    else if (opts.forceTemplates || (opts.forceTemplate || []).some((t) => rel === t || rel.endsWith(`/${t}`)) || manifest[rel] === current) {
      put(src, rel, { overwrite: true });
      manifest[rel] = next;
    } else if (manifest[rel]) {
      note('kept', `${rel} (you edited it and a newer template exists; --force-template ${path.basename(rel)} takes the new one and discards your edits)`);
    } else {
      // Installed before the manifest existed, so there is no telling whether the project edited it.
      note('kept', `${rel} (differs from the current template, and there is no record of whether you edited it; --force-template ${path.basename(rel)} takes the new one)`);
    }
  }
  const sorted = Object.fromEntries(Object.keys(manifest).sort().map((k) => [k, manifest[k]]));
  if (JSON.stringify(sorted) !== before) {
    note(fs.existsSync(manifestFile) ? 'updated' : 'created', MANIFEST_REL);
    if (!dry) {
      fs.mkdirSync(path.dirname(manifestFile), { recursive: true });
      fs.writeFileSync(manifestFile, `${JSON.stringify(sorted, null, 2)}\n`);
    }
  }
  const manual = path.join(SELF, lang === 'zh' ? 'WORKFLOW.zh.md' : 'WORKFLOW.md');
  if (fs.existsSync(manual)) put(manual, 'docs/workflow/WORKFLOW.md', { overwrite: true });

  // 3. Configuration.
  const cfgRel = 'docs/governance/workflow.config.json';
  const cfgFile = path.join(target, cfgRel);
  if (!fs.existsSync(cfgFile)) {
    const cfg = JSON.parse(fs.readFileSync(path.join(common, 'workflow.config.json'), 'utf8'));
    cfg.language = lang;
    cfg.adapters = opts.tools?.includes('all') ? ['claude', 'codex', 'opencode', 'antigravity'] : opts.tools || cfg.adapters;
    note('created', cfgRel);
    if (!dry) {
      fs.mkdirSync(path.dirname(cfgFile), { recursive: true });
      fs.writeFileSync(cfgFile, `${JSON.stringify(cfg, null, 2)}\n`);
    }
  } else {
    note('kept', cfgRel);
  }

  // 4. AGENTS.md: insert or refresh the marked block, keep everything else.
  const block = fs.readFileSync(path.join(common, 'AGENTS.workflow.md'), 'utf8').trim();
  const agentsFile = path.join(target, 'AGENTS.md');
  let agents;
  if (!fs.existsSync(agentsFile)) {
    const name = path.basename(path.resolve(target));
    agents = `# ${name}\n\n<!-- Project notes go here, above the workflow block: what this project is, who it is for, its current stage.\n     Keep the whole file under 150 lines; it is loaded into every agent session. -->\n\n${block}\n`;
    note('created', 'AGENTS.md');
  } else {
    const current = fs.readFileSync(agentsFile, 'utf8');
    const start = current.indexOf(BLOCK_START);
    const end = current.indexOf(BLOCK_END);
    if (start >= 0 && end > start) {
      agents = current.slice(0, start) + block + current.slice(end + BLOCK_END.length);
      if (agents !== current) note('updated', 'AGENTS.md (workflow block)');
    } else {
      agents = `${current.replace(/\s+$/, '')}\n\n${block}\n`;
      note('appended', 'AGENTS.md (workflow block; existing content kept)');
    }
  }
  if (!dry) fs.writeFileSync(agentsFile, agents);

  // 5. .gitignore: local bookkeeping stays out of the repository.
  const ignoreFile = path.join(target, '.gitignore');
  const ignore = fs.existsSync(ignoreFile) ? fs.readFileSync(ignoreFile, 'utf8') : '';
  if (!/^\.workflow\/?\s*$/m.test(ignore)) {
    note(ignore ? 'appended' : 'created', '.gitignore (.workflow/)');
    if (!dry) fs.writeFileSync(ignoreFile, `${ignore}${ignore && !ignore.endsWith('\n') ? '\n' : ''}\n# Workflow: local, per-checkout bookkeeping\n.workflow/\n`);
  }

  // 6. Tool adapters. A real run uses the freshly installed script; a dry run previews from the
  //    payload, because the target has no scripts yet. Either way every generated file is listed.
  const syncScript = path.join(dry ? common : target, 'scripts/workflow/sync-adapters.mjs');
  const sync = await import(pathToFileURL(syncScript).href);
  const adapters = sync.syncAdapters(target, { tools: opts.toolsGiven ? opts.tools : undefined, dry, source: dry ? common : undefined });
  for (const f of adapters.files) if (f.action !== 'unchanged') note(f.action, f.rel);
  const adapterNotes = adapters.notes;

  // 7. Pull request template, unless the project already has one somewhere GitHub looks.
  const prLocations = ['.github', '.', 'docs'];
  const hasPrTemplate =
    prLocations.some((d) => {
      const dir = path.join(target, d);
      return fs.existsSync(dir) && fs.readdirSync(dir).some((f) => /^pull_request_template(\.md)?$/i.test(f));
    });
  const prSource = path.join(langDir, 'docs/workflow/templates/pull-request.md');
  if (hasPrTemplate) note('kept', 'pull request template (the project has its own)');
  else if (fs.existsSync(prSource)) {
    note('created', '.github/pull_request_template.md');
    if (!dry) {
      fs.mkdirSync(path.join(target, '.github'), { recursive: true });
      fs.copyFileSync(prSource, path.join(target, '.github/pull_request_template.md'));
    }
  }

  // 8. Optional git hooks: commit-msg for the commit convention, pre-commit for the document checks.
  if (opts.gitHook) {
    if (dry) note('would add', 'git hooks: commit-msg, pre-commit (existing hooks are kept)');
    else {
      const hooks = await import(pathToFileURL(path.join(target, 'scripts/workflow/install-git-hooks.mjs')).href);
      log.push(...hooks.installGitHooks(target));
    }
  }

  return { log, adapterNotes };
}

/** In a repository created from this template: install in place, then remove the template's own files. */
export async function installNew(opts = {}) {
  const result = await install(SELF, opts);
  const removed = [];
  for (const rel of TEMPLATE_ONLY) {
    const abs = path.join(SELF, rel);
    if (!fs.existsSync(abs)) continue;
    removed.push(rel);
    if (!opts.dry) fs.rmSync(abs, { recursive: true, force: true });
  }
  if (!opts.dry) fs.writeFileSync(path.join(SELF, 'README.md'), `# ${path.basename(SELF)}\n`);
  return { ...result, removed };
}

/** One line saying how much an install touches, so the size is visible before anything is committed. */
export function summarize(log, dry) {
  const count = (verb) => log.filter((l) => l.startsWith(verb)).length;
  const changed = count('updated') + count('appended');
  return `${dry ? 'Would create' : 'Created'} ${count('created')} file(s), ${dry ? 'change' : 'changed'} ${changed}, kept ${count('kept')} existing.`;
}

function usage() {
  console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 20).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help || (!opts.target && !opts.isNew)) return usage();

  if (opts.isNew) {
    if (!opts.yes && !opts.dry) {
      console.log(`--new installs the workflow into this repository and then deletes the template's own files:\n  ${TEMPLATE_ONLY.join(', ')}\nRe-run with --yes to proceed, or with --dry-run to preview.`);
      return;
    }
    const r = await installNew(opts);
    for (const l of r.log) console.log(l);
    for (const rel of r.removed) console.log(`${opts.dry ? 'would remove' : 'removed'}   ${rel}`);
    for (const n of r.adapterNotes) console.log(n);
    console.log(`\n${summarize(r.log, opts.dry)}`);
    console.log(`\nNext: describe the project to your agent and run /wf-bootstrap.`);
    return;
  }

  const target = path.resolve(opts.target);
  if (target === SELF) throw new Error('--target is this template repository. Use --new to turn it into a project.');
  // A project that already has the workflow's configuration is being upgraded, not installed.
  const upgrading = fs.existsSync(path.join(target, 'docs/governance/workflow.config.json'));
  const r = await install(target, opts);
  for (const l of r.log) console.log(l);
  for (const n of r.adapterNotes) console.log(n);
  console.log(`\n${summarize(r.log, opts.dry)}`);
  if (upgrading) {
    const changed = r.log.some((l) => /^(created|updated|appended)/.test(l));
    if (!changed) console.log('\nAlready up to date. Nothing changed.');
    else {
      console.log(
        `\n${opts.dry ? 'Dry run, nothing written. ' : ''}Upgrade ${opts.dry ? 'previewed' : 'finished'}. Documents you wrote are untouched. ` +
          'Restart agent sessions in this project so they load the updated hooks and skills.',
      );
    }
    return;
  }
  const hasCode = fs.existsSync(target) && fs.readdirSync(target).some((f) => ['src', 'lib', 'app', 'package.json', 'pyproject.toml', 'go.mod', 'Cargo.toml'].includes(f));
  if (hasCode) {
    console.log(
      'Before committing, check what this project ships. If it packages every tracked file or builds an image from the repository, ' +
        'exclude scripts/workflow/, docs/workflow/ and the agent directories (.agents/, .claude/, .codex/, .opencode/) from the package and the image.',
    );
  }
  if (!opts.gitHook) {
    console.log('The commit and document checks run only from git hooks (re-run with --git-hook, or node scripts/workflow/install-git-hooks.mjs) or from CI (docs/workflow/templates/ci-example.yml).');
  }
  console.log(`\n${opts.dry ? 'Dry run, nothing written. ' : ''}Next: open the project in your agent and run ${hasCode ? '/wf-adopt' : '/wf-bootstrap'}.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
