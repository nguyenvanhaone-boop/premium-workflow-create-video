// Must stay the first import: the modules below read process.env.
import './ui-env.mjs';
import {createServer} from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createServer as createViteServer} from 'vite';
import {loadValidators} from './ui-core.mjs';
import {openJobStore} from './ui-job-store.mjs';
import {openDatabase} from './ui-db.mjs';
import {loadTemplates} from './ui-generation.mjs';
import {json} from './ui-http.mjs';
import {createApi} from './ui-api.mjs';
import {createAuth, openUserStore} from './ui-auth.mjs';
import {createStatic} from './ui-static.mjs';
import {createAiProxy, createKeyedFetch, createKeysApi, openKeyStore, syncEnv} from './ui-keys.mjs';
import {DEFAULT_CHAT_MODEL, createChatBridge} from './ui-chat-bridge.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
let port = Number(process.env.UI_PORT || 4174);
// Docker: bind to 0.0.0.0 and accept the service name n8n calls back on (e.g. UI_ALLOWED_HOSTS=ui:4174).
const host = process.env.UI_HOST || '127.0.0.1';
const extraHosts = (process.env.UI_ALLOWED_HOSTS || '').split(',').map(item => item.trim()).filter(Boolean);
// Public domains behind an HTTPS proxy (e.g. UI_PUBLIC_HOSTS=kinora.example.com): every API call there needs a Kinora login.
// Loopback and the Docker service name stay trusted so n8n callbacks and SSH tunnels keep working.
const publicHosts = (process.env.UI_PUBLIC_HOSTS || '').split(',').map(item => item.trim()).filter(Boolean);
// Docker sets DATABASE_URL (Postgres); `npm run ui` without it keeps the JSON files in n8n/data.
const db = await openDatabase();
if (db) console.log('Kinora lưu lượt chạy và tài khoản trong Postgres.');
const auth = createAuth({store: await openUserStore(path.join(root, 'n8n', 'data', 'kinora-users.json'), {db})});
const n8nPort = Number(process.env.MOTION_N8N_PORT || 5689);
const defaultWebhook = process.env.N8N_WEBHOOK_URL || process.env.MOTION_N8N_WEBHOOK_URL || `http://127.0.0.1:${n8nPort}/webhook/motion-agent-generate`;
const webhookSecret = process.env.KINORA_WEBHOOK_SECRET?.trim();
if (!webhookSecret) throw new Error('Missing KINORA_WEBHOOK_SECRET. Copy .env.example to .env and set a shared secret.');
// AI keys added in Studio (Khoá API). Every provider call from this server, and n8n's through /api/ai/,
// is signed with them and moves to the next key when one runs out of quota; .env keys are tried last.
const keyStore = await openKeyStore(path.join(root, 'n8n', 'data', 'kinora-keys.json'), {secret: webhookSecret});
const envKeys = syncEnv(keyStore);
const directFetch = globalThis.fetch;
globalThis.fetch = createKeyedFetch(keyStore, directFetch);
const aiProxy = createAiProxy(globalThis.fetch, {bridge: createChatBridge({store: keyStore, keyedFetch: globalThis.fetch, log: (line) => console.log(`[chat] ${line}`)})});
const keysApi = createKeysApi({store: keyStore, env: process.env, fetchImpl: directFetch, onChange: () => syncEnv(keyStore, process.env, envKeys)});
const {api, shutdown} = createApi({
  root,
  templates: await loadTemplates(root),
  validators: await loadValidators(root),
  generationStore: await openJobStore(path.join(root, 'n8n', 'data', 'motion-desk-jobs.json'), {db}),
  getPort: () => port,
  n8nPort,
  n8nInternalUrl: process.env.N8N_INTERNAL_URL,
  defaultWebhook,
  webhookSecret,
  db,
  aiNote: () => {
    const {chat, chatModel} = keyStore.settings();
    return chat === 'openai' && (keyStore.has('openai') || process.env.OPENAI_API_KEY?.trim()) ? `Agent viết kịch bản: OpenAI ${chatModel || DEFAULT_CHAT_MODEL} (lỗi thì dùng Gemini)` : '';
  },
});
const uiRoot=path.join(root,'ui');
// UI_PREBUILT=1 (Docker) serves ui-dist/ from scripts/ui-build.mjs: one gzipped bundle instead of
// hundreds of dev modules, which matters over slow links. Otherwise Vite serves ui/ with HMR.
const serveStatic=process.env.UI_PREBUILT==='1'?createStatic({dist:path.join(root,'ui-dist'),uiRoot}):null;
const vite=serveStatic?null:await createViteServer({root:uiRoot,configFile:false,server:{middlewareMode:true,allowedHosts:[...extraHosts,...publicHosts].map(item=>item.split(':')[0]),fs:{strict:true,allow:[uiRoot,path.join(root,'node_modules')],deny:['**/.env*','**/videos/**','**/public/**','**/scripts/**']}},appType:'spa',esbuild:{jsx:'automatic'}});
const server=createServer(async(req,res)=>{
  res.setHeader('x-content-type-options','nosniff');
  // No page may frame Studio (clickjacking), and links out never carry the job URL.
  res.setHeader('x-frame-options','DENY');
  res.setHeader('content-security-policy',"frame-ancestors 'none'");
  res.setHeader('referrer-policy','same-origin');
  if(publicHosts.includes(req.headers.host)&&req.headers['x-forwarded-proto']==='https')res.setHeader('strict-transport-security','max-age=31536000');
  const allowed=new Set([`127.0.0.1:${port}`,`localhost:${port}`,...extraHosts,...publicHosts]);
  if(!allowed.has(req.headers.host)|| (req.headers.origin && ![...allowed].some(host=>[`http://${host}`,`https://${host}`].includes(req.headers.origin))))return json(res,403,{error:'Chỉ chấp nhận truy cập local cùng origin.'});
  try{
    const url=new URL(req.url,'http://127.0.0.1');
    const local=!publicHosts.includes(req.headers.host);
    if(url.pathname.startsWith('/api/auth/'))return await auth.handle(req,res,url,{local});
    // The n8n Error Workflow has no job token, so its callback is only accepted from loopback or the Docker network.
    if(!local && url.pathname==='/api/n8n/execution-failed')return json(res,403,{error:'Chỉ n8n nội bộ được gọi endpoint này.'});
    // n8n's Gemini and Groq calls, signed here with the Studio keys: never from outside.
    if(url.pathname.startsWith('/api/ai/'))return local?await aiProxy(req,res,url):json(res,403,{error:'Chỉ n8n nội bộ được gọi endpoint này.'});
    if(url.pathname.startsWith('/api/keys')){
      if(!local && !(req.user=await auth.guard(req,res,url)))return;
      return await keysApi(req,res,url,req.user);
    }
    if(url.pathname.startsWith('/api/')){
      if(!local && !(req.user=await auth.guard(req,res,url)))return;
      return await api(req,res,url);
    }
    if(serveStatic)return await serveStatic(req,res,url);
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
  server.close();void Promise.all([vite?.close(), shutdown(), keyStore.flush()]).finally(()=>process.exit(0));
});
