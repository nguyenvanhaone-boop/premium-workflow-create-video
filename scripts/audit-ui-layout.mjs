// Layout regression audit for the Kinora Studio: renders every Studio state (mocked jobs)
// at three viewports and fails when blocks overlap or the page scrolls sideways.
//   npm run ui   (in another terminal)  →  npm run audit:ui
import {chromium} from 'playwright';
import {fileURLToPath} from 'node:url';
const ROOT = fileURLToPath(new URL('../', import.meta.url));
import {readFileSync} from 'node:fs';
const out = ROOT + '.impeccable/review/audit';
(await import('node:fs')).mkdirSync(out, {recursive: true});
const real = JSON.parse(readFileSync(ROOT + 'videos/2026-10-09-ba-mo-hc-lp-trnh-hiu-qu-cho/script/script.json','utf8'));
const slugs = {'9:16': '2026-10-09-ba-mo-hc-lp-trnh-hiu-qu-cho', '16:9': '2026-10-09-v-sao-mo-hay-ku-g-g-gii', '1:1': (await import('node:fs')).readdirSync(ROOT + 'videos').find(d => d.includes('li-ch') || d.includes('ung-nuoc') || d.includes('ung-du')) };
const base = (aspect) => ({id: 'm', type: 'generation', slug: slugs[aspect] || 'x', templateId: 'news/tech-dark', startedAt: new Date(Date.now() - 64000).toISOString(), title: 'Claude AI: Đối thủ đáng gờm của ChatGPT trong năm nay', options: {aspect, quality: '720p', voice: 'Kore', duration: 45, music: true}, log: ['[n8n] bắt đầu render SpecVideo'], completedStages: []});
const states = [];
for (const a of ['9:16', '16:9', '1:1']) {
  states.push({name: 'preview-' + a, jobs: [], aspect: a});
  states.push({name: 'running-' + a, jobs: [{...base(a), status: 'running', stage: 'render', completedStages: ['setup','planner','teller','review','audio','transcribe','spec']}], aspect: a, tab: 'result'});
  states.push({name: 'passed-' + a, jobs: [{...base(a), status: 'passed', stage: 'render', finishedAt: new Date().toISOString()}], aspect: a, tab: 'result'});
}
states.push({name: 'review', jobs: [{...base('16:9'), status: 'running', stage: 'review', approval: {status: 'pending', script: {title: real.title, scenes: real.script.map(s => ({type: s.type, narration: s.text}))}, critic: real.critique}}]});
states.push({name: 'failed', jobs: [{...base('9:16'), status: 'failed', stage: 'planner', finishedAt: new Date().toISOString(), log: ['n8n lỗi tại node "Research & Plan Agent": The service is receiving too many requests from you']}], tab: 'result'});
const viewports = [['1440', {width: 1440, height: 900}], ['1280', {width: 1280, height: 720}], ['390', {width: 390, height: 844}]];
const problems = [];
const b = await chromium.launch();
for (const [vn, vp] of viewports) {
  const p = await b.newPage({viewport: vp, reducedMotion: 'reduce'});
  let current = [];
  await p.route('**/api/generation', r => r.fulfill({json: {jobs: current}}));
  for (const st of states) {
    current = st.jobs;
    await p.goto('http://127.0.0.1:4174/#/studio', {waitUntil: 'networkidle'});
    if (st.aspect) await p.evaluate((a) => { const s = JSON.parse(localStorage.getItem('kinora.settings') || '{}'); localStorage.setItem('kinora.settings', JSON.stringify({templateId: 'news/tech-dark', options: {aspect: a, quality: '720p', voice: 'Kore', duration: 45, music: true, ...(s.options||{}), aspect: a}})); }, st.aspect);
    await p.reload({waitUntil: 'networkidle'}); await p.waitForTimeout(900);
    if (st.tab === 'result') { const t = p.getByRole('tab').nth(1); if (await t.isEnabled()) await t.click(); await p.waitForTimeout(500); }
    const res = await p.evaluate(() => {
      const r = (sel) => { const e = document.querySelector(sel); return e ? e.getBoundingClientRect() : null; };
      const issues = [];
      const vw = document.documentElement.clientWidth;
      if (document.documentElement.scrollWidth > vw + 1) issues.push('horizontal overflow ' + document.documentElement.scrollWidth);
      const reel = r('.reel-section');
      for (const sel of ['.stage-area', '.inspector', '.promptbar']) { const a = r(sel); if (a && reel && a.bottom > reel.top + 1 && a.top < reel.bottom && a.right > reel.left && a.left < reel.right) issues.push(sel + ' overlaps reel by ' + Math.round(a.bottom - reel.top)); }
      const sa = r('.stage-area'), ins = r('.inspector');
      if (sa && ins && sa.left < ins.right - 1 && sa.right > ins.left && sa.top < ins.bottom && sa.bottom > ins.top) issues.push('stage overlaps inspector');
      document.querySelectorAll('.stage figcaption, .stage-actions, .spec-sheet, .transport, .review, .reel-foot').forEach((e) => { const x = e.getBoundingClientRect(); if (x.right > vw + 1) issues.push(e.className + ' overflows right ' + Math.round(x.right)); });
      const fc = r('.stage figcaption'), well = r('.stage-well');
      if (fc && well && fc.top < well.bottom - 1) issues.push('caption overlaps stage well');
      const foot = r('.reel-foot'), strip = r('.reel'); if (foot && strip && foot.top < strip.bottom - 1) issues.push('reel-foot overlaps reel');
      return issues;
    });
    await p.screenshot({path: out + '/' + vn + '-' + st.name + '.png', fullPage: true});
    if (res.length) problems.push(vn + ' ' + st.name + ': ' + res.join('; '));
  }
  for (const route of ['', 'library', 'runs']) {
    current = [];
    await p.goto('http://127.0.0.1:4174/#/' + route, {waitUntil: 'networkidle'}); await p.waitForTimeout(800);
    const over = await p.evaluate(() => { const vw = document.documentElement.clientWidth; const bad = [...document.querySelectorAll('body *')].filter(e => { const x = e.getBoundingClientRect(); return x.width > 0 && x.right > vw + 2 && getComputedStyle(e).position !== 'fixed' && !e.closest('.rolls,.examples,.roll'); }).slice(0, 4).map(e => e.tagName + '.' + e.className + ' ' + Math.round(e.getBoundingClientRect().right)); return {sw: document.documentElement.scrollWidth, vw, bad}; });
    if (over.sw > over.vw + 1 || over.bad.length) problems.push(vn + ' ' + (route || 'landing') + ': ' + JSON.stringify(over));
  }
  await p.close();
}
await b.close();
console.log(problems.length ? problems.join('\n') : 'NO PROBLEMS');
if (problems.length) process.exitCode = 1;
