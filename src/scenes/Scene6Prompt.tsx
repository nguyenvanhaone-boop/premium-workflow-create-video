import React from 'react';
import {useCurrentFrame} from 'remotion';
import {ShieldCheck,ArrowDown} from 'lucide-react';
import {C} from './tokens';
import {Shell,Tag,Heading,Paper,ease,reveal} from './primitives';
export const Scene6Prompt:React.FC=()=>{const f=useCurrentFrame();return <Shell index={5}><div style={{position:'absolute',top:300,left:76}}><Tag>KHÔNG CẦN BIẾT LẬP TRÌNH</Tag><Heading size={76}>Nói rõ điều<br/>bạn cần.</Heading></div>
{[{title:'Mục tiêu',text:'Bạn muốn làm việc gì?',at:52},{title:'Bối cảnh',text:'Ai đọc? Dùng trong tình huống nào?',at:90},{title:'Chỉnh dần',text:'Ngắn hơn, rõ hơn, đúng ý hơn.',at:122}].map(({title,text,at},i)=><Paper key={title} style={{position:'absolute',left:76+i*25,top:625+i*195,right:126-i*25,padding:'25px 32px',...reveal(f,at)}}><div style={{display:'flex',gap:24,alignItems:'baseline'}}><span style={{fontSize:49,fontWeight:800,color:'#548165'}}>0{i+1}</span><span style={{fontSize:40,fontWeight:800}}>{title}</span></div><div style={{fontSize:28,marginTop:8}}>{text}</div></Paper>)}
<div style={{position:'absolute',top:1245,left:76,right:76,background:C.lime,color:C.ink,padding:'26px 30px',borderRadius:16,display:'flex',alignItems:'center',gap:22,fontSize:31,fontWeight:800,...reveal(f,170)}}><ShieldCheck size={58}/>Kiểm tra thông tin quan trọng</div></Shell>};
