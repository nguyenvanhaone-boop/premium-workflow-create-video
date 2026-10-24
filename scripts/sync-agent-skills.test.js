import {describe, expect, it} from 'vitest';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {kiroSkill, plannedFiles} from './sync-agent-skills.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));

describe('agent skill wrappers', () => {
  it('match docs/agent-commands.json (run npm run skills:sync if this fails)', async () => {
    const stale = [];
    for (const [relative, content] of await plannedFiles(root)) {
      if (await readFile(path.join(root, relative), 'utf8').catch(() => null) !== content) stale.push(relative);
    }
    expect(stale).toEqual([]);
  });

  it('renders Kiro frontmatter with optional tags', () => {
    expect(kiroSkill({name: 'x', description: 'd'}, '# /x\n')).toBe('---\nname: x\ndescription: d\n---\n\n# /x\n');
    expect(kiroSkill({name: 'x', description: 'd', tags: 'a, b'}, 'B')).toContain('metadata:\n  tags: a, b\n---');
  });
});
