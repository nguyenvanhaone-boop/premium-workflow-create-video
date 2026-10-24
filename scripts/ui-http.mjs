import {createReadStream} from 'node:fs';
import {stat} from 'node:fs/promises';
import path from 'node:path';
import {parseRange} from './ui-core.mjs';

export const stripAnsi = (text) => String(text).replace(/\x1b\[[0-9;]*[a-zA-Z]/g, '');

export const json = (res, status, data) => {res.writeHead(status, {'content-type':'application/json; charset=utf-8','cache-control':'no-store'});res.end(JSON.stringify(data));};

export const body = async (req, limit = 256000) => {
  let content = '';
  for await (const chunk of req) {content += chunk; if (Buffer.byteLength(content) > limit) throw new Error('Payload quá lớn.');}
  return JSON.parse(content || '{}');
};

export async function stream(req,res,file) {
  const info=await stat(file);
  const mime={'.mp3':'audio/mpeg','.mp4':'video/mp4','.png':'image/png','.srt':'text/plain; charset=utf-8','.md':'text/plain; charset=utf-8'};
  res.setHeader('content-type',mime[path.extname(file)]);res.setHeader('accept-ranges','bytes');
  let range;
  try{range=parseRange(req.headers.range,info.size);}catch{res.writeHead(416,{'content-range':`bytes */${info.size}`});return res.end();}
  if(range){res.writeHead(206,{'content-range':`bytes ${range.start}-${range.end}/${info.size}`,'content-length':range.end-range.start+1});}
  else res.setHeader('content-length',info.size);
  if(req.method==='HEAD')return res.end();
  const source=createReadStream(file,range || {});source.on('error',()=>res.destroy());res.on('close',()=>source.destroy());source.pipe(res);
}
