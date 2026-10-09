import {build} from 'esbuild';
import {readFile, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url));
const [command, slug] = process.argv.slice(2);
if (command !== 'resolve' || !slug || !/^[a-zA-Z0-9_-]+$/.test(slug)) {
  console.error('Usage: node scripts/motion-tools.mjs resolve <slug>');
  process.exit(1);
}
try {
  const bundled = await build({entryPoints:[path.join(root,'src/motion/cues.ts')], bundle:true, write:false, platform:'node', format:'esm', logLevel:'silent'});
  const {resolveMotionCues} = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`);
  const file = path.join(root,'videos',slug,'spec.json');
  const spec = JSON.parse(await readFile(file,'utf8'));
  const timeline = JSON.parse(await readFile(path.join(root,'public',slug,'timeline.json'),'utf8'));
  const motion = resolveMotionCues(spec.motion, timeline, spec.scenes, spec.fps ?? 30);
  await writeFile(file, JSON.stringify({...spec,motion},null,2)+'\n');
  console.log(`Resolved ${motion.beats.length} motion beats: ${slug}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
