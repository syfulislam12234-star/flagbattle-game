export interface CountryInfo {
  code: string; // lowercase ISO 3166-1 alpha-2 (e.g. 'us', 'jp', 'br', 'gb-eng')
  name: string;
  isUN: boolean;
  colors: [string, string, string?]; // Fallback stripe palette if offline
}

export type GameMode = 'auto' | 'manual';

export type GamePhase =
  | 'COUNTDOWN'
  | 'TITLE_MENU'
  | 'PLAYING'
  | 'PAUSED'
  | 'WINNER';

export type FlagCountPreset = 50 | 100 | 195 | 999; // 999 = All (250+)

export type BackgroundTheme = 'broadcast' | 'aurora' | 'crimson' | 'emerald';

export interface GameSettings {
  mode: GameMode;
  flagCount: FlagCountPreset;
  ringSpeed: number; // radians per second (default ~1.05)
  gapDegrees: number; // opening angle in degrees (default ~22, range 14 - 45)
  gravity: number; // normalized gravity strength (default ~270)
  restitution: number; // bounciness 0.4 - 0.98 (default ~0.90)
  muted: boolean;
  bgTheme: BackgroundTheme;
}

export interface EliminationEvent {
  id: number;
  country: CountryInfo;
  eliminatedAtSec: number;
  placement: number; // e.g., 252nd, 251st...
}

export interface LeaderboardEntry {
  code: string;
  name: string;
  wins: number;
  lastWonAt: number;
}

export interface SimulationStats {
  remaining: number;
  total: number;
  elapsedSec: number;
  isFinalShowdown: boolean;
  isAntiStuckActive: boolean;
  effectiveGapDegrees: number;
  effectiveRingSpeed: number;
}
