import {spawn} from 'node:child_process';
import {copyFile, mkdir, readdir, readFile, stat, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {assertSlug, inside, saveMotion, revisionOf, sourceIsActive, editableFields} from './ui-core.mjs';
import {body, json, stream, stripAnsi} from './ui-http.mjs';

export const jobView = ({child,...job}) => job;

/** Project browsing, motion edits and local render/verify jobs (routes under /api/projects). */
export function createProjects({root, state, validators}) {
  async function specData(slug) {
    assertSlug(slug);
    const dir = await inside(path.join(root,'videos'),path.join(root,'videos',slug));
    const raw = await readFile(await inside(dir,path.join(dir,'spec.json')),'utf8');
    return {dir, spec:JSON.parse(raw), revision:revisionOf(raw)};
  }
  async function mediaFiles(slug, dir) {
    const files = [];
    for (const folder of ['output','ui-output']) {
      const base = path.join(dir,folder);
      for (const entry of await readdir(base,{withFileTypes:true}).catch(()=>[])) {
        if (!entry.isFile() || !/\.(mp4|png|srt|md)$/.test(entry.name)) continue;
        const file = await inside(dir,path.join(base,entry.name));
        const info = await stat(file);
        // In-progress renders have no manifest and must never replace a complete export.
        const manifest = await readFile(file+'.json','utf8').then(JSON.parse).catch(()=>null);
        if (folder === 'ui-output' && !manifest) continue;
        files.push({name:entry.name, url:`/api/projects/${slug}/media/${folder}/${encodeURIComponent(entry.name)}`, type:path.extname(file).slice(1), modified:info.mtimeMs, revision:manifest?.revision ?? null});
      }
    }
    return files.sort((a,b)=>b.modified-a.modified);
  }
  async function summary(slug) {
    const {spec,dir} = await specData(slug);
    const files = await mediaFiles(slug,dir);
    const scenes = spec.scenes || [];
    return {slug,title:spec.video?.title || spec.title || spec.coreIdea || slug,templateId:spec.templateId || 'custom',fps:spec.fps || 30,width:spec.output?.width || spec.width || (String(spec.templateId).startsWith('news/') ? 1080 : 1920),height:spec.output?.height || spec.height || (String(spec.templateId).startsWith('news/') ? 1920 : 1080),totalFrames:spec.totalFrames || 0,output:spec.output || null,sceneCount:scenes.length,hasMotion:Boolean(spec.motion?.beats?.length),motionBeats:spec.motion?.beats?.length || 0,hasPreview:files.some(f=>f.type==='mp4'),previewUrl:files.find(f=>f.type==='mp4')?.url || null,modifiedAt:files[0]?.modified || null,renderEnabled:await sourceIsActive(root,slug)};
  }
  async function detail(slug) {
    const {dir,spec,revision} = await specData(slug);
    const files = await mediaFiles(slug,dir);
    const preview = files.find(f=>f.type==='mp4');
    const timeline = await readFile(path.join(root,'public',slug,'timeline.json'),'utf8').then(JSON.parse).catch(()=>null);
    return {...await summary(slug),spec,revision,files,previewUrl:preview?.url || null,previewRevision:preview?.revision || null,timeline,editable:Object.fromEntries((spec.motion?.beats || []).map(b=>[b.id,editableFields(b)]))};
  }
  async function authorized(slug) {
    if (!await sourceIsActive(root,slug)) throw new Error('Project này chỉ xem: source hiện tại không thuộc project đã chọn.');
  }
  async function exclusive(action) {
    if (state.busy()) throw Object.assign(new Error('Đang chạy một tác vụ khác. Chờ hoàn tất trước khi lưu hoặc render.'),{status:409});
    state.locked = true;
    try {return await action();} finally {state.locked = false;}
  }

  function run(args, job) {
    return new Promise((resolve,reject)=>{
      const child = spawn(process.execPath,args,{cwd:root,env:process.env});
      job.child = child;
      const log = chunk => {job.log.push(stripAnsi(chunk));if(job.log.length>120)job.log.shift();};
      child.stdout.on('data',log);child.stderr.on('data',log);
      child.once('error',reject);
      child.once('close',code=>code===0 ? resolve() : reject(new Error(`Tiến trình kết thúc với mã ${code}.`)));
    });
  }

  async function startJob(slug, type, payload) {
    await authorized(slug);
    if (state.busy()) throw Object.assign(new Error('Đang có tác vụ chạy.'),{status:409});
    const {spec,revision,dir} = await specData(slug);
    if(payload.revision!==revision)throw Object.assign(new Error('Spec đã thay đổi. Tải lại trước khi chạy.'),{status:409});
    if(type==='still' && (!Number.isInteger(payload.frame)||payload.frame<0||payload.frame>=spec.totalFrames))throw new Error('Frame preview không hợp lệ.');
    // Recheck after filesystem awaits so concurrent requests cannot both start.
    if(state.busy())throw Object.assign(new Error('Đang có tác vụ chạy.'),{status:409});
    state.locked=true;
    const job={id:randomUUID(),slug,type,status:'running',startedAt:new Date().toISOString(),log:[]};
    state.jobs.unshift(job);if(state.jobs.length>30)state.jobs.pop();
    void (async()=>{
      try {
        if(type==='resolve') {
          await copyFile(path.join(dir,'spec.json'),path.join(dir,'ui-backups',`spec-before-resolve-${job.id}.json`)).catch(async () => {
            await mkdir(path.join(dir,'ui-backups'),{recursive:true});
            await copyFile(path.join(dir,'spec.json'),path.join(dir,'ui-backups',`spec-before-resolve-${job.id}.json`));
          });
          await run(['scripts/motion-tools.mjs','resolve',slug],job);
          job.status='passed';
          return;
        }
        await run(['scripts/verify-motion.mjs',slug],job);
        if(type!=='verify') {
          const folder=path.join(dir,'ui-output');await mkdir(folder,{recursive:true});await inside(dir,folder);
          const output=path.join(folder,`${type}-${job.id}.${type==='still'?'png':'mp4'}`);
          const args=['node_modules/@remotion/cli/remotion-cli.js',type==='still'?'still':'render','src/Root.tsx','Video',output];
          args.push(...(type==='still' ? [`--frame=${payload.frame}`] : ['--codec=h264','--audio-codec=aac']));
          await run(args,job);
          if(type==='render')await run(['scripts/verify-motion.mjs',slug,output],job);
          if((await specData(slug)).revision!==revision)throw new Error('Spec thay đổi trong lúc render; output chưa được công nhận.');
          await writeFile(output+'.json',JSON.stringify({revision,type,frame:payload.frame,createdAt:new Date().toISOString()}));
          job.outputUrl=`/api/projects/${slug}/media/ui-output/${path.basename(output)}`;
        }
        job.status='passed';
      }catch(error){job.status='failed';job.log.push(error.message);}finally{delete job.child;job.finishedAt=new Date().toISOString();state.locked=false;}
    })();
    return jobView(job);
  }

  /** Handles every remaining /api/* path; unknown paths get a 404. */
  async function handle(req,res,url) {
    if(url.pathname==='/api/projects' && req.method==='GET'){
      const projects=[];
      for(const entry of await readdir(path.join(root,'videos'),{withFileTypes:true}))if(entry.isDirectory())try{projects.push(await summary(entry.name));}catch{}
      projects.sort((a,b)=>Number(b.renderEnabled)-Number(a.renderEnabled));return json(res,200,{projects});
    }
    const parts=url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
    if(parts[1]!=='projects'||!parts[2])return json(res,404,{error:'Not found'});
    const slug=parts[2];assertSlug(slug);
    if(parts.length===3 && req.method==='GET')return json(res,200,await detail(slug));
    if(parts[3]==='jobs' && req.method==='GET')return json(res,200,{jobs:state.jobs.filter(j=>j.slug===slug).map(jobView)});
    if(parts[3]==='media' && ['GET','HEAD'].includes(req.method)){
      const {dir}=await specData(slug);
      if(parts.length!==6||!['output','ui-output'].includes(parts[4])||path.basename(parts[5])!==parts[5])throw new Error('Invalid media path');
      const files=await mediaFiles(slug,dir);
      if(!files.some(f=>f.url===url.pathname))return json(res,404,{error:'File chưa hoàn tất hoặc không tồn tại.'});
      return stream(req,res,await inside(dir,path.join(dir,parts[4],parts[5])));
    }
    if(req.method==='PUT' && parts.length===3){
      const data=await body(req);await authorized(slug);
      await exclusive(()=>saveMotion({root,slug,revision:data.revision,motion:data.motion,validators}));
      return json(res,200,await detail(slug));
    }
    if(req.method==='POST' && ['resolve','verify','still','render'].includes(parts[3]) && parts.length===4)return json(res,202,{job:await startJob(slug,parts[3],await body(req))});
    return json(res,404,{error:'Not found'});

  }

  return {handle, specData};
}
