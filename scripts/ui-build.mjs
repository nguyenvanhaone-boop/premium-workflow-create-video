// Builds the Studio UI into ui-dist/ for production (Docker sets UI_PREBUILT=1 to serve it).
// Dev keeps `npm run ui`, which serves ui/ through Vite with HMR instead.
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
await build({root: path.join(root, 'ui'), configFile: false, publicDir: false, logLevel: 'warn', esbuild: {jsx: 'automatic'}, build: {outDir: path.join(root, 'ui-dist'), emptyOutDir: true}});
console.log('Built ui-dist/');
