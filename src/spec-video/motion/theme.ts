/**
 * The looks of Kinora Motion. `sketchy` decides whether shapes are drawn
 * with rough.js strokes (hand-drawn) or clean vector lines; `slide` frames
 * each scene like a lecture slide (topic and scene number on top, the source
 * page underneath); `pop` is the entertainment look (bold moving background,
 * big centred word-by-word captions, quicker cuts). Every scene reads the theme instead of hard-coding
 * colours or fonts.
 */
import {loadFont as loadHand} from '@remotion/google-fonts/PatrickHand';
import {loadFont as loadSans} from '@remotion/google-fonts/BeVietnamPro';
import {loadFont as loadMono} from '@remotion/google-fonts/JetBrainsMono';
import type {MotionTemplateId} from './types';

const {fontFamily: HAND} = loadHand('normal', {weights: ['400'], subsets: ['latin', 'vietnamese']});
const {fontFamily: SANS} = loadSans('normal', {weights: ['400', '600', '800'], subsets: ['latin', 'vietnamese']});
const {fontFamily: MONO} = loadMono('normal', {weights: ['400', '700'], subsets: ['latin']});

export type MotionTheme = {
  id: MotionTemplateId;
  sketchy: boolean;
  slide: boolean;
  pop: boolean;
  bg: string;
  panel: string;
  ink: string;
  muted: string;
  accent: string;
  accent2: string;
  /** Marker colour behind highlighted words. */
  marker: string;
  line: string;
  /** Text on an accent fill. */
  onAccent: string;
  font: string;
  /** Headline font; the paper look keeps the hand-written face for everything. */
  display: string;
  headlineWeight: number;
  /** Code, variables and array cells in the trace scene. */
  mono: string;
};

export const MOTION_THEMES: Record<MotionTemplateId, MotionTheme> = {
  'motion/paper': {
    id: 'motion/paper', sketchy: true, slide: false, pop: false,
    bg: '#F4EFE4', panel: '#FBF8F1', ink: '#1F2430', muted: '#6B6A66', accent: '#D94F30', accent2: '#2F6F9F',
    marker: 'rgba(255, 196, 61, .55)', line: 'rgba(31, 36, 48, .18)', onAccent: '#FFFFFF',
    font: HAND, display: HAND, headlineWeight: 400, mono: MONO,
  },
  'motion/night': {
    id: 'motion/night', sketchy: false, slide: false, pop: false,
    bg: '#0E1117', panel: '#161B24', ink: '#EDEFF5', muted: '#9AA3B5', accent: '#5EEAD4', accent2: '#A78BFA',
    marker: 'rgba(94, 234, 212, .22)', line: 'rgba(237, 239, 245, .12)', onAccent: '#06201B',
    font: SANS, display: SANS, headlineWeight: 800, mono: MONO,
  },
  // Lecture slides: deep blue-grey board, warm gold for the point being made, cyan for construction lines.
  'motion/lecture': {
    id: 'motion/lecture', sketchy: false, slide: true, pop: false,
    bg: '#101F2D', panel: '#17293A', ink: '#EDF0E5', muted: '#B5C7CD', accent: '#FFC66A', accent2: '#8DD4DF',
    marker: 'rgba(255, 198, 106, .24)', line: 'rgba(141, 212, 223, .22)', onAccent: '#1B1405',
    font: SANS, display: SANS, headlineWeight: 700, mono: MONO,
  },
  // Entertainment: deep violet stage, hot yellow for the word being said, pink as the second colour.
  'motion/pop': {
    id: 'motion/pop', sketchy: false, slide: false, pop: true,
    bg: '#1A0B3D', panel: '#2A1660', ink: '#FFFFFF', muted: '#CDBDFF', accent: '#FFE14D', accent2: '#FF4FA3',
    marker: 'rgba(255, 79, 163, .38)', line: 'rgba(255, 255, 255, .16)', onAccent: '#1A0B3D',
    font: SANS, display: SANS, headlineWeight: 800, mono: MONO,
  },
};

export const motionTheme = (templateId: string): MotionTheme =>
  MOTION_THEMES[templateId as MotionTemplateId] ?? MOTION_THEMES['motion/night'];
