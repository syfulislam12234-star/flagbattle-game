import { BackgroundTheme } from './types';

export interface BackdropPalette {
  diagStart: string;
  diagMid: string;
  diagEnd: string;
  radialCenter: string;
  radialMid: string;
  bloomTopLeft: string;
  bloomRight: string;
  bloomBottom: string;
  gridStroke: string;
  gridAccent: string;
  arenaGlow: string;
  bokehColor: string;
  hudPanelClass: string;
  hudBarClass: string;
  hudAccentText: string;
}

export const BACKDROP_THEMES: Record<BackgroundTheme, BackdropPalette> = {
  broadcast: {
    diagStart: '#0d2142',
    diagMid: '#09152b',
    diagEnd: '#040814',
    radialCenter: 'rgba(24, 58, 112, 0.72)',
    radialMid: 'rgba(13, 30, 62, 0.35)',
    bloomTopLeft: 'rgba(56, 189, 248, 0.30)',
    bloomRight: 'rgba(139, 92, 246, 0.25)',
    bloomBottom: 'rgba(20, 184, 166, 0.22)',
    gridStroke: 'rgba(148, 197, 255, 0.085)',
    gridAccent: 'rgba(56, 189, 248, 0.14)',
    arenaGlow: 'rgba(56, 189, 248, 0.20)',
    bokehColor: '125, 211, 252',
    hudPanelClass: 'bg-slate-950/48 border-sky-400/25 shadow-sky-950/40',
    hudBarClass: 'bg-slate-950/52 border-sky-400/25',
    hudAccentText: 'text-sky-400',
  },
  aurora: {
    diagStart: '#0a2d47',
    diagMid: '#081f38',
    diagEnd: '#040b18',
    radialCenter: 'rgba(14, 78, 112, 0.74)',
    radialMid: 'rgba(11, 44, 74, 0.36)',
    bloomTopLeft: 'rgba(34, 211, 238, 0.34)',
    bloomRight: 'rgba(59, 130, 246, 0.28)',
    bloomBottom: 'rgba(167, 139, 250, 0.24)',
    gridStroke: 'rgba(103, 232, 249, 0.095)',
    gridAccent: 'rgba(34, 211, 238, 0.16)',
    arenaGlow: 'rgba(34, 211, 238, 0.22)',
    bokehColor: '103, 232, 249',
    hudPanelClass: 'bg-cyan-950/42 border-cyan-300/30 shadow-cyan-950/40',
    hudBarClass: 'bg-cyan-950/48 border-cyan-300/30',
    hudAccentText: 'text-cyan-300',
  },
  crimson: {
    diagStart: '#300f24',
    diagMid: '#1c0b19',
    diagEnd: '#08040b',
    radialCenter: 'rgba(78, 20, 48, 0.74)',
    radialMid: 'rgba(42, 12, 30, 0.36)',
    bloomTopLeft: 'rgba(244, 63, 94, 0.32)',
    bloomRight: 'rgba(245, 158, 11, 0.25)',
    bloomBottom: 'rgba(192, 38, 211, 0.22)',
    gridStroke: 'rgba(253, 164, 175, 0.085)',
    gridAccent: 'rgba(251, 113, 133, 0.15)',
    arenaGlow: 'rgba(244, 63, 94, 0.20)',
    bokehColor: '253, 164, 175',
    hudPanelClass: 'bg-rose-950/42 border-rose-400/30 shadow-rose-950/40',
    hudBarClass: 'bg-rose-950/48 border-rose-400/30',
    hudAccentText: 'text-rose-300',
  },
  emerald: {
    diagStart: '#0a2d27',
    diagMid: '#071f1c',
    diagEnd: '#030a0c',
    radialCenter: 'rgba(14, 72, 60, 0.74)',
    radialMid: 'rgba(9, 44, 39, 0.36)',
    bloomTopLeft: 'rgba(16, 185, 129, 0.32)',
    bloomRight: 'rgba(56, 189, 248, 0.24)',
    bloomBottom: 'rgba(45, 212, 191, 0.22)',
    gridStroke: 'rgba(110, 231, 183, 0.085)',
    gridAccent: 'rgba(52, 211, 153, 0.15)',
    arenaGlow: 'rgba(16, 185, 129, 0.21)',
    bokehColor: '110, 231, 183',
    hudPanelClass: 'bg-emerald-950/42 border-emerald-400/30 shadow-emerald-950/40',
    hudBarClass: 'bg-emerald-950/48 border-emerald-400/30',
    hudAccentText: 'text-emerald-300',
  },
};
