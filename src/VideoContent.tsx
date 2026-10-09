import React from 'react';
import {Audio,Sequence,staticFile,Img,AbsoluteFill} from 'remotion';
import {TransitionSeries} from '@remotion/transitions';
import {FreeStyleSfxLayout,TRANSITION_SFX,freeStyleTransition,addTransitionHandles} from './templates/creative/free-style-sfx';
import spec from '../videos/2026-10-01-bresenham-explained/spec.json';
import {Captions} from './bresenham/Captions';import {C} from './bresenham/visuals';
import {Scene1Hook} from './scenes/Scene1Hook';import {Scene2DDA} from './scenes/Scene2DDA';import {Scene3Candidates} from './scenes/Scene3Candidates';import {Scene4Derive} from './scenes/Scene4Derive';import {Scene5Updates} from './scenes/Scene5Updates';import {Scene6Simulation} from './scenes/Scene6Simulation';import {Scene7Code} from './scenes/Scene7Code';import {Scene8Scope} from './scenes/Scene8Scope';import {Scene9Ending} from './scenes/Scene9Ending';
const scenes=[Scene1Hook,Scene2DDA,Scene3Candidates,Scene4Derive,Scene5Updates,Scene6Simulation,Scene7Code,Scene8Scope,Scene9Ending];
const ds=addTransitionHandles(spec.scenes.map(s=>s.durationFrames),Array(8).fill(18));
export const VideoContent:React.FC<{slug:string}>=({slug})=><FreeStyleSfxLayout slug={slug} background={C.paper} bgMusic={spec.video.bgMusic} showSubtitles={false} showWatermark={false}>
<Audio src={staticFile(slug+'/voice.mp3')}/>
{spec.scenes.map((s,i)=><Sequence key={i} from={s.startFrame} durationInFrames={90} premountFor={30}><Audio src={TRANSITION_SFX[s.entrySfx.name as 'whoosh'|'pageTurn']} volume={.15}/></Sequence>)}
<TransitionSeries>{scenes.map((Scene,i)=><React.Fragment key={i}><TransitionSeries.Sequence durationInFrames={ds[i]} premountFor={30}><AbsoluteFill style={{color:C.ink}}><Scene/></AbsoluteFill></TransitionSeries.Sequence>{i<8&&<TransitionSeries.Transition {...(i%2?freeStyleTransition.directionalWipe('from-right',18):freeStyleTransition.softFade(18)) as any}/>}</React.Fragment>)}</TransitionSeries>
<Img src={staticFile('watermark.png')} style={{position:'absolute',right:80,top:31,height:42,width:'auto',maxWidth:250,objectFit:'contain',opacity:.7}}/><Captions/>
</FreeStyleSfxLayout>;
