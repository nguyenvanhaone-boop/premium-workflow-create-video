/**
 * Building blocks every Kinora Motion scene uses: the per-scene context, entry
 * animations, shapes that draw themselves (hand-drawn on paper, clean at
 * night), marker highlights and icons. Member scenes should be built from
 * these so both looks stay consistent.
 */
import React, {createContext, useContext, useMemo} from 'react';
import {interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import rough from 'roughjs';
import {icons, Sparkles} from 'lucide-react';
import type {MotionTheme} from './theme';
import type {MotionScene, Word} from './types';
import {itemFrames} from './timing';

export type MotionContextValue = {
  theme: MotionTheme;
  scene: MotionScene;
  index: number;
  words: readonly Word[];
  /** Design unit: 1 at 1080 px on the short side, so 720p and wide frames scale cleanly. */
  u: number;
  wide: boolean;
  /** Width in px available to the scene inside the safe area. */
  inner: number;
  /** Height in px available to the scene inside the safe area (between the progress bar and the captions). */
  innerHeight: number;
};

const MotionContext = createContext<MotionContextValue | null>(null);
export const MotionProvider = MotionContext.Provider;

export function useMotion() {
  const value = useContext(MotionContext);
  if (!value) throw new Error('useMotion() must be used inside a Kinora Motion scene.');
  return value;
}

/** 0 → 1 spring that starts `delay` frames into the scene. */
export function useEnter(delay = 0, stiff = false) {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  return spring({frame: frame - delay, fps, config: stiff ? {damping: 14, mass: 0.6} : {damping: 200, mass: 0.7}});
}

/** Linear 0 → 1 over `duration` frames, for strokes that draw themselves. */
export function useDraw(delay = 0, duration = 24) {
  const frame = useCurrentFrame();
  return interpolate(frame, [delay, delay + duration], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
}

/** Frames (from the scene start) at which each item appears, following its cue when spoken. */
export function useItemFrames(items: readonly {cue?: string}[]) {
  const {scene, words} = useMotion();
  const {fps} = useVideoConfig();
  return useMemo(() => itemFrames(items, scene, words, fps), [items, scene, words, fps]);
}

export function Reveal({delay = 0, from = 36, children, style}: {delay?: number; from?: number; children: React.ReactNode; style?: React.CSSProperties}) {
  const p = useEnter(delay);
  return <div style={{...style, opacity: p, transform: `translateY(${(1 - p) * from}px)`}}>{children}</div>;
}

// ─── Shapes ──────────────────────────────────────────────────────────────────

const generator = rough.generator();
type Drawable = ReturnType<typeof generator.rectangle>;
type ShapeProps = {progress: number; color?: string; width?: number; fill?: string; seed?: number};

/** Renders a rough.js drawable (sketchy) or the equivalent clean path, drawn up to `progress`. */
function Strokes({build, clean, progress, color, width = 3, fill, seed = 1}: ShapeProps & {build: (options: object) => Drawable; clean: string}) {
  const {theme} = useMotion();
  const stroke = color ?? theme.ink;
  const paths = useMemo(() => theme.sketchy
    ? generator.toPaths(build({seed, roughness: 1.4, bowing: 1.2, stroke, strokeWidth: width, ...(fill ? {fill, fillStyle: 'hachure', hachureGap: 9, fillWeight: width * 0.6} : {})}))
    : [{d: clean, stroke, strokeWidth: width, fill: fill ?? 'none'}], [theme.sketchy, build, clean, stroke, width, fill, seed]);
  return <>{paths.map((path, i) => <path key={i} d={path.d} pathLength={1} fill={theme.sketchy ? 'none' : path.fill} fillOpacity={progress}
    stroke={path.stroke === 'none' ? (fill ?? stroke) : path.stroke} strokeWidth={path.strokeWidth} strokeLinecap="round" strokeLinejoin="round"
    strokeDasharray={1} strokeDashoffset={1 - progress}/>)}</>;
}

export function SketchRect({x, y, w, h, r = 18, ...props}: ShapeProps & {x: number; y: number; w: number; h: number; r?: number}) {
  const build = useMemo(() => (o: object) => generator.rectangle(x, y, w, h, o), [x, y, w, h]);
  const clean = `M${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h - r}Q${x + w},${y + h} ${x + w - r},${y + h}H${x + r}Q${x},${y + h} ${x},${y + h - r}V${y + r}Q${x},${y} ${x + r},${y}Z`;
  return <Strokes build={build} clean={clean} {...props}/>;
}

export function SketchCircle({cx, cy, d, ...props}: ShapeProps & {cx: number; cy: number; d: number}) {
  const build = useMemo(() => (o: object) => generator.circle(cx, cy, d, o), [cx, cy, d]);
  const r = d / 2;
  return <Strokes build={build} clean={`M${cx - r},${cy}a${r},${r} 0 1,0 ${d},0a${r},${r} 0 1,0 ${-d},0`} {...props}/>;
}

export function SketchLine({x1, y1, x2, y2, arrow = false, ...props}: ShapeProps & {x1: number; y1: number; x2: number; y2: number; arrow?: boolean}) {
  const head = useMemo(() => {
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const size = 22;
    return [angle - 0.45, angle + 0.45].map((a) => [x2 - size * Math.cos(a), y2 - size * Math.sin(a)]);
  }, [x1, y1, x2, y2]);
  const build = useMemo(() => (o: object) => arrow
    ? generator.linearPath([[x1, y1], [x2, y2], head[0] as [number, number], [x2, y2], head[1] as [number, number]], o)
    : generator.line(x1, y1, x2, y2, o), [x1, y1, x2, y2, arrow, head]);
  const clean = `M${x1},${y1}L${x2},${y2}` + (arrow ? `M${head[0][0]},${head[0][1]}L${x2},${y2}L${head[1][0]},${head[1][1]}` : '');
  return <Strokes build={build} clean={clean} {...props}/>;
}

/** An open polyline through `points` (line charts, routes). */
export function SketchPath({points, ...props}: ShapeProps & {points: [number, number][]}) {
  const key = points.map((p) => p.join(',')).join(' ');
  const build = useMemo(() => (o: object) => generator.linearPath(points, o), [key]);
  const clean = points.map(([x, y], i) => `${i ? 'L' : 'M'}${x},${y}`).join('');
  return <Strokes build={build} clean={clean} {...props}/>;
}

/** Full-size SVG layer in scene units; children use the same 0..width/height space. */
export function Canvas({width, height, children, style}: {width: number; height: number; children: React.ReactNode; style?: React.CSSProperties}) {
  return <svg viewBox={`0 0 ${width} ${height}`} width="100%" style={{overflow: 'visible', ...style}}>{children}</svg>;
}

// ─── Text ────────────────────────────────────────────────────────────────────

/** Text with one phrase swept by a marker (paper) or glow band (night) once `progress` runs. */
export function Highlighted({text, phrase, progress}: {text: string; phrase?: string; progress: number}) {
  const {theme} = useMotion();
  const at = phrase ? text.toLowerCase().indexOf(phrase.toLowerCase()) : -1;
  if (!phrase || at < 0) return <>{text}</>;
  const mark = text.slice(at, at + phrase.length);
  // A background sweep (not an overlay) so the mark follows the phrase when it wraps onto two lines.
  return <>{text.slice(0, at)}<span style={{color: theme.sketchy ? theme.ink : theme.accent, backgroundImage: `linear-gradient(${theme.marker}, ${theme.marker})`, backgroundRepeat: 'no-repeat',
    backgroundPosition: theme.sketchy ? '0 90%' : '0 50%', backgroundSize: `${progress * 100}% ${theme.sketchy ? '55%' : '100%'}`, borderRadius: '0.2em', boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone', padding: '0 0.06em'}}>{mark}</span>{text.slice(at + phrase.length)}</>;
}

export function Headline({text, phrase, size = 92, delay = 0}: {text: string; phrase?: string; size?: number; delay?: number}) {
  const {theme, u, wide} = useMotion();
  const p = useEnter(delay);
  const mark = useDraw(delay + 14, 16);
  return <div style={{fontFamily: theme.display, fontWeight: theme.headlineWeight, fontSize: size * (wide ? 1.1 : 1) * u * (theme.sketchy ? 1.12 : 1),
    lineHeight: 1.08, letterSpacing: theme.sketchy ? 0 : '-.02em', color: theme.ink, opacity: p, transform: `translateY(${(1 - p) * 30}px)`}}>
    <Highlighted text={text} phrase={phrase} progress={mark}/>
  </div>;
}

// ─── Icons ───────────────────────────────────────────────────────────────────

export function MotionIcon({name, size, color, stroke = 2}: {name?: string; size: number; color?: string; stroke?: number}) {
  const {theme} = useMotion();
  const Icon = (name && icons[name as keyof typeof icons]) || Sparkles;
  return <Icon size={size} color={color ?? theme.accent} strokeWidth={stroke}/>;
}
