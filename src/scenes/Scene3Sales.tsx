import React from 'react';
import {useCurrentFrame} from 'remotion';
import {ShoppingBag,Clapperboard,MessageCircle,TextCursorInput} from 'lucide-react';
import {C} from './tokens';
import {Shell,Tag,Heading,Paper,ease,reveal} from './primitives';
export const Scene3Sales:React.FC=()=>{const f=useCurrentFrame();return <Shell index={2}><div style={{position:'absolute',top:300,left:76}}><Tag>01 / BÁN HÀNG</Tag><Heading>Từ sản phẩm<br/>đến nội dung.</Heading></div>
<svg width={1080} height={1920} style={{position:'absolute'}}><path d="M 340 935 L 480 935 M 480 730 L 480 1190 M 480 730 L 550 730 M 480 960 L 550 960 M 480 1190 L 550 1190" fill="none" stroke={C.lime} strokeWidth={4} pathLength={1} strokeDasharray={1} strokeDashoffset={1-ease(f,40,100)}/></svg>
<Paper style={{position:'absolute',left:76,top:810,width:290,height:280,boxSizing:'border-box',textAlign:'center',...reveal(f,10)}}><ShoppingBag size={114} strokeWidth={1.4}/><div style={{fontSize:29,fontWeight:800,marginTop:22}}>Sản phẩm</div></Paper>
{[{Icon:TextCursorInput,text:'Nội dung sản phẩm',at:45},{Icon:Clapperboard,text:'Kịch bản video',at:120},{Icon:MessageCircle,text:'Câu trả lời thường gặp',at:168}].map(({Icon,text,at},i)=><div key={text} style={{position:'absolute',left:550,top:650+i*230,width:390,padding:30,border:'2px solid #7C9F87',borderRadius:20,background:'#174139',...reveal(f,at)}}><Icon size={48} color={C.orange}/><div style={{fontSize:34,fontWeight:700,marginTop:14,lineHeight:1.28}}>{text}</div></div>)}
</Shell>};
