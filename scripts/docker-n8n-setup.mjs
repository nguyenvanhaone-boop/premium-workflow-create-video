// One-shot step for docker-compose.yml: builds the workflows for the Docker
// network and writes the files the n8n-import service loads into n8n.
//   /import/credentials.json   the credentials the workflows expect, from .env (Gemini, Groq,
//                              webhook secret, and "Kinora Postgres" for the pipeline_events log)
//   /import/*.json             workflows, with the error handler pointed at KINORA_UI_URL
//   /import/import.sh          run inside the n8n image; deletes credentials.json when done
import {spawnSync} from 'node:child_process';
import {chmod, copyFile, mkdir, readdir, readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {kinoraPostgresCredential} from './ui-db.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const out = process.env.N8N_IMPORT_DIR || '/import';
const gemini = process.env.GEMINI_API_KEY?.trim();
const groq = process.env.GROQ_API_KEY?.trim();
const webhookSecret = process.env.KINORA_WEBHOOK_SECRET?.trim();
const missing = [!gemini && 'GEMINI_API_KEY', !groq && 'GROQ_API_KEY', !webhookSecret && 'KINORA_WEBHOOK_SECRET'].filter(Boolean);
if (missing.length) {
  console.error(`Missing ${missing.join(', ')} in .env. Copy .env.example to .env and fill them in.`);
  process.exit(1);
}

const uiUrl = (process.env.KINORA_UI_URL || 'http://ui:4174').replace(/\/$/, '');

function n8nCredentials(geminiKey, groqKey, secret) {
  return [
    // The AI nodes reach Gemini through Kinora's /api/ai/gemini, which uses the keys added in Studio
    // (Khoá API) first and this .env key last, switching key when one runs out of quota.
    {id: 'motionGeminiPalm', name: 'Gemini (Motion Agent)', type: 'googlePalmApi', data: {host: `${uiUrl}/api/ai/gemini`, apiKey: geminiKey}},
    {id: 'motionGeminiHeader', name: 'Gemini API key header', type: 'httpHeaderAuth', data: {name: 'x-goog-api-key', value: geminiKey}},
    {id: 'motionGroqHeader', name: 'Groq API key header', type: 'httpHeaderAuth', data: {name: 'Authorization', value: `Bearer ${groqKey}`}},
    {id: 'motionWebhookAuth', name: 'Motion webhook secret', type: 'httpHeaderAuth', data: {name: 'x-kinora-webhook-secret', value: secret}},
    kinoraPostgresCredential(),
  ];
}

const build = spawnSync(process.execPath, [path.join(root, 'n8n/build-motion-agent.mjs')], {
  stdio: 'inherit', env: {...process.env, KINORA_UI_URL: process.env.KINORA_UI_URL || 'http://ui:4174'},
});
if (build.status !== 0) process.exit(build.status || 1);

await mkdir(out, {recursive: true});
// The n8n image runs as user "node"; it must be able to delete the credentials file.
await chmod(out, 0o777);
// Sub-workflows first, then the orchestrator that calls them; each is published (n8n 2.x calls the published version).
const files = [...(await readdir(path.join(root, 'n8n/subworkflows'))).filter((f) => f.endsWith('.json')).sort().map((f) => `subworkflows/${f}`),
  'motion-agent-error-workflow.json', 'motion-agent-workflow.json'];
const workflows = [];
for (const file of files) {
  const name = path.basename(file);
  await copyFile(path.join(root, 'n8n', file), path.join(out, name));
  workflows.push({name, id: JSON.parse(await readFile(path.join(root, 'n8n', file), 'utf8')).id});
}
// The overview is a view-only map with no trigger: imported, never published.
await copyFile(path.join(root, 'n8n', 'motion-agent-overview.json'), path.join(out, 'motion-agent-overview.json'));
await writeFile(path.join(out, 'credentials.json'), JSON.stringify(n8nCredentials(gemini, groq, webhookSecret), null, 2), {mode: 0o644});
await writeFile(path.join(out, 'import.sh'), `set -eu
n8n import:credentials --input=/import/credentials.json
rm -f /import/credentials.json
${workflows.map(({name, id}) => `n8n import:workflow --input=/import/${name}\nn8n publish:workflow --id=${id}`).join('\n')}
n8n import:workflow --input=/import/motion-agent-overview.json
`, {mode: 0o644});
console.log(`n8n import files written to ${out}`);
