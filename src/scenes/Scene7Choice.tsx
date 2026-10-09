import React from 'react';
import {useCurrentFrame} from 'remotion';
import {ArrowDown,ArrowUpRight} from 'lucide-react';
import {C} from './tokens';
import {Shell,Tag,Heading,Paper,ease,reveal} from './primitives';
export const Scene7Choice:React.FC=()=>{const f=useCurrentFrame();return <Shell index={6}><div style={{position:'absolute',top:300,left:76}}><Tag>CÓ CẦN TRẢ PHÍ NGAY?</Tag><Heading size={77}>Chọn theo<br/><span style={{color:C.lime}}>nhu cầu.</span></Heading></div>
<Paper style={{position:'absolute',top:665,left:76,width:382,height:440,padding:32,...reveal(f,54)}}><div style={{fontSize:30,fontWeight:700}}>Thỉnh thoảng</div><ArrowDown size={55} style={{margin:'30px 0'}}/><div style={{fontSize:51,fontWeight:800,lineHeight:1.16}}>Bắt đầu<br/>miễn phí</div><div style={{fontSize:27,marginTop:30}}>Hỏi vài câu khi cần</div></Paper>
<div style={{position:'absolute',top:665,right:76,width:382,height:440,padding:32,border:'2px solid #C8ED8A',borderRadius:20,...reveal(f,163)}}><div style={{fontSize:30,fontWeight:700}}>Dùng thường xuyên</div><ArrowUpRight size={55} color={C.lime} style={{margin:'30px 0'}}/><div style={{fontSize:46,fontWeight:800,lineHeight:1.2}}>Cân nhắc<br/>nâng cấp</div><div style={{fontSize:27,color:C.muted,marginTop:30,lineHeight:1.4}}>Khi cần thêm khả năng<br/>hoặc hạn mức</div></div>
<div style={{position:'absolute',top:1260,left:76,right:76,textAlign:'center',fontSize:45,fontWeight:800,color:C.lime,...reveal(f,282)}}>Phù hợp mới là điều quan trọng.</div></Shell>};
