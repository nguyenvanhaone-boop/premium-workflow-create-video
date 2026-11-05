/**
 * Data contract for the Kinora Motion templates (motion/*, listed in MOTION_TEMPLATES; looks in theme.ts).
 *
 * The n8n Motion Director picks one `kind` per scene and fills its data; the
 * renderer in this folder draws it. No code is generated per video. The same
 * contract is checked on the server by scripts/ui-motion.mjs before rendering,
 * so keep the two in sync when a kind changes.
 */

import type {TraceAlgorithm} from './trace-steps';

export const MOTION_TEMPLATES = [
  'motion/paper', 'motion/night', 'motion/lecture', 'motion/lecture-light', 'motion/pop', 'motion/magazine',
  'motion/cinema', 'motion/cinema-light', 'motion/calm', 'motion/podcast', 'motion/finance', 'motion/finance-dark',
  'motion/sports', 'motion/travel', 'motion/auto', 'motion/estate', 'motion/beauty', 'motion/product',
  'motion/whiteboard', 'motion/atlas', 'motion/versus', 'motion/space',
] as const;
export type MotionTemplateId = (typeof MOTION_TEMPLATES)[number];

/**
 * Optional sync point: a word or short phrase taken verbatim from the scene's
 * narration. The item appears when that phrase is spoken (see timing.ts).
 */
type Cue = {cue?: string};
/**
 * A photo or an AI drawing fetched by the pipeline. `src` is a path under
 * public/ or an http URL. `focus: 'top'` keeps the upper part in frame when the
 * picture is cropped, where a portrait has the face.
 */
export type SceneImage = {src: string; credit: string; focus?: 'top'};
/** Optional picture shown beside the scene's words. */
type Picture = {image?: SceneImage};

/** `icon` (optional) is drawn large above the headline so opening and closing cards are not text only. */
export type TitleVisual = {kind: 'title'; headline: string; sub?: string; highlight?: string; icon?: string} & Picture;
export type StepsVisual = {kind: 'steps'; headline: string; items: ({label: string; detail?: string; icon?: string} & Cue)[]};
export type IconsVisual = {kind: 'icons'; headline: string; items: ({icon: string; label: string} & Cue)[]};
export type StatVisual = {kind: 'stat'; headline: string; value: number; prefix?: string; suffix?: string; label: string; context?: string} & Picture;
export type QuoteVisual = {kind: 'quote'; text: string; author?: string; highlight?: string} & Picture;
/** `image.src` is a path under public/ (fetched by the pipeline) or an http URL. */
export type ImageVisual = {kind: 'image'; headline: string; caption?: string; image?: SceneImage};
/**
 * A photo filling the whole frame, slowly zooming and panning (Ken Burns), with
 * big words over it: for real people, places and events. `person` is who the
 * photo shows when it is a real person (the pipeline only uses found photos for them).
 */
export type PhotoVisual = {kind: 'photo'; headline: string; highlight?: string; caption?: string; person?: string; image?: SceneImage};
export type EndingVisual = {kind: 'ending'; headline: string; sub?: string; icon?: string} & Picture;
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
/**
 * An algorithm run line by line on a small input: array cells with pointers,
 * the code with the running line lit, and the variables. The run is computed
 * by trace-steps.ts. `values` (and `target`) feed the array algorithms; `s`
 * and `t` feed is-subsequence.
 */
export type TraceVisual = {kind: 'trace'; headline: string; algorithm: TraceAlgorithm; values?: number[]; target?: number; s?: string; t?: string};
/**
 * A question with 2–4 answers: the viewer gets a short countdown, then the
 * right answer lights up. `cue` (a phrase of the answer as spoken) times the reveal.
 */
