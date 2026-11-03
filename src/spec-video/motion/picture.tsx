/**
 * A scene's picture (a photo or an AI drawing from the pipeline) shown beside
 * its words: above them on tall frames, to the left on wide ones. The picture
 * slowly zooms and drifts for the whole scene so the frame never sits still,
 * and the scene inside gets the remaining space through the motion context,
 * so every scene kind lays itself out as usual.
 */
import React from 'react';
import {Img, interpolate, staticFile, useCurrentFrame} from 'remotion';
import {MotionProvider, SketchRect, useDraw, useEnter, useMotion} from './primitives';
import type {SceneImage} from './types';

type Image = SceneImage;

export function WithPicture({image, children}: {image?: Image; children: React.ReactNode}) {
  const motion = useMotion();
  if (!image) return <>{children}</>;
  const {u, inner, innerHeight} = motion;
  // Side by side unless the frame is clearly taller than wide (square frames included).
  const side = innerHeight < inner * 1.25;
  const gap = (side ? 60 : 44) * u;
  const h = side ? Math.min(innerHeight, inner * 0.42 * 1.15) : Math.min(innerHeight * 0.4, inner * 0.78);
  // A portrait above the words gets an upright card, or a wide crop would keep only the eyes.
  const w = side ? inner * 0.42 : image.focus === 'top' ? Math.min(inner, h * 0.82) : inner;
  const rest = side ? {inner: inner - w - gap, innerHeight} : {inner, innerHeight: innerHeight - h - gap};
  return <div style={{display: 'flex', flexDirection: side ? 'row' : 'column', gap, height: '100%', alignItems: 'center', justifyContent: 'center'}}>
    <PictureCard image={image} width={w} height={h}/>
    <div style={{width: rest.inner, height: rest.innerHeight, flex: 'none'}}>
      <MotionProvider value={{...motion, ...rest}}>{children}</MotionProvider>
    </div>
  </div>;
}

function PictureCard({image, width, height}: {image: Image; width: number; height: number}) {
  const {theme, u, scene, index} = useMotion();
  const frame = useCurrentFrame();
  const show = useEnter(0);
  const outline = useDraw(2, 18);
  // Slow zoom with a drift that alternates direction from scene to scene.
  const t = interpolate(frame, [0, Math.max(1, scene.durationFrames)], [0, 1], {extrapolateRight: 'clamp'});
  const zoom = 1.06 + 0.1 * t;
  const drift = (index % 2 ? -1 : 1) * 3 * t;
  const inset = theme.sketchy ? 12 * u : 0;
  return <div style={{position: 'relative', width, height, flex: 'none', opacity: show, transform: `translateY(${(1 - show) * 30}px) rotate(${theme.sketchy ? (index % 2 ? 1.2 : -1.2) : 0}deg)`}}>
    <div style={{position: 'absolute', inset, overflow: 'hidden', borderRadius: theme.sketchy ? 8 * u : 28 * u,
      boxShadow: theme.sketchy ? 'none' : `0 ${24 * u}px ${70 * u}px rgba(0,0,0,.45), 0 0 0 ${2 * u}px ${theme.line}`}}>
      <Img src={image.src.startsWith('http') ? image.src : staticFile(image.src)}
        style={{width: '100%', height: '100%', objectFit: 'cover', objectPosition: image.focus === 'top' ? 'center 22%' : undefined, transform: `scale(${zoom}) translateX(${drift}%)`}}/>
      {!theme.sketchy && <div style={{position: 'absolute', inset: 0, background: `linear-gradient(180deg, transparent 60%, ${theme.bg}66)`}}/>}
    </div>
    {theme.sketchy && <svg width={width} height={height} style={{position: 'absolute', inset: 0, overflow: 'visible'}}>
      <SketchRect x={4} y={4} w={width - 8} h={height - 8} progress={outline} color={theme.ink} width={4} seed={index + 23}/>
    </svg>}
    <div style={{position: 'absolute', right: inset + 14 * u, bottom: inset + 12 * u, padding: `${4 * u}px ${12 * u}px`, borderRadius: 8 * u,
      background: 'rgba(0,0,0,.5)', color: '#fff', fontFamily: 'sans-serif', fontSize: 18 * u, maxWidth: width * 0.8, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}}>
      {image.credit}
    </div>
  </div>;
}
