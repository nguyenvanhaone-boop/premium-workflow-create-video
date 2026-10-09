import React from 'react';

export const C = {
  bg: '#07111f',
  panel: '#0d1b2d',
  panel2: '#10243a',
  text: '#f3f7fb',
  muted: '#9db0c5',
  blue: '#38a9ff',
  blue2: '#7bd4ff',
  orange: '#ff9a4d',
  green: '#63e6be',
  line: '#214362',
  red: '#ff7676',
};

export const FONT = 'Avenir Next, Trebuchet MS, sans-serif';
export const MONO = 'SFMono-Regular, Menlo, Monaco, Consolas, monospace';

export const Grid: React.FC<{opacity?: number}> = ({opacity = 0.45}) => (
  <div
    style={{
      position: 'absolute', inset: 0, opacity,
      backgroundImage: `linear-gradient(${C.line} 1px, transparent 1px), linear-gradient(90deg, ${C.line} 1px, transparent 1px)`,
      backgroundSize: '48px 48px',
      maskImage: 'linear-gradient(to bottom, black, transparent 78%)',
    }}
  />
);

export const Label: React.FC<{children: React.ReactNode; color?: string}> = ({children, color = C.blue2}) => (
  <div style={{fontFamily: MONO, fontSize: 18, letterSpacing: 2.5, textTransform: 'uppercase', color}}>{children}</div>
);

export const Title: React.FC<{children: React.ReactNode; size?: number}> = ({children, size = 58}) => (
  <div style={{fontFamily: FONT, fontSize: size, lineHeight: 1.08, fontWeight: 800, color: C.text, letterSpacing: -1.5}}>{children}</div>
);

export const Panel: React.FC<React.HTMLAttributes<HTMLDivElement> & {accent?: string}> = ({children, accent = C.blue, style, ...rest}) => (
  <div {...rest} style={{background: 'linear-gradient(135deg, #10243acc, #0a1626ee)', border: `1px solid ${C.line}`, borderRadius: 18, boxShadow: `0 18px 50px #0007, inset 0 1px 0 #ffffff0a`, ...style}}>{children}</div>
);

export const CodePanel: React.FC<{code: string; highlight?: number[]; x?: number; y?: number; w?: number; h?: number; fontSize?: number}> = ({code, highlight = [], x = 70, y = 230, w = 1120, h = 560, fontSize = 23}) => {
  const lines = code.split('\n');
  return <Panel style={{position: 'absolute', left: x, top: y, width: w, height: h, padding: 26, boxSizing: 'border-box', overflow: 'hidden'}}>
    <div style={{fontFamily: MONO, fontSize, lineHeight: 1.55, color: '#cfe3f5'}}>
      {lines.map((line, i) => <div key={`${i}-${line}`} style={{whiteSpace: 'pre', padding: '1px 10px', borderLeft: `4px solid ${highlight.includes(i + 1) ? C.orange : 'transparent'}`, background: highlight.includes(i + 1) ? `${C.orange}22` : 'transparent', color: highlight.includes(i + 1) ? '#fff1df' : '#cfe3f5'}}>{line || ' '}</div>)}
    </div>
  </Panel>;
};

export const Node: React.FC<{x: number; y: number; title: string; subtitle: string; accent?: string}> = ({x, y, title, subtitle, accent = C.blue}) => (
  <Panel style={{position: 'absolute', left: x, top: y, width: 300, padding: '24px 22px', borderColor: `${accent}88`}}>
    <div style={{fontFamily: FONT, fontSize: 28, fontWeight: 800, color: C.text}}>{title}</div>
    <div style={{fontFamily: MONO, fontSize: 15, color: accent, marginTop: 8}}>{subtitle}</div>
  </Panel>
);

export const Arrow: React.FC<{x1: number; y1: number; x2: number; y2: number; progress?: number; color?: string; dashed?: boolean}> = ({x1, y1, x2, y2, progress = 1, color = C.blue, dashed = false}) => {
  const dx = x2 - x1; const dy = y2 - y1; const len = Math.sqrt(dx * dx + dy * dy);
  const angle = Math.atan2(dy, dx) * 180 / Math.PI;
  return <div style={{position: 'absolute', left: x1, top: y1, width: len * progress, height: 4, background: color, transformOrigin: '0 50%', transform: `rotate(${angle}deg)`, boxShadow: `0 0 18px ${color}aa`, borderTop: dashed ? `3px dashed ${color}` : undefined}} />;
};

export const Packet: React.FC<{x: number; y: number; text: string; color?: string; scale?: number}> = ({x, y, text, color = C.orange, scale = 1}) => (
  <div style={{position: 'absolute', left: x, top: y, transform: `scale(${scale})`, transformOrigin: 'center', padding: '9px 14px', borderRadius: 9, background: `${color}22`, border: `1px solid ${color}`, color, fontFamily: MONO, fontSize: 18, fontWeight: 700, boxShadow: `0 0 24px ${color}44`}}>{text}</div>
);

export const StatusDot: React.FC<{x: number; y: number; color: string}> = ({x, y, color}) => <div style={{position: 'absolute', left: x, top: y, width: 12, height: 12, borderRadius: 99, background: color, boxShadow: `0 0 18px ${color}`}} />;
