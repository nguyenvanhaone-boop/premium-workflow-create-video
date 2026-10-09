import {build} from 'esbuild';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const [slug, media] = process.argv.slice(2);
if(!slug||!/^[a-zA-Z0-9_-]+$/.test(slug)){console.error('Usage: node scripts/verify-motion.mjs <slug> [rendered.mp4]');process.exit(1);}
try{
 const bundle=await build({entryPoints:[path.join(root,'src/motion/qa.ts')],bundle:true,write:false,platform:'node',format:'esm',logLevel:'silent'});
 const {validateMotionVideo}=await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);
 const spec=JSON.parse(await readFile(path.join(root,'videos',slug,'spec.json'),'utf8'));
 const timeline=JSON.parse(await readFile(path.join(root,'public',slug,'timeline.json'),'utf8'));
 const result=validateMotionVideo(spec,timeline);
 const narration=path.join(root,'public',slug,'voice.mp3');
 const probe=file=>JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',file],{encoding:'utf8'}));
 const voice=probe(narration);
 if(!voice.streams.some(s=>s.codec_type==='audio'))throw new Error('Narration has no audio stream');
 if(Number(voice.format.duration)>spec.totalFrames/spec.fps+0.1)throw new Error('Narration exceeds video duration');
 if(media){
  const info=probe(path.resolve(media));const video=info.streams.find(s=>s.codec_type==='video'),audio=info.streams.find(s=>s.codec_type==='audio');
  const rate=video?.r_frame_rate?.split('/').map(Number);
  if(video?.codec_name!=='h264'||audio?.codec_name!=='aac')throw new Error('Expected H.264 video and embedded AAC audio');
  if(video.width!==spec.width||video.height!==spec.height||Number(video.nb_frames)!==spec.totalFrames||!rate||rate[0]/rate[1]!==spec.fps)throw new Error('Rendered geometry/frame count/fps mismatch');
  if(Math.abs(Number(info.format.duration)-spec.totalFrames/spec.fps)>0.15)throw new Error('Rendered duration mismatch');
 }
 console.log(JSON.stringify({status:'passed',slug,...result,media:media??'not checked'},null,2));
}catch(error){console.error(`Motion QA failed: ${error.message}`);process.exitCode=1;}
