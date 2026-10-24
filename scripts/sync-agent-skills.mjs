// Generates the per-agent slash-command wrappers and shared skill copies from
// docs/ (the single source of truth):
//   docs/agent-commands.json          → .claude/commands/*.md, .cursor/rules/*.mdc, .kiro/skills/*/SKILL.md
//   docs/<shared skill>/              → .cursor/skills/<skill>/, .kiro/skills/<skill>/
// Usage: node scripts/sync-agent-skills.mjs          write files
//        node scripts/sync-agent-skills.mjs --check  exit 1 if anything is out of date
import {mkdir, readFile, readdir, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const check = process.argv.includes('--check');

export function kiroSkill({name, description, tags}, body) {
  const meta = tags ? `metadata:\n  tags: ${tags}\n` : '';
  return `---\nname: ${name}\ndescription: ${description}\n${meta}---\n\n${body}`;
}

async function listFiles(dir, base = dir) {
  const out = [];
  for (const entry of await readdir(dir, {withFileTypes: true})) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await listFiles(full, base));
    else if (entry.isFile()) out.push(path.relative(base, full));
  }
  return out.sort();
}

export async function plannedFiles(rootDir = root) {
  const manifest = JSON.parse(await readFile(path.join(rootDir, 'docs/agent-commands.json'), 'utf8'));
  const files = new Map();
  for (const {command, body, kiro} of manifest.commands) {
    files.set(`.claude/commands/${command}.md`, body);
    files.set(`.cursor/rules/${command}.mdc`, body);
    if (kiro) files.set(`.kiro/skills/${kiro.name}/SKILL.md`, kiroSkill(kiro, body));
  }
  for (const skill of manifest.sharedSkills || []) {
    const source = path.join(rootDir, 'docs', skill);
    for (const file of await listFiles(source)) {
      const content = await readFile(path.join(source, file), 'utf8');
      for (const target of ['.cursor/skills', '.kiro/skills']) files.set(`${target}/${skill}/${file}`, content);
    }
  }
  return files;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const stale = [];
  for (const [relative, content] of await plannedFiles()) {
    const file = path.join(root, relative);
    const current = await readFile(file, 'utf8').catch(() => null);
    if (current === content) continue;
    stale.push(relative);
    if (!check) {
      await mkdir(path.dirname(file), {recursive: true});
      await writeFile(file, content);
    }
  }
  if (check && stale.length) {
    console.error(`Agent skill files are out of date (run npm run skills:sync):\n  ${stale.join('\n  ')}`);
    process.exit(1);
  }
  console.log(stale.length ? `${check ? 'Out of date' : 'Updated'}: ${stale.length} file(s)` : 'Agent skill files are up to date.');
}
