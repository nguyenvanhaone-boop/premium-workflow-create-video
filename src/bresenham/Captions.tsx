import React from 'react';import {useCurrentFrame} from 'remotion';
import timeline from '../../public/2026-10-01-bresenham-explained/timeline.json';
import {C,fontFamily} from './visuals';
export const Captions:React.FC=()=>{const t=useCurrentFrame()/30;const c=timeline.captions.find(c=>t>=c.start&&t<c.end);if(!c)return null;return <div style={{position:'absolute',bottom:24,left:230,right:230,textAlign:'center',fontFamily,fontSize:30,lineHeight:1.4,color:C.ink,whiteSpace:'pre-line',zIndex:40}}><span style={{background:'rgba(255,253,247,.96)',boxDecorationBreak:'clone',padding:'5px 22px',borderRadius:5}}>{c.text}</span></div>};
