import {loadFont} from '@remotion/google-fonts/BeVietnamPro';
import spec from '../../videos/2026-10-01-ng--c-ngy-tri-qua-ch-/spec.json';
import type {TransitionSfxName} from '../templates/creative/free-style-sfx';
const {fontFamily}=loadFont('normal',{weights:['400','600','700','800'],subsets:['latin','vietnamese']});
export const C={bg:'#092D2B',paper:'#F7F1DF',lime:'#C8ED8A',orange:'#EDA66B',muted:'#9DBBB2',ink:'#123D36'};
export const base={fontFamily,color:C.paper};
export const DURATIONS=spec.scenes.map(s=>s.durationFrames);
export const SCENE_ENTRY_SFX=spec.scenes.map(s=>({frame:s.startFrame,name:s.entrySfx.name as TransitionSfxName,volume:s.entrySfx.volume}));
