import React, {useEffect, useState} from 'react';import {continueRender, delayRender, staticFile, useCurrentFrame} from 'remotion';
import {C,fontFamily} from './visuals';
// The timeline is generated locally (public/*/timeline.json is git-ignored), so it is
// loaded at render time: a fresh clone still type-checks and renders, just without captions.
type Caption={start:number;end:number;text:string};
const TIMELINE=staticFile('2026-10-01-bresenham-explained/timeline.json');
export const Captions:React.FC=()=>{const t=useCurrentFrame()/30;const [captions,setCaptions]=useState<Caption[]>([]);const [handle]=useState(()=>delayRender('Loading Bresenham captions'));
  useEffect(()=>{fetch(TIMELINE).then(r=>r.ok?r.json():{captions:[]}).then(d=>setCaptions(Array.isArray(d.captions)?d.captions:[])).catch(()=>setCaptions([])).finally(()=>continueRender(handle));},[handle]);
  const c=captions.find(c=>t>=c.start&&t<c.end);if(!c)return null;return <div style={{position:'absolute',bottom:24,left:230,right:230,textAlign:'center',fontFamily,fontSize:30,lineHeight:1.4,color:C.ink,whiteSpace:'pre-line',zIndex:40}}><span style={{background:'rgba(255,253,247,.96)',boxDecorationBreak:'clone',padding:'5px 22px',borderRadius:5}}>{c.text}</span></div>};
