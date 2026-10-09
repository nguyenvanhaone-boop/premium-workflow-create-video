import {describe, expect, it} from 'vitest';
import {bresenhamShallow, example} from './model';
describe('Bresenham lesson geometry',()=>{
 it('matches all seven independent reference decisions',()=>{
   expect(example.pixels).toEqual([[1,1],[2,2],[3,2],[4,3],[5,3],[6,4],[7,4],[8,5]]);
   expect(example.decisions.map(r=>[r.before,r.branch,r.after])).toEqual([[1,'NE',-5],[-5,'E',3],[3,'NE',-3],[-3,'E',5],[5,'NE',-1],[-1,'E',7],[7,'NE',1]]);
 });
 it('chooses NE on ties and maintains midpoint invariant',()=>{
  for(let dx=1;dx<=30;dx++)for(let dy=0;dy<=dx;dy++){
   const r=bresenhamShallow(-2,3,dx-2,dy+3);
   r.decisions.forEach(({current:[x,y],before,branch,next})=>{
    expect(before).toBe(2*dy*(x+1+2)-2*dx*(y+.5-3));
    expect(branch).toBe(before>=0?'NE':'E');
    const ideal=3+dy/dx*(next[0]+2);
    expect(Math.abs(next[1]-ideal)).toBeLessThanOrEqual(.500000001);
   });
  }
  expect(bresenhamShallow(0,0,6,3).pixels[1]).toEqual([1,1]);
 });
 it('rejects unsupported directions',()=>{
  expect(()=>bresenhamShallow(0,0,0,5)).toThrow();
  expect(()=>bresenhamShallow(0,0,2,-1)).toThrow();
  expect(()=>bresenhamShallow(0,0,2,5)).toThrow();
 });
});