export type QuizVisual = {kind: 'quiz'; headline: string; options: string[]; answer: number; explain?: string} & Cue & Picture;
/** One entry of a countdown list ("5 lý do…"): a big rank number, out of `total`. */
export type RankVisual = {kind: 'rank'; headline: string; rank: number; total: number; detail?: string; icon?: string} & Picture;
/** A common belief checked: the stamp says whether it holds, then the fact appears. `cue` times the stamp. */
export type MythVisual = {kind: 'myth'; myth: string; truth: string; verdict: 'false' | 'true' | 'partly'} & Cue & Picture;
/** A spot on a diagram grid, in cells: [x, y] with y pointing up from the bottom-left corner. */
export type DiagramAt = [number, number];
export type DiagramTone = 'ink' | 'accent' | 'accent2' | 'muted';
/**
 * One element of a diagram. `cell` is a pixel centred on a grid point (`outline`
 * for a candidate, `fill` for a chosen one); `measure` is a dimension bracket
 * beside a segment (a distance such as d₁); `text` writes `label` at a spot;
 * `polygon` is a closed shape through 3–6 corners. The Director may also ask
 * for a square on an edge, which the server turns into a polygon.
 */
export type DiagramItem = (
  | {type: 'point'; at: DiagramAt; label?: string}
  | {type: 'cell'; at: DiagramAt; label?: string; style?: 'fill' | 'outline'}
  | {type: 'text'; at: DiagramAt; label: string}
  | {type: 'line'; from: DiagramAt; to: DiagramAt; label?: string; dashed?: boolean}
  | {type: 'arrow' | 'measure' | 'box'; from: DiagramAt; to: DiagramAt; label?: string}
  | {type: 'polygon'; points: DiagramAt[]; label?: string}
) & {tone?: DiagramTone} & Cue;
/**
 * Geometry drawn from data on a w×h grid: points, lines that draw themselves,
 * pixels, distances, arrows and boxes, each appearing when its cue is spoken.
 * `note` sums up the picture once everything is on screen (or at `cue`).
 */
export type DiagramVisual = {kind: 'diagram'; headline: string; grid: {w: number; h: number; lines?: boolean}; axes?: boolean; items: DiagramItem[]; note?: string} & Cue;
/**
 * A derivation written line by line, as on a board: each line appears when
 * its cue is spoken and the newest is the bright one; `result` closes it in a
 * box. Maths is plain Unicode text (Δx, d₁, ≥, ²), not LaTeX.
 */
export type FormulaVisual = {kind: 'formula'; headline: string; lines: ({expr: string; note?: string} & Cue)[]; result?: {expr: string; label?: string} & Cue};
/**
 * A rule with 2–3 branches ("if p < 0 then go straight"): each branch lights
 * up when its cue is spoken while the others dim. `subject` names what is tested.
 */
export type RuleVisual = {kind: 'rule'; headline: string; subject?: string; cases: ({when: string; then: string; detail?: string} & Cue)[]};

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
  | TitleVisual | StepsVisual | IconsVisual | StatVisual | QuoteVisual | ImageVisual | PhotoVisual | EndingVisual | FlowVisual | SortVisual
  | TraceVisual | QuizVisual | RankVisual | MythVisual | DiagramVisual | FormulaVisual | RuleVisual
  | ChartVisual | MapVisual | CompareVisual | TimelineVisual;
export type MotionKind = MotionVisual['kind'];

export type MotionScene = {
  type: 'hook' | 'body' | 'ending';
  startFrame: number;
  durationFrames: number;
  audioSegment?: {start: number; end: number; text: string};
  /** Where the scene's content comes from, e.g. "CG.3 – 2D Graphics · trang 12"; the lecture look prints it under the scene. */
  source?: string;
  motion: MotionVisual;
};

export type Word = {word: string; start: number; end: number};

/**
 * Icons the Director may name (lucide-react). Anything else falls back to a
 * neutral icon, so a model typo never breaks a render. Shared with the n8n
 * workflow builder, which lists them in the Director prompt.
 */
export {MOTION_ICONS} from '../../../shared/motion-icons.mjs';
