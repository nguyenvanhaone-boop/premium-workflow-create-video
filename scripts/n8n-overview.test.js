import {describe, expect, it} from 'vitest';
import {readFile} from 'node:fs/promises';
import {workflows} from './n8n-workflows.test-helper.js';

const overview = JSON.parse(await readFile(new URL('../n8n/motion-agent-overview.json', import.meta.url), 'utf8'));
const steps = overview.nodes.filter((n) => n.type !== 'n8n-nodes-base.stickyNote');

describe('n8n overview (view only)', () => {
  it('can never run or answer a real webhook', () => {
    expect(overview.active).toBe(false);
    const trigger = steps.find((n) => n.type === 'n8n-nodes-base.webhook');
    expect(trigger.disabled).toBe(true);
    expect(trigger.parameters.path).not.toBe('motion-agent-generate');
    const realIds = new Set(workflows.flatMap((w) => w.nodes).map((n) => n.webhookId).filter(Boolean));
    for (const n of steps.filter((s) => s.webhookId)) expect(realIds.has(n.webhookId), n.name).toBe(false);
  });

  it('shows every step of every sub-workflow once, with valid links', () => {
    const names = new Set(overview.nodes.map((n) => n.name));
    expect(names.size).toBe(overview.nodes.length);
    for (const [from, types] of Object.entries(overview.connections)) {
      expect(names.has(from), from).toBe(true);
      for (const edge of Object.values(types).flat(2)) expect(names.has(edge.node), `${from} → ${edge.node}`).toBe(true);
    }
    const subSteps = workflows.filter((w) => w.id !== 'motionAgentPipeline')
      .flatMap((w) => w.nodes.filter((n) => n.type !== 'n8n-nodes-base.stickyNote' && !['Start', 'Return'].includes(n.name)));
    expect(steps.length).toBe(subSteps.length + 3); // plus the webhook and the two gates of 00
  });
});
