export type Pixel = readonly [number, number];
export interface Decision {current: Pixel; before: number; branch: 'E' | 'NE'; next: Pixel; after: number}
export function bresenhamShallow(x0: number, y0: number, x1: number, y1: number) {
  if (![x0,y0,x1,y1].every(Number.isInteger)) throw new Error('Integer endpoints required');
  const dx=x1-x0, dy=y1-y0;
  if (!(dx>0 && dy>=0 && dy<=dx)) throw new Error('Requires dx>0 and 0<=dy<=dx');
  const pixels: Pixel[]=[[x0,y0]], decisions: Decision[]=[];
  let x=x0, y=y0, d=2*dy-dx;
  while(x<x1) {
    const before=d, current:Pixel=[x,y], branch=d>=0?'NE':'E';
    if(d>=0) {y++;d+=2*dy-2*dx;} else d+=2*dy;
    x++;
    const next:Pixel=[x,y]; pixels.push(next);
    decisions.push({current,before,branch,next,after:d});
  }
  return {pixels,decisions};
}
export const example=bresenhamShallow(1,1,8,5);
