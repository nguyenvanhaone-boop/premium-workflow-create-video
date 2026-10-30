import {readFileSync} from 'node:fs';
import {parseEnv} from 'node:util';

/**
 * Fills process.env from the project .env so `npm run ui` works without --env-file. Variables that
 * are already set (shell, Docker, --env-file) win; a missing .env is fine. Returns the keys it set.
 */
export function loadEnvFile(file, env = process.env) {
  let text;
  try { text = readFileSync(file, 'utf8'); } catch (error) { if (error.code === 'ENOENT') return []; throw error; }
  const added = [];
  for (const [key, value] of Object.entries(parseEnv(text))) {
    if (env[key] === undefined) { env[key] = value; added.push(key); }
  }
  return added;
}

loadEnvFile(new URL('../.env', import.meta.url));
