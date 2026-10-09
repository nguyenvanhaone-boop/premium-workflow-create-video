import React from 'react';
import {loadFont} from '@remotion/google-fonts/BeVietnamPro';
import {interpolate, useCurrentFrame} from 'remotion';
import spec from '../../videos/2026-10-01-bresenham-explained/spec.json';
import {example, Pixel} from './model';
import {FocusCamera} from '../motion/FocusCamera';
import type {CameraKeyframe} from '../motion/primitives';
export const {fontFamily}=loadFont('normal',{weights:['400','600','700'],subsets:['latin','vietnamese']});
export const C={paper:'#f6f2e9',ink:'#172d3e',muted:'#627583',blue:'#123f62',orange:'#dc722d',line:'#d4ddd9',teal:'#147f83',red:'#ae5748'};
export const ease=(t:number,a:number,b:number)=>interpolate(t,[a,b],[0,1],{extrapolateLeft:'clamp',extrapolateRight:'clamp'});
export function useTime(scene:number){return useCurrentFrame()/30+spec.scenes[scene-1].startFrame/30;}
export function Header({n,title}:{n:number;title:string}){return <><div style={{position:'absolute',left:72,top:45,fontSize:20,color:C.teal,letterSpacing:3,fontWeight:700}}>ĐỒ HỌA MÁY TÍNH / BRESENHAM</div><div style={{position:'absolute',left:72,top:90,fontSize:48,fontWeight:700,letterSpacing:-1}}>{title}</div><div style={{position:'absolute',right:72,top:98,fontSize:25,color:C.muted}}>0{n} / 09</div><div style={{position:'absolute',left:72,right:72,top:172,height:2,background:C.line}}/></>}
export function Note({children,style={}}:{children:React.ReactNode;style?:React.CSSProperties}){return <div style={{fontSize:27,lineHeight:1.5,...style}}>{children}</div>}
export function Formula({children,active=false,size=34}:{children:React.ReactNode;active?:boolean;size?:number}){return <div style={{fontFamily:'Georgia, serif',fontSize:size,lineHeight:1.45,padding:'16px 20px',background:active?'#e1ebe7':'#fffcf6',borderLeft:'4px solid '+(active?C.orange:C.line),marginBottom:16}}>{children}</div>}
export const DX=()=> <span style={{color:C.teal}}>Δx</span>;export const DY=()=> <span style={{color:C.orange}}>Δy</span>;
export function Plot({pixels=[],candidates,midpoint,line=true,labels=true,x0=1,y0=1,x1=8,y1=5,point,zoom=1,small=false,activePixel,activeScale=1,enteringPixel,enteringProgress=1,children}:{pixels?:readonly Pixel[];candidates?:Pixel;midpoint?:Pixel;line?:boolean;labels?:boolean;x0?:number;y0?:number;x1?:number;y1?:number;point?:Pixel;zoom?:number;small?:boolean;activePixel?:Pixel;activeScale?:number;enteringPixel?:Pixel;enteringProgress?:number;children?:React.ReactNode}){
 const ox=100,oy=615,s=89;const X=(x:number)=>ox+x*s;const Y=(y:number)=>oy-y*s;
 const drawPixel=(pixel:Pixel,key:string,opacity=1,scale=1,active=false)=><g key={key} opacity={opacity} transform={`translate(${X(pixel[0])} ${Y(pixel[1])}) scale(${scale}) translate(${-X(pixel[0])} ${-Y(pixel[1])})`}><rect x={X(pixel[0])-s*.43} y={Y(pixel[1])-s*.43} width={s*.86} height={s*.86} rx="5" fill={C.blue}/><circle cx={X(pixel[0])} cy={Y(pixel[1])} r="4" fill="#fff9ef"/>{!small&&<text x={X(pixel[0])} y={Y(pixel[1])+26} textAnchor="middle" fontSize="19" fill="#fff9ef">{pixel[0]},{pixel[1]}</text>}{active&&<rect x={X(pixel[0])-s*.47} y={Y(pixel[1])-s*.47} width={s*.94} height={s*.94} rx="8" fill="none" stroke={C.orange} strokeWidth="6"/>}</g>;
 return <svg viewBox="0 0 1060 740" width="100%" height="100%" style={{overflow:'visible'}}>
 <defs><marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10" fill={C.muted}/></marker></defs>
 <g transform={'translate(530 360) scale('+zoom+') translate(-530 -360)'}>
 {Array.from({length:11},(_,i)=><line key={'v'+i} x1={X(i-.5)} x2={X(i-.5)} y1={Y(-.5)} y2={Y(6.5)} stroke={C.line} strokeWidth="1.5"/>)}
 {Array.from({length:8},(_,i)=><line key={'h'+i} x1={X(-.5)} x2={X(9.5)} y1={Y(i-.5)} y2={Y(i-.5)} stroke={C.line} strokeWidth="1.5"/>)}
 <line x1={X(0)} y1={Y(0)} x2={X(9.5)} y2={Y(0)} stroke={C.muted} strokeWidth="2" markerEnd="url(#arrow)"/><line x1={X(0)} y1={Y(0)} x2={X(0)} y2={Y(6.5)} stroke={C.muted} strokeWidth="2" markerEnd="url(#arrow)"/>
 {Array.from({length:10},(_,i)=><text key={'xt'+i} x={X(i)} y={Y(0)+66} textAnchor="middle" fontSize="23" fill={C.muted}>{i}</text>)}
 {Array.from({length:6},(_,i)=><text key={'yt'+i} x={X(0)-65} y={Y(i+1)+8} textAnchor="middle" fontSize="23" fill={C.muted}>{i+1}</text>)}
 <text x={X(9.6)} y={Y(0)+15} fontSize="27" fill={C.ink}>x →</text><text x={X(0)+15} y={Y(6.5)-4} fontSize="25" fill={C.ink}>y ↑</text>
 {pixels.map((pixel,i)=>drawPixel(pixel,`${pixel[0]},${pixel[1]}-${i}`,1,activePixel&&pixel[0]===activePixel[0]&&pixel[1]===activePixel[1]?activeScale:1,Boolean(activePixel&&pixel[0]===activePixel[0]&&pixel[1]===activePixel[1])))}
 {enteringPixel&&drawPixel(enteringPixel,'entering',enteringProgress,.94+.06*enteringProgress)}
 {line&&<><line x1={X(x0)} y1={Y(y0)} x2={X(x1)} y2={Y(y1)} stroke={C.red} strokeWidth="3"/><text x={X(5.7)} y={Y(4.45)} fontSize="22" fill={C.red}>đường lý tưởng</text></>}
 {candidates&&[0,1].map(d=><g key={d}><rect x={X(candidates[0]+1)-s*.45} y={Y(candidates[1]+d)-s*.45} width={s*.9} height={s*.9} rx="4" fill="#dc722d22" stroke={C.orange} strokeWidth="4" strokeDasharray="9 5"/><text x={X(candidates[0]+1)+s*.6} y={Y(candidates[1]+d)+8} fontSize="26" fontWeight="700" fill={C.orange}>{d?'NE':'E'}</text></g>)}
 {midpoint&&<g><circle cx={X(midpoint[0])} cy={Y(midpoint[1])} r="9" fill={C.teal}/><text x={X(midpoint[0])+18} y={Y(midpoint[1])-8} fontSize="25" fill={C.teal}>M</text></g>}
 {children}
 {point&&<circle cx={X(point[0])} cy={Y(point[1])} r="9" fill={C.orange} stroke="white" strokeWidth="3"/>}
 {labels&&<><text x={X(x0)-20} y={Y(y0)+65} fontSize="25" fontWeight="700" fill={C.ink}>A=({x0},{y0})</text><text x={X(x1)-70} y={Y(y1)-60} fontSize="25" fontWeight="700" fill={C.ink}>B=({x1},{y1})</text></>}
 </g></svg>;
}
export function Pair({above=true,move=0,cameraKeyframes=[{frame:0,x:0,y:0,scale:1}]}:{above?:boolean;move?:number;cameraKeyframes?:readonly CameraKeyframe[]}){const px=250+move*150;return <svg viewBox="0 0 660 570" width="100%" height="100%" style={{display:'block'}}><FocusCamera keyframes={cameraKeyframes}><path d="M80 450H570M80 450V60" fill="none" stroke={C.line} strokeWidth="3"/><text x="42" y="64" fontSize="25" fill={C.muted}>y ↑</text><rect x="125" y="365" width="85" height="85" fill={C.blue} rx="5"/><text x="120" y="492" fontSize="24">(x,y)</text>{[0,1].map(v=><g key={v}><rect x={px} y={365-v*150} width="85" height="85" rx="5" fill="#dc722d18" stroke={C.orange} strokeWidth="4"/><text x={px+105} y={415-v*150} fill={C.orange} fontSize="28" fontWeight="700">{v?'NE':'E'}</text></g>)}<line x1="166" y1="407" x2={px+65} y2={above?260:377} stroke={C.red} strokeWidth="4"/><circle cx={px+42} cy="332" r="10" fill={C.teal}/><text x={px+62} y="339" fontSize="28" fill={C.teal}>M</text><text x="95" y="535" fontSize="26" fill={C.ink}>{above?'Đường trên M → NE':'Đường dưới M → E'}</text></FocusCamera></svg>}
