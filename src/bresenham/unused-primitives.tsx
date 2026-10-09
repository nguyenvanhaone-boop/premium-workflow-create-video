import React from 'react';
import {Easing, interpolate, useCurrentFrame} from 'remotion';
import {loadFont} from '@remotion/google-fonts/BeVietnamPro';

const {fontFamily}=loadFont('normal',{weights:['400','600','700'],subsets:['latin','vietnamese']});
export const COLORS={bg:'#F4F0E8',ink:'#152536',muted:'#63707B',navy:'#0B3558',blue:'#1668A8',cyan:'#13A5A5',orange:'#E87935',yellow:'#F1B84B',line:'#B8C8D2',white:'#FFFDF8',red:'#B94B3A'};
export const FONT=fontFamily;
export const fade=(frame:number,range:number=24)=>interpolate(frame,[0,range],[0,1],{extrapolateLeft:'clamp',extrapolateRight:'clamp',easing:Easing.bezier(0.16,1,0.3,1)});
export const slide=(frame:number,range:number=30,dist=60)=>interpolate(frame,[0,range],[dist,0],{extrapolateLeft:'clamp',extrapolateRight:'clamp',easing:Easing.bezier(0.16,1,0.3,1)});
export const panel=(style:React.CSSProperties={})=><div style={{background:'rgba(255,253,248,.9)',border:'1px solid '+COLORS.line,borderRadius:24,boxShadow:'0 18px 50px rgba(21,37,54,.08)',...style}}/>;
export const Panel=panel;
export function Label({children,accent=COLORS.orange}:{children:React.ReactNode;accent?:string}){return <div style={{fontFamily:FONT,fontSize:22,fontWeight:700,letterSpacing:2,textTransform:'uppercase',color:accent}}>{children}</div>}
export function Title({children,size=62}:{children:React.ReactNode;size?:number}){return <div style={{fontFamily:FONT,fontSize:size,lineHeight:1.08,fontWeight:700,color:COLORS.ink}}>{children}</div>}
export function Body({children,size=28,style}:{children:React.ReactNode;size?:number;style?:React.CSSProperties}){return <div style={{fontFamily:FONT,fontSize:size,lineHeight:1.38,color:COLORS.ink,...style}}>{children}</div>}
export function Grid({left=80,top=90,width=800,height=420,step=1,fadeIn=1}:{left?:number;top?:number;width?:number;height?:number;step?:number;fadeIn?:number}){
 const xs=[]; for(let x=left;x<=left+width;x+=step*40) xs.push(<line key={'x'+x} x1={x} x2={x} y1={top} y2={top+height} stroke={COLORS.line} strokeWidth={1} opacity={fadeIn*.65}/>);
 const ys=[]; for(let y=top;y<=top+height;y+=step*40) ys.push(<line key={'y'+y} x1={left} x2={left+width} y1={y} y2={y} stroke={COLORS.line} strokeWidth={1} opacity={fadeIn*.65}/>);
 return <g>{xs}{ys}</g>;
}
export function Pixel({x,y,left=80,top=90,cell=40,maxY=9,fill=COLORS.navy,stroke=COLORS.white,label}:{x:number;y:number;left?:number;top?:number;cell?:number;maxY?:number;fill?:string;stroke?:string;label?:string}){
 const px=left+(x-.5)*cell, py=top+(maxY+.5-y)*cell;
 return <g><rect x={px-cell/2+2} y={py-cell/2+2} width={cell-4} height={cell-4} rx={6} fill={fill} stroke={stroke} strokeWidth={2}/>{label&&<text x={px} y={py+7} textAnchor="middle" fontFamily={FONT} fontSize={18} fontWeight={700} fill={COLORS.white}>{label}</text>}</g>;
}
export function Candidate({x,y,label,active=false,left=80,top=90,cell=40,maxY=9}:{x:number;y:number;label:string;active?:boolean;left?:number;top?:number;cell?:number;maxY?:number}){
 const px=left+(x-.5)*cell, py=top+(maxY+.5-y)*cell;
 return <g><rect x={px-cell/2+4} y={py-cell/2+4} width={cell-8} height={cell-8} rx={8} fill={active?COLORS.orange:'none'} stroke={COLORS.orange} strokeWidth={3} strokeDasharray={active?'0':'7 5'}/><text x={px} y={py-cell/2-10} textAnchor="middle" fontFamily={FONT} fontSize={20} fontWeight={700} fill={COLORS.orange}>{label}</text></g>;
}
export function GridLine({x0=1,y0=1,x1=8,y1=5,left=80,top=90,cell=40,maxY=9,dash='8 6',color=COLORS.red}:{x0?:number;y0?:number;x1?:number;y1?:number;left?:number;top?:number;cell?:number;maxY?:number;dash?:string;color?:string}){
 const ax=left+(x0-.5)*cell, ay=top+(maxY+.5-y0)*cell, bx=left+(x1-.5)*cell, by=top+(maxY+.5-y1)*cell;
 return <line x1={ax} y1={ay} x2={bx} y2={by} stroke={color} strokeWidth={3} strokeDasharray={dash} opacity={.9}/>;
}
export function Caption({children,style}:{children:React.ReactNode;style?:React.CSSProperties}){return <div style={{fontFamily:FONT,fontSize:24,color:COLORS.muted,...style}}>{children}</div>}
export function SceneFrame({children,accent=COLORS.orange}:{children:React.ReactNode;accent?:string}){const f=useCurrentFrame();return <div style={{fontFamily:FONT,position:'relative',width:'100%',height:'100%',padding:'245px 90px 420px',boxSizing:'border-box',overflow:'hidden',background:'radial-gradient(circle at 80% 20%, '+accent+'16, transparent 34%), '+COLORS.bg}}><div style={{position:'absolute',left:90,top:185,width:100,height:6,background:accent,borderRadius:6,opacity:fade(f)}}/>{children}</div>}
