import React from 'react';
import {useCurrentFrame} from 'remotion';
import {Mail,FileText,Lightbulb} from 'lucide-react';
import {SiOpenai} from 'react-icons/si';
import {C} from './tokens';
import {Shell,Tag,Heading,Paper,ease,reveal} from './primitives';
export const Scene2Partner:React.FC=()=>{const f=useCurrentFrame();const p=ease(f,148,35);return <Shell index={1}><div style={{position:'absolute',top:300,left:76,right:76}}><Tag>VIỆC NHỎ, TỐN NHIỀU THỜI GIAN</Tag><Heading size={70}>Bạn có thấy<br/>quen không?</Heading></div>
{[{text:'Email còn dang dở',Icon:Mail,at:0},{text:'Bài đăng thiếu ý tưởng',Icon:Lightbulb,at:46},{text:'Tài liệu quá dài',Icon:FileText,at:91}].map(({text,Icon,at},i)=><Paper key={text} style={{position:'absolute',left:100+i*12,top:650+i*190-p*i*135,width:800,display:'flex',gap:24,alignItems:'center',fontSize:37,fontWeight:700,opacity:ease(f,at)*(1-p),transform:`translateX(${(1-ease(f,at))*90}px) rotate(${(i-1)*2}deg)`}}><Icon size={58}/>{text}</Paper>)}
<div style={{position:'absolute',top:730,left:100,right:100,textAlign:'center',opacity:p,transform:`translateY(${(1-p)*90}px)`}}><div style={{width:190,height:190,margin:'0 auto 28px',background:C.lime,borderRadius:48,display:'grid',placeItems:'center'}}><SiOpenai size={124} color={C.ink}/></div><div style={{fontSize:105,fontWeight:800,letterSpacing:-5}}>ChatGPT</div><div style={{fontSize:40,color:C.lime,marginTop:24}}>Thêm một cộng sự.</div></div></Shell>};
