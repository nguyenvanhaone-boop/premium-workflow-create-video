/**
 * A photo filling the whole frame (a real person, place or event) that slowly
 * zooms and pans for the whole scene, the Ken Burns way, with big words over a
 * dark fade at the bottom. The words are always light, whatever the look, so
 * they read on any photo. Without a photo the scene becomes a title card.
 */
import React from 'react';
import {AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame} from 'remotion';
import {Headline, MotionProvider, Reveal, useEnter, useMotion} from './primitives';
import {TitleScene} from './scenes';
import type {PhotoVisual} from './types';

export const photoSrc = (src: string) => (src.startsWith('http') ? src : staticFile(src));

/** Drawn by SceneFrame outside the safe-area padding, so the photo reaches the edges. */
export function PhotoScene({v, pad, top, bottom}: {v: PhotoVisual; pad: number; top: number; bottom: number}) {
  const motion = useMotion();
  const {theme, u, wide, scene, index} = motion;
  const frame = useCurrentFrame();
  const show = useEnter(0);
  if (!v.image) {
    return <AbsoluteFill style={{padding: `${top}px ${pad}px ${bottom}px`}}><TitleScene v={{kind: 'title', headline: v.headline, sub: v.caption}}/></AbsoluteFill>;
  }
  const t = interpolate(frame, [0, Math.max(1, scene.durationFrames)], [0, 1], {extrapolateRight: 'clamp'});
  // Zoom in on even scenes and out on odd ones, panning the other way each time, so cuts never repeat a move.
  const zoom = index % 2 ? 1.22 - 0.12 * t : 1.08 + 0.14 * t;
  const pan = (index % 2 ? 1 : -1) * (2.5 - 5 * t);
  const origin = v.image.focus === 'top' ? 'center 22%' : 'center center';
  const light = {...theme, ink: '#FFFFFF', muted: 'rgba(255,255,255,.86)'};
  return <AbsoluteFill style={{opacity: show}}>
    <Img src={photoSrc(v.image.src)} style={{width: '100%', height: '100%', objectFit: 'cover', objectPosition: origin, transformOrigin: origin, transform: `scale(${zoom}) translateX(${pan}%)`}}/>
    <AbsoluteFill style={{background: `linear-gradient(180deg, rgba(0,0,0,.42) 0%, transparent 22%, transparent ${wide ? 38 : 45}%, rgba(0,0,0,.82) 100%)`}}/>
    <div style={{position: 'absolute', top: top - 30 * u, right: pad, padding: `${4 * u}px ${12 * u}px`, borderRadius: 8 * u, background: 'rgba(0,0,0,.5)',
      color: '#fff', fontFamily: 'sans-serif', fontSize: 18 * u, maxWidth: wide ? '40%' : '70%', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}}>Ảnh: {v.image.credit}</div>
    <div style={{position: 'absolute', left: pad, right: wide ? '38%' : pad, bottom, display: 'grid', gap: 18 * u, textShadow: '0 4px 24px rgba(0,0,0,.55)'}}>
      <MotionProvider value={{...motion, theme: light}}>
        {v.person && <Reveal delay={4}><span style={{display: 'inline-block', padding: `${6 * u}px ${18 * u}px`, borderRadius: 999, background: theme.accent, color: theme.onAccent,
          fontSize: 30 * u, fontWeight: 800, textShadow: 'none'}}>{v.person}</span></Reveal>}
        <Headline text={v.headline} phrase={v.highlight} size={wide ? 84 : 92} delay={8}/>
        {v.caption && <Reveal delay={22}><div style={{fontSize: 38 * u * (theme.sketchy ? 1.1 : 1), lineHeight: 1.35, color: light.muted}}>{v.caption}</div></Reveal>}
      </MotionProvider>
    </div>
  </AbsoluteFill>;
}
