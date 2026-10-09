import React from 'react';
import {useCurrentFrame} from 'remotion';
import {Mail,Check,LockKeyhole,CalendarDays} from 'lucide-react';
import {C} from './tokens';
import {Shell,Tag,Heading,Paper,ease,reveal} from './primitives';
export const Scene4Office:React.FC=()=>{const f=useCurrentFrame();const text='Chào anh/chị,\nEm gửi bản nháp kế hoạch\nđể mình cùng trao đổi.';return <Shell index={3}><div style={{position:'absolute',top:300,left:76}}><Tag>02 / VĂN PHÒNG</Tag><Heading size={73}>Bớt mắc kẹt<br/>với trang trắng.</Heading></div>
<Paper style={{position:'absolute',left:76,right:76,top:625,height:290,...reveal(f,8)}}><div style={{display:'flex',gap:20,fontWeight:800,fontSize:31,borderBottom:'1px solid #123D3640',paddingBottom:20}}><Mail size={40}/>Bản nháp email</div><div style={{fontSize:34,lineHeight:1.6,whiteSpace:'pre-line',marginTop:20}}>{text.slice(0,Math.floor(ease(f,60,54)*text.length))}</div></Paper>
<div style={{position:'absolute',left:76,top:1050,width:425,...reveal(f,114)}}><div style={{fontSize:32,fontWeight:700,marginBottom:24}}>Tóm tắt tài liệu</div>{[100,85,66].map((n,i)=><div key={i} style={{height:13,width:`${n-(1-ease(f,116))*18}%`,background:i===0?C.lime:'#76A693',borderRadius:10,marginBottom:19}}/>)}<div style={{fontSize:24,color:C.muted,display:'flex',gap:10,marginTop:25}}><LockKeyhole size={30}/>Nội dung được phép chia sẻ</div></div>
<div style={{position:'absolute',left:560,top:1050,width:440,...reveal(f,168)}}><div style={{fontSize:32,fontWeight:700,display:'flex',gap:14,marginBottom:22}}><CalendarDays size={38}/>Kế hoạch công việc</div>{['Ưu tiên hôm nay','Sắp xếp việc tiếp theo'].map(t=><div key={t} style={{fontSize:26,display:'flex',gap:14,marginBottom:18}}><Check color={C.lime}/>{t}</div>)}</div></Shell>};
