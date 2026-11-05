/**
 * The looks of Kinora Motion. `sketchy` decides whether shapes are drawn
 * with rough.js strokes (hand-drawn) or clean vector lines; `slide` frames
 * each scene like a lecture slide (topic and scene number on top, the source
 * page underneath); `pop` is the entertainment look (bold moving background,
 * big centred word-by-word captions, quicker cuts). Every scene reads the theme instead of hard-coding
 * colours or fonts.
 *
 * Beyond colours, a look picks its moving `backdrop`, the `chrome` drawn over
 * every scene (progress dots, a ticker, a scoreboard bug…), how scenes come in
 * (`enter`) and how fast they cut (`cut`, frames of fade-out). Backdrops and
 * chromes live in looks.tsx.
 */
import {loadFont as loadHand} from '@remotion/google-fonts/PatrickHand';
import {loadFont as loadSans} from '@remotion/google-fonts/BeVietnamPro';
import {loadFont as loadMono} from '@remotion/google-fonts/JetBrainsMono';
import {loadFont as loadPlayfair} from '@remotion/google-fonts/PlayfairDisplay';
import {loadFont as loadLora} from '@remotion/google-fonts/Lora';
import {loadFont as loadCormorant} from '@remotion/google-fonts/CormorantGaramond';
import {loadFont as loadBarlow} from '@remotion/google-fonts/BarlowCondensed';
import {loadFont as loadMontserrat} from '@remotion/google-fonts/Montserrat';
import {loadFont as loadFraunces} from '@remotion/google-fonts/Fraunces';
import {loadFont as loadJosefin} from '@remotion/google-fonts/JosefinSans';
import type {MotionTemplateId} from './types';

const subsets: ('latin' | 'vietnamese')[] = ['latin', 'vietnamese'];
// Fonts load when a look first asks for them, so a video only waits for its own faces.
const FONTS = {
  hand: () => loadHand('normal', {weights: ['400'], subsets}).fontFamily,
  sans: () => loadSans('normal', {weights: ['400', '600', '800'], subsets}).fontFamily,
  mono: () => loadMono('normal', {weights: ['400', '700'], subsets: ['latin']}).fontFamily,
  playfair: () => loadPlayfair('normal', {weights: ['600', '800'], subsets}).fontFamily,
  lora: () => loadLora('normal', {weights: ['400', '600'], subsets}).fontFamily,
  cormorant: () => loadCormorant('normal', {weights: ['500', '700'], subsets}).fontFamily,
  barlow: () => loadBarlow('normal', {weights: ['600', '800'], subsets}).fontFamily,
  montserrat: () => loadMontserrat('normal', {weights: ['500', '800'], subsets}).fontFamily,
  fraunces: () => loadFraunces('normal', {weights: ['600', '800'], subsets}).fontFamily,
  josefin: () => loadJosefin('normal', {weights: ['300', '600'], subsets}).fontFamily,
};
type FontKey = keyof typeof FONTS;
const loaded = new Map<FontKey, string>();
const family = (key: FontKey) => {
  if (!loaded.has(key)) loaded.set(key, FONTS[key]());
  return loaded.get(key)!;
};

/** The moving layer behind every scene (looks.tsx). */
export type Backdrop = 'dots' | 'glow' | 'stage' | 'board' | 'film' | 'haze' | 'ledger' | 'stadium' | 'postcard' | 'showroom'
  | 'blueprint' | 'silk' | 'studio' | 'whiteboard' | 'atlas' | 'split' | 'space' | 'magazine';
/** What sits over every scene: progress dots, lecture slide labels, or a genre's own furniture (looks.tsx). */
export type Chrome = 'progress' | 'slide' | 'ticker' | 'scorebug' | 'stamp' | 'wave' | 'reel' | 'gauge';

