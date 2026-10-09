import React from 'react';
import {useCurrentFrame} from 'remotion';
import {Send,BookOpen,BriefcaseBusiness,ShoppingBag,Check} from 'lucide-react';
import {SiOpenai} from 'react-icons/si';
import {C} from './tokens';
import {Shell,Tag,Heading,Paper,ease,reveal} from './primitives';
export const Scene8Ending:React.FC=()=>{const f=useCurrentFrame();return <Shell index={7}><div style={{position:'absolute',top:300,left:76}}><Tag>CỘNG SỰ CHO MỖI NGÀY</Tag><Heading size={75}>Bạn muốn<br/>làm gì cùng<br/><span style={{color:C.lime}}>ChatGPT?</span></Heading></div>
<div style={{position:'absolute',top:665,right:85,opacity:.13}}><SiOpenai size={260}/></div>
<div style={{position:'absolute',top:800,left:76,right:76,display:'flex',gap:16}}>{[{t:'Học tập',Icon:BookOpen},{t:'Làm việc',Icon:BriefcaseBusiness},{t:'Bán hàng',Icon:ShoppingBag}].map(({t,Icon},i)=><div key={t} style={{flex:1,border:'1px solid #91B79C',padding:'23px 12px',borderRadius:16,display:'flex',alignItems:'center',justifyContent:'center',gap:12,fontSize:28,fontWeight:700,...reveal(f,50+i*20)}}><Icon size={32}/>{t}</div>)}</div>
<Paper style={{position:'absolute',top:980,left:76,right:76,padding:38,...reveal(f,124)}}><div style={{display:'flex',alignItems:'center',gap:24}}><Send size={60}/><div style={{fontWeight:800,fontSize:43,lineHeight:1.25}}>Nhắn tin<br/>chia sẻ nhu cầu</div></div><div style={{height:1,background:'#123D3630',margin:'25px 0'}}/><div style={{fontSize:27,lineHeight:1.75}}><div><Check size={25}/> Tư vấn gói phù hợp</div><div><Check size={25}/> Báo giá trước khi quyết định</div></div></Paper></Shell>};
