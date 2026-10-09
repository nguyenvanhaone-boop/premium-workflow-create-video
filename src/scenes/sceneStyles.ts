import type React from 'react';
import {loadFont} from '@remotion/google-fonts/BeVietnamPro';

export const {fontFamily} = loadFont('normal', {weights: ['400', '600', '700'], subsets: ['latin', 'vietnamese']});
export const COLORS = {bg: '#f5f8fc', ink: '#10233f', muted: '#58708f', blue: '#1687ff', cyan: '#36c7d9', coral: '#ff6b5e', gold: '#f5b942', grid: '#d9e5f2', fill: '#bfeafa', green: '#25b77a', white: '#ffffff'};
export const base: React.CSSProperties = {fontFamily, color: COLORS.ink};
export const title: React.CSSProperties = {...base, fontSize: 62, fontWeight: 700, letterSpacing: -1.5};
export const panel: React.CSSProperties = {background: '#fff', border: `2px solid ${COLORS.grid}`, borderRadius: 24, boxShadow: '0 16px 40px rgba(40,75,110,.10)'};