export type MotionTheme = {
  id: MotionTemplateId;
  sketchy: boolean;
  slide: boolean;
  pop: boolean;
  backdrop: Backdrop;
  chrome: Chrome;
  /** `pop`: big centred words; `line`: the usual caption line. */
  captions: 'line' | 'pop';
  /** `punch` lands with a small zoom, `drift` settles slowly, `depth` flies in from far away; `fade` does neither. */
  enter: 'fade' | 'punch' | 'drift' | 'depth';
  /** Frames each scene takes to fade out; slow looks linger. */
  cut: number;
  sfx: 'whoosh' | 'whip' | 'pageTurn' | null;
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

type LookTokens = Omit<MotionTheme, 'id' | 'font' | 'display' | 'mono' | 'sketchy' | 'slide' | 'pop' | 'captions' | 'enter' | 'cut' | 'sfx' | 'chrome'>
  & Partial<Pick<MotionTheme, 'sketchy' | 'slide' | 'pop' | 'captions' | 'enter' | 'cut' | 'sfx' | 'chrome'>> & {font: FontKey; display: FontKey};

const LOOKS: Record<MotionTemplateId, LookTokens> = {
  'motion/paper': {
    sketchy: true, backdrop: 'dots', sfx: 'pageTurn',
    bg: '#F4EFE4', panel: '#FBF8F1', ink: '#1F2430', muted: '#6B6A66', accent: '#D94F30', accent2: '#2F6F9F',
    marker: 'rgba(255, 196, 61, .55)', line: 'rgba(31, 36, 48, .18)', onAccent: '#FFFFFF',
    font: 'hand', display: 'hand', headlineWeight: 400,
  },
  'motion/night': {
    backdrop: 'glow',
    bg: '#0E1117', panel: '#161B24', ink: '#EDEFF5', muted: '#9AA3B5', accent: '#5EEAD4', accent2: '#A78BFA',
    marker: 'rgba(94, 234, 212, .22)', line: 'rgba(237, 239, 245, .12)', onAccent: '#06201B',
    font: 'sans', display: 'sans', headlineWeight: 800,
  },
  // Lecture slides: deep blue-grey board, warm gold for the point being made, cyan for construction lines.
  'motion/lecture': {
    slide: true, chrome: 'slide', backdrop: 'board',
    bg: '#101F2D', panel: '#17293A', ink: '#EDF0E5', muted: '#B5C7CD', accent: '#FFC66A', accent2: '#8DD4DF',
    marker: 'rgba(255, 198, 106, .24)', line: 'rgba(141, 212, 223, .22)', onAccent: '#1B1405',
    font: 'sans', display: 'sans', headlineWeight: 700,
  },
  // The same slides on a bright page, for maths read in daylight: rust for the point, petrol for construction.
  'motion/lecture-light': {
    slide: true, chrome: 'slide', backdrop: 'board',
    bg: '#F5F3EC', panel: '#FFFFFF', ink: '#1E2A36', muted: '#5D6B78', accent: '#C2410C', accent2: '#0F7490',
    marker: 'rgba(194, 65, 12, .16)', line: 'rgba(15, 116, 144, .2)', onAccent: '#FFFFFF',
    font: 'sans', display: 'sans', headlineWeight: 700,
  },
  // Entertainment: deep violet stage, hot yellow for the word being said, pink as the second colour.
  'motion/pop': {
    pop: true, captions: 'pop', enter: 'punch', cut: 5, sfx: 'whip', backdrop: 'stage',
    bg: '#1A0B3D', panel: '#2A1660', ink: '#FFFFFF', muted: '#CDBDFF', accent: '#FFE14D', accent2: '#FF4FA3',
    marker: 'rgba(255, 79, 163, .38)', line: 'rgba(255, 255, 255, .16)', onAccent: '#1A0B3D',
    font: 'sans', display: 'sans', headlineWeight: 800,
  },
  // Entertainment in print: a bright magazine page, a big serif and two loud inks.
  'motion/magazine': {
    backdrop: 'magazine', chrome: 'reel', enter: 'punch', cut: 6, sfx: 'whip',
    bg: '#FFF6EE', panel: '#FFFFFF', ink: '#17151A', muted: '#6A6370', accent: '#FF2E63', accent2: '#1BB5B0',
    marker: 'rgba(255, 46, 99, .18)', line: 'rgba(23, 21, 26, .14)', onAccent: '#FFFFFF',
    font: 'sans', display: 'playfair', headlineWeight: 800,
  },
  // Life stories, dark: near-black film with grain, amber light and a serif.
  'motion/cinema': {
    backdrop: 'film', chrome: 'reel', enter: 'drift', cut: 14,
    bg: '#0F0D0B', panel: '#1B1714', ink: '#F2EBDD', muted: '#A99F8E', accent: '#E0B36A', accent2: '#8FA9B8',
    marker: 'rgba(224, 179, 106, .22)', line: 'rgba(242, 235, 221, .12)', onAccent: '#1A1208',
    font: 'lora', display: 'playfair', headlineWeight: 600,
  },
  // Life stories, light: warm paper, terracotta and sage, the same slow film cut.
  'motion/cinema-light': {
    backdrop: 'film', chrome: 'reel', enter: 'drift', cut: 14,
    bg: '#F3ECE0', panel: '#FBF6EC', ink: '#2A2119', muted: '#7C6F60', accent: '#B5643C', accent2: '#5F7F6A',
    marker: 'rgba(181, 100, 60, .18)', line: 'rgba(42, 33, 25, .12)', onAccent: '#FFFFFF',
    font: 'lora', display: 'playfair', headlineWeight: 600,
  },
  // Calm, healing, mindful: sage and sand, soft haze and the slowest cuts.
  'motion/calm': {
    backdrop: 'haze', enter: 'drift', cut: 20, sfx: null,
    bg: '#EEF0E6', panel: '#F7F8F1', ink: '#2F3A2F', muted: '#6E7A6B', accent: '#6F8F5C', accent2: '#C29A5B',
    marker: 'rgba(111, 143, 92, .2)', line: 'rgba(47, 58, 47, .12)', onAccent: '#FFFFFF',
    font: 'lora', display: 'cormorant', headlineWeight: 700,
  },
  // Storytelling podcast: a studio-dark card, an orange mic light and the voice drawn as a wave.
  'motion/podcast': {
    backdrop: 'glow', chrome: 'wave', enter: 'fade', cut: 10,
    bg: '#141414', panel: '#1F1F1F', ink: '#F4F1EA', muted: '#A3A09A', accent: '#FF7A45', accent2: '#FFD166',
    marker: 'rgba(255, 122, 69, .22)', line: 'rgba(244, 241, 234, .12)', onAccent: '#1A0B04',
    font: 'sans', display: 'montserrat', headlineWeight: 800,
  },
  // Finance, light: a ledger page in cobalt ink with green for gains and a running ticker.
  'motion/finance': {
    backdrop: 'ledger', chrome: 'ticker',
    bg: '#F4F1E8', panel: '#FFFFFF', ink: '#10213F', muted: '#5B6B82', accent: '#1F4FD8', accent2: '#0E9F6E',
    marker: 'rgba(31, 79, 216, .14)', line: 'rgba(16, 33, 63, .12)', onAccent: '#FFFFFF',
    font: 'sans', display: 'montserrat', headlineWeight: 800,
  },
  // Markets, dark: a trading screen with a green and red pair.
  'motion/finance-dark': {
    backdrop: 'ledger', chrome: 'ticker',
    bg: '#07110F', panel: '#0F1C19', ink: '#E8F3EF', muted: '#8FA8A0', accent: '#19E68C', accent2: '#FF4D6D',
    marker: 'rgba(25, 230, 140, .18)', line: 'rgba(232, 243, 239, .1)', onAccent: '#032015',
    font: 'sans', display: 'montserrat', headlineWeight: 800,
  },
  // Sport: a floodlit night pitch, lime and red, condensed type and a scoreboard bug.
  'motion/sports': {
    backdrop: 'stadium', chrome: 'scorebug', captions: 'pop', enter: 'punch', cut: 5, sfx: 'whip',
    bg: '#0A0F0D', panel: '#141C18', ink: '#F5F7F2', muted: '#9DB0A4', accent: '#C6FF3D', accent2: '#FF3B3B',
    marker: 'rgba(198, 255, 61, .2)', line: 'rgba(245, 247, 242, .12)', onAccent: '#0A0F0D',
    font: 'sans', display: 'barlow', headlineWeight: 800,
  },
  // Travel: a postcard, coral and teal, an airmail border and a stamp.
  'motion/travel': {
    backdrop: 'postcard', chrome: 'stamp', enter: 'drift', cut: 10, sfx: 'pageTurn',
    bg: '#F6EFE2', panel: '#FFFDF7', ink: '#23343B', muted: '#6F7B7D', accent: '#E2674A', accent2: '#2A8C8C',
    marker: 'rgba(226, 103, 74, .18)', line: 'rgba(35, 52, 59, .14)', onAccent: '#FFFFFF',
    font: 'sans', display: 'fraunces', headlineWeight: 800,
  },
  // Cars: a dark showroom, a spotlight on the floor, champagne and a speed gauge.
  'motion/auto': {
    backdrop: 'showroom', chrome: 'gauge', enter: 'punch', cut: 7,
    bg: '#0D0E10', panel: '#17191C', ink: '#F1F1EE', muted: '#9A9C9F', accent: '#D9B779', accent2: '#6FA8DC',
    marker: 'rgba(217, 183, 121, .2)', line: 'rgba(241, 241, 238, .12)', onAccent: '#14110A',
    font: 'sans', display: 'montserrat', headlineWeight: 800,
  },
  // Property and architecture: warm stone, bronze, thin type over drafting lines.
  'motion/estate': {
    backdrop: 'blueprint', enter: 'drift', cut: 10,
    bg: '#F2EEE8', panel: '#FAF8F4', ink: '#1E1E1C', muted: '#77736C', accent: '#A2763F', accent2: '#4F6D7A',
    marker: 'rgba(162, 118, 63, .18)', line: 'rgba(30, 30, 28, .12)', onAccent: '#FFFFFF',
    font: 'sans', display: 'josefin', headlineWeight: 600,
  },
  // Beauty: plum and espresso, champagne gold and rose over moving silk.
  'motion/beauty': {
    backdrop: 'silk', enter: 'drift', cut: 12,
    bg: '#2A1620', panel: '#3A2130', ink: '#F7EDE6', muted: '#CDB5B0', accent: '#E2C08D', accent2: '#E8A0B4',
    marker: 'rgba(226, 192, 141, .2)', line: 'rgba(247, 237, 230, .12)', onAccent: '#2A1620',
    font: 'sans', display: 'cormorant', headlineWeight: 700,
  },
  // Selling a product: a sunlit studio corner, terracotta for the offer, green for the proof.
  'motion/product': {
    backdrop: 'studio', enter: 'punch', cut: 6, sfx: 'whip',
    bg: '#F3E9DC', panel: '#FFF9F1', ink: '#2B1D14', muted: '#7D6656', accent: '#D2552B', accent2: '#2E6B5E',
    marker: 'rgba(210, 85, 43, .18)', line: 'rgba(43, 29, 20, .12)', onAccent: '#FFFFFF',
    font: 'sans', display: 'fraunces', headlineWeight: 800,
  },
  // Whiteboard: marker strokes on a clean board, red and blue markers.
  'motion/whiteboard': {
    sketchy: true, backdrop: 'whiteboard', sfx: 'pageTurn',
    bg: '#FBFBF8', panel: '#FFFFFF', ink: '#1B1F2A', muted: '#5E6470', accent: '#D7263D', accent2: '#1F5FBF',
    marker: 'rgba(31, 95, 191, .16)', line: 'rgba(27, 31, 42, .16)', onAccent: '#FFFFFF',
    font: 'hand', display: 'hand', headlineWeight: 400,
  },
  // Geography and politics: a navy chart table, parchment ink and a graticule.
  'motion/atlas': {
    backdrop: 'atlas', enter: 'drift', cut: 10,
    bg: '#0C1A26', panel: '#132636', ink: '#EDE6D3', muted: '#9FB1BC', accent: '#E3A857', accent2: '#5FB3B3',
    marker: 'rgba(227, 168, 87, .2)', line: 'rgba(237, 230, 211, .12)', onAccent: '#1A1206',
    font: 'sans', display: 'playfair', headlineWeight: 800,
  },
  // Comparisons: the frame split between a blue side and an orange side.
  'motion/versus': {
    backdrop: 'split', enter: 'punch', cut: 6, sfx: 'whip',
    bg: '#121420', panel: '#1B1E2E', ink: '#F4F4F8', muted: '#A2A6BD', accent: '#3DA5FF', accent2: '#FF7A3D',
    marker: 'rgba(61, 165, 255, .2)', line: 'rgba(244, 244, 248, .12)', onAccent: '#04121F',
    font: 'sans', display: 'montserrat', headlineWeight: 800,
  },
  // Spatial flow: each scene flies in out of a starfield, as if the camera travels between steps.
  'motion/space': {
    backdrop: 'space', enter: 'depth', cut: 10,
    bg: '#05060F', panel: '#0E1130', ink: '#EEF1FF', muted: '#9CA6D6', accent: '#7CF5FF', accent2: '#B57CFF',
    marker: 'rgba(124, 245, 255, .18)', line: 'rgba(238, 241, 255, .12)', onAccent: '#031A1F',
    font: 'sans', display: 'sans', headlineWeight: 800,
  },
};

const resolved = new Map<MotionTemplateId, MotionTheme>();
const resolve = (id: MotionTemplateId): MotionTheme => {
  if (!resolved.has(id)) {
    const {font, display, ...look} = LOOKS[id];
    resolved.set(id, {
      sketchy: false, slide: false, pop: false, chrome: 'progress', captions: 'line', enter: 'fade', cut: 8, sfx: 'whoosh',
      ...look, id, font: family(font), display: family(display), mono: family('mono'),
    });
  }
  return resolved.get(id)!;
};

export const motionTheme = (templateId: string): MotionTheme => resolve(templateId in LOOKS ? templateId as MotionTemplateId : 'motion/night');

/** Colours of every look without loading fonts (tests, swatches). */
export const LOOK_TOKENS: Record<MotionTemplateId, LookTokens> = LOOKS;
