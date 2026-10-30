/**
 * Data contract for the Kinora Motion templates (motion/paper, motion/night).
 *
 * The n8n Motion Director picks one `kind` per scene and fills its data; the
 * renderer in this folder draws it. No code is generated per video. The same
 * contract is checked on the server by scripts/ui-motion.mjs before rendering,
 * so keep the two in sync when a kind changes.
 */

export const MOTION_TEMPLATES = ['motion/paper', 'motion/night'] as const;
export type MotionTemplateId = (typeof MOTION_TEMPLATES)[number];

/**
 * Optional sync point: a word or short phrase taken verbatim from the scene's
 * narration. The item appears when that phrase is spoken (see timing.ts).
 */
type Cue = {cue?: string};

/** `icon` (optional) is drawn large above the headline so opening and closing cards are not text only. */
export type TitleVisual = {kind: 'title'; headline: string; sub?: string; highlight?: string; icon?: string};
export type StepsVisual = {kind: 'steps'; headline: string; items: ({label: string; detail?: string; icon?: string} & Cue)[]};
export type IconsVisual = {kind: 'icons'; headline: string; items: ({icon: string; label: string} & Cue)[]};
export type StatVisual = {kind: 'stat'; headline: string; value: number; prefix?: string; suffix?: string; label: string; context?: string};
export type QuoteVisual = {kind: 'quote'; text: string; author?: string; highlight?: string};
/** `image.src` is a path under public/ (fetched by the pipeline) or an http URL. */
export type ImageVisual = {kind: 'image'; headline: string; caption?: string; image?: {src: string; credit: string}};
export type EndingVisual = {kind: 'ending'; headline: string; sub?: string; icon?: string};
/**
 * A process: boxes joined by arrows that draw themselves, then a token keeps
 * travelling along them. `cycle` closes the loop from the last box to the first.
 */
export type FlowVisual = {kind: 'flow'; headline: string; layout: 'line' | 'cycle'; items: ({label: string; icon?: string} & Cue)[]};
/**
 * A sorting algorithm run on a few example numbers. The steps are computed by
 * sort-steps.ts, never by the model, so the animation is always a correct run.
 */
export type SortVisual = {kind: 'sort'; headline: string; algorithm: 'bubble' | 'selection' | 'insertion'; values: number[]};

// ─── Scene kinds owned by team members (see docs/motion/) ────────────────────
// Each has a placeholder renderer in placeholders.tsx until its owner ships it.

/** Thái: animated bar or line chart. */
export type ChartVisual = {kind: 'chart'; headline: string; chart: 'bar' | 'line'; unit?: string; points: {label: string; value: number}[]};
/** Lâm: world map with highlighted countries. `countries` are English names, e.g. "Vietnam". */
export type MapVisual = {kind: 'map'; headline: string; countries: {name: string; label?: string}[]; note?: string};
/** Duy: two sides compared point by point. */
export type CompareVisual = {kind: 'compare'; headline: string; highlight?: string; left: {label: string; items: string[]}; right: {label: string; items: string[]}};
/** Khang: dated milestones along a line. */
export type TimelineVisual = {kind: 'timeline'; headline: string; items: ({when: string; label: string} & Cue)[]};

export type MotionVisual =
  | TitleVisual | StepsVisual | IconsVisual | StatVisual | QuoteVisual | ImageVisual | EndingVisual | FlowVisual | SortVisual
  | ChartVisual | MapVisual | CompareVisual | TimelineVisual;
export type MotionKind = MotionVisual['kind'];

export type MotionScene = {
  type: 'hook' | 'body' | 'ending';
  startFrame: number;
  durationFrames: number;
  audioSegment?: {start: number; end: number; text: string};
  motion: MotionVisual;
};

export type Word = {word: string; start: number; end: number};

/**
 * Icons the Director may name (lucide-react). Anything else falls back to a
 * neutral icon, so a model typo never breaks a render. Shared with the n8n
 * workflow builder, which lists them in the Director prompt.
 */
export {MOTION_ICONS} from '../../../shared/motion-icons.mjs';
