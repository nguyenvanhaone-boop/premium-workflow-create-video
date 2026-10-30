// Loads every generated n8n workflow (orchestrator, error handler, sub-workflows) for the tests.
import {readdir, readFile} from 'node:fs/promises';

const dir = new URL('../n8n/', import.meta.url);
const files = ['motion-agent-workflow.json', 'motion-agent-error-workflow.json',
  ...(await readdir(new URL('subworkflows/', dir))).filter((f) => f.endsWith('.json')).map((f) => `subworkflows/${f}`)];
export const workflows = await Promise.all(files.map(async (file) => JSON.parse(await readFile(new URL(file, dir), 'utf8'))));
export const byId = Object.fromEntries(workflows.map((w) => [w.id, w]));
/** Node names repeat across workflows (Start, Return, models); look nodes up inside one workflow. */
export const nodesOf = (id) => Object.fromEntries(byId[id].nodes.map((node) => [node.name, node]));
export const allNodes = workflows.flatMap((w) => w.nodes);
