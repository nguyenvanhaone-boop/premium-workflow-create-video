import {createServer} from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createServer as createViteServer} from 'vite';
import {loadValidators} from './ui-core.mjs';
import {openJobStore} from './ui-job-store.mjs';
import {loadTemplates} from './ui-generation.mjs';
import {json} from './ui-http.mjs';
import {createApi} from './ui-api.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
let port = Number(process.env.UI_PORT || 4174);
// Docker: bind to 0.0.0.0 and accept the service name n8n calls back on (e.g. UI_ALLOWED_HOSTS=ui:4174).
const host = process.env.UI_HOST || '127.0.0.1';
const extraHosts = (process.env.UI_ALLOWED_HOSTS || '').split(',').map(item => item.trim()).filter(Boolean);
const n8nPort = Number(process.env.MOTION_N8N_PORT || 5689);
const defaultWebhook = process.env.N8N_WEBHOOK_URL || process.env.MOTION_N8N_WEBHOOK_URL || `http://127.0.0.1:${n8nPort}/webhook/motion-agent-generate`;
const {api, shutdown} = createApi({
  root,
  templates: await loadTemplates(root),
  validators: await loadValidators(root),
  generationStore: await openJobStore(path.join(root, 'n8n', 'data', 'motion-desk-jobs.json')),
  getPort: () => port,
  n8nPort,
  n8nInternalUrl: process.env.N8N_INTERNAL_URL,
  defaultWebhook,
});
const uiRoot=path.join(root,'ui');
const vite=await createViteServer({root:uiRoot,configFile:false,server:{middlewareMode:true,fs:{strict:true,allow:[uiRoot,path.join(root,'node_modules')],deny:['**/.env*','**/videos/**','**/public/**','**/scripts/**']}},appType:'spa',esbuild:{jsx:'automatic'}});
const server=createServer(async(req,res)=>{
  res.setHeader('x-content-type-options','nosniff');
  const allowed=new Set([`127.0.0.1:${port}`,`localhost:${port}`,...extraHosts]);
  if(!allowed.has(req.headers.host)|| (req.headers.origin && ![...allowed].some(host=>req.headers.origin===`http://${host}`)))return json(res,403,{error:'Chỉ chấp nhận truy cập local cùng origin.'});
  try{
    const url=new URL(req.url,'http://127.0.0.1');
    if(url.pathname.startsWith('/api/'))return await api(req,res,url);
    vite.middlewares(req,res,()=>{res.statusCode=404;res.end();});
  }catch(error){json(res,error.status || 400,{error:error.message});}
});
async function listen(){
  while(true){
    try{await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,host,()=>{server.removeListener('error',reject);resolve();});});break;}
    catch(error){if(error.code!=='EADDRINUSE'||process.env.UI_PORT)throw error;port++;}
  }
  console.log(`Kinora Studio: http://127.0.0.1:${port}`);
}
await listen();
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{
  server.close();void Promise.all([vite.close(), shutdown()]).finally(()=>process.exit(0));
});
