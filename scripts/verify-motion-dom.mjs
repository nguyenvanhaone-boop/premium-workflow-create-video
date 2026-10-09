import {bundle} from '@remotion/bundler';
import {selectComposition,renderStill,openBrowser} from '@remotion/renderer';
import {mkdtemp,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const [entryArg='videos/2026-10-01-bresenham-explained/motion-qa/Root.tsx', samplesArg='videos/2026-10-01-bresenham-explained/motion-qa/samples.json']=process.argv.slice(2);
const {readFile}=await import('node:fs/promises');
const samples=JSON.parse(await readFile(path.resolve(root,samplesArg),'utf8'));
const output=await mkdtemp(path.join(tmpdir(),'motion-dom-qa-'));
const url=await bundle({entryPoint:path.resolve(root,entryArg),publicDir:path.join(root,'public')});
const browser=await openBrowser('chrome');const results=[];
try{
 for(const [id,frames] of samples){
  const composition=await selectComposition({serveUrl:url,id,puppeteerInstance:browser});
  for(const frame of frames){
   let record;
   await renderStill({serveUrl:url,composition,puppeteerInstance:browser,frame,output:path.join(output,`${id}-${frame}.png`),onBrowserLog:log=>{if(log.text.startsWith('MOTION_DOM_QA '))record=JSON.parse(log.text.slice(14));}});
   if(!record||record.checked===0)throw new Error(`DOM probe missing: ${id}/${frame}`);
   results.push({id,...record});
  }
 }
 await writeFile(path.join(output,'report.json'),JSON.stringify(results,null,2));
 const issues=results.flatMap(row=>row.issues.map(issue=>`${row.id}/${row.frame}: ${issue}`));
 console.log(JSON.stringify({frames:results.length,issues,output},null,2));
 if(issues.length)process.exitCode=1;
}finally{await browser.close({silent:true});}
