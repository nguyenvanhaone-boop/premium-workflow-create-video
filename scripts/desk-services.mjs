import {spawn} from 'node:child_process';
import {open, mkdir, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const dir = path.join(root, 'n8n/data');
const uiPort = process.env.UI_PORT || '4182';
const n8nPort = process.env.MOTION_N8N_PORT || '5689';
const services = [
  {name: 'motion-desk', url: `http://127.0.0.1:${uiPort}/api/health`, command: process.execPath, args: [path.join(root, 'scripts/ui-server.mjs')]},
  {name: 'n8n', url: `http://127.0.0.1:${n8nPort}/healthz/readiness`, command: 'sh', args: [path.join(root, 'scripts/start-n8n.sh')]},
];
async function healthy(service) {
  try {
    const response = await fetch(service.url, {signal: AbortSignal.timeout(1000)});
    if (!response.ok) return false;
    const data = await response.json();
    return service.name === 'motion-desk' ? data.service === 'motion-desk' && data.root === root : data.status === 'ok';
  } catch {return false;}
}
await mkdir(dir, {recursive: true});
for (const service of services) {
  let ready = await healthy(service);
  if (!ready && process.argv[2] === 'start') {
    const log = await open(path.join(dir, `${service.name}.log`), 'a', 0o600);
    const child = spawn(service.command, service.args, {
      cwd: root, env: {...process.env, UI_PORT: uiPort}, detached: true,
      stdio: ['ignore', log.fd, log.fd],
    });
    await new Promise((resolve, reject) => {child.once('spawn', resolve); child.once('error', reject);});
    child.unref();
    await log.close();
    if (service.name === 'motion-desk') await writeFile(path.join(dir, 'motion-desk.pid'), String(child.pid));
    for (let attempt = 0; attempt < 60 && !ready; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 500));
      ready = await healthy(service);
    }
  }
  console.log(`${service.name}: ${ready ? 'online' : 'offline'} (${service.url})`);
  if (!ready) {console.error(`See n8n/data/${service.name}.log`);process.exitCode = 1;}
}
