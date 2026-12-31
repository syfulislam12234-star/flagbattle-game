import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eye, Play, Flame, Zap } from 'lucide-react';
import { soundEngine } from './audio/soundEngine';
import { ControlBar } from './components/ControlBar';
import { EliminationFeed } from './components/EliminationFeed';
import { LeaderboardPanel } from './components/LeaderboardPanel';
import { WinnerOverlay } from './components/WinnerOverlay';
import { COUNTRIES, UN_COUNTRIES } from './data/countries';
import { flagCache } from './engine/flagLoader';
import { BattleRoyaleEngine } from './engine/physicsEngine';
import { BACKDROP_THEMES } from './engine/themes';
import {
  CountryInfo,
  EliminationEvent,
  FlagCountPreset,
  GamePhase,
  GameSettings,
  LeaderboardEntry,
  SimulationStats,
} from './engine/types';

const STORAGE_LEADERBOARD = 'wfbr_leaderboard_v1';
const STORAGE_RECENT = 'wfbr_recent_winners_v1';
const STORAGE_ROUND = 'wfbr_round_number_v1';
const STORAGE_SETTINGS = 'wfbr_settings_v2';

const AUTO_COUNTDOWN_SEC = 5;
const WINNER_DISPLAY_SEC = 3;

const DEFAULT_SETTINGS: GameSettings = {
  mode: 'auto',
  flagCount: 999,
  ringSpeed: 1.05,
  gapDegrees: 22,
  gravity: 270,
  restitution: 0.9,
  muted: false,
  bgTheme: 'broadcast',
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function getCountriesForPreset(preset: FlagCountPreset): CountryInfo[] {
  if (preset === 999) return COUNTRIES;
  if (preset === 195) return UN_COUNTRIES;
  const pool = [...COUNTRIES];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, preset);
}

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function App() {
  const [settings, setSettings] = useState<GameSettings>(() => {
    const saved = loadJson<Partial<GameSettings>>(STORAGE_SETTINGS, {});
    const rawGap = typeof saved.gapDegrees === 'number' ? saved.gapDegrees : DEFAULT_SETTINGS.gapDegrees;
    const clampedGap = rawGap > 45 ? DEFAULT_SETTINGS.gapDegrees : Math.max(14, Math.min(45, rawGap));
    return {
      ...DEFAULT_SETTINGS,
      ...saved,
      gapDegrees: clampedGap,
    };
  });

  const [roundNumber, setRoundNumber] = useState<number>(() =>
    Math.max(1, loadJson<number>(STORAGE_ROUND, 1))
  );

  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>(() =>
    loadJson<LeaderboardEntry[]>(STORAGE_LEADERBOARD, [])
  );

  const [recentWinners, setRecentWinners] = useState<LeaderboardEntry[]>(() =>
    loadJson<LeaderboardEntry[]>(STORAGE_RECENT, [])
  );

  const [phase, setPhase] = useState<GamePhase>(() =>
    settings.mode === 'auto' ? 'COUNTDOWN' : 'TITLE_MENU'
  );
  const [countdownSec, setCountdownSec] = useState<number>(AUTO_COUNTDOWN_SEC);
  const [winnerCountdownSec, setWinnerCountdownSec] = useState<number>(WINNER_DISPLAY_SEC);
  const [streamMode, setStreamMode] = useState<boolean>(false);

  const [stats, setStats] = useState<SimulationStats>({
    remaining: COUNTRIES.length,
    total: COUNTRIES.length,
    elapsedSec: 0,
    isFinalShowdown: false,
    isAntiStuckActive: false,
    effectiveGapDegrees: settings.gapDegrees,
    effectiveRingSpeed: settings.ringSpeed,
  });

  const [eliminations, setEliminations] = useState<EliminationEvent[]>([]);
  const [winnerData, setWinnerData] = useState<{
    country: CountryInfo;
    elapsedSec: number;
    totalWins: number;
  } | null>(null);

  const [preloadProgress, setPreloadProgress] = useState<{ loaded: number; total: number }>({
    loaded: 0,
    total: COUNTRIES.length,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageBoxRef = useRef<HTMLDivElement | null>(null);
  const streamStripRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BattleRoyaleEngine | null>(null);
  const elimCounterRef = useRef<number>(0);

  // Refs for callbacks inside physics engine
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  // Persist settings, round, leaderboard
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SETTINGS, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ROUND, String(roundNumber));
    } catch {
      // Ignore
    }
  }, [roundNumber]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_LEADERBOARD, JSON.stringify(leaderboard));
    } catch {
      // Ignore
    }
  }, [leaderboard]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_RECENT, JSON.stringify(recentWinners));
    } catch {
      // Ignore
    }
  }, [recentWinners]);

  // Preload all 253 CDN flags once on mount
  useEffect(() => {
    flagCache.preloadAll(COUNTRIES, (loaded, total) => {
      setPreloadProgress({ loaded, total });
    });
  }, []);

  // Unlock Web Audio on first user interaction anywhere
  useEffect(() => {
    const unlock = () => {
      soundEngine.unlock();
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  const startFreshMatch = useCallback(
    (autoPlay: boolean, nextRoundIncrement = false) => {
      const engine = engineRef.current;
      if (!engine) return;

      if (nextRoundIncrement) {
        setRoundNumber((r) => r + 1);
      }

      const pool = getCountriesForPreset(settingsRef.current.flagCount);
      setEliminations([]);
      setWinnerData(null);
      setWinnerCountdownSec(WINNER_DISPLAY_SEC);
      engine.setupMatch(pool);

      if (autoPlay) {
        engine.setPlaying(true);
        setPhase('PLAYING');
      } else {
        engine.setPlaying(false);
        setPhase('TITLE_MENU');
      }
    },
    []
  );

  // Initialize Canvas & Physics Engine
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new BattleRoyaleEngine(canvas, settingsRef.current, {
      onStats: (nextStats) => {
        setStats(nextStats);
      },
      onElimination: (country, placement, elapsedSec) => {
        const id = ++elimCounterRef.current;
        setEliminations((prev) => {
          const next = [{ id, country, placement, eliminatedAtSec: elapsedSec }, ...prev];
          return next.slice(0, 24);
        });
      },
      onWinner: (winner, elapsedSec) => {
        const now = Date.now();
        let updatedWins = 1;

        setLeaderboard((prev) => {
          const existing = prev.find((e) => e.code === winner.code);
          if (existing) {
            updatedWins = existing.wins + 1;
            return prev.map((e) =>
              e.code === winner.code ? { ...e, wins: updatedWins, lastWonAt: now } : e
            );
          }
          updatedWins = 1;
          return [...prev, { code: winner.code, name: winner.name, wins: 1, lastWonAt: now }];
        });

        setRecentWinners((prev) => {
          const next = [{ code: winner.code, name: winner.name, wins: 1, lastWonAt: now }, ...prev];
          return next.slice(0, 8);
        });

        setWinnerData({ country: winner, elapsedSec, totalWins: updatedWins });
        setWinnerCountdownSec(WINNER_DISPLAY_SEC);
        setPhase('WINNER');
      },
    });

    engineRef.current = engine;
    const initialPool = getCountriesForPreset(settingsRef.current.flagCount);
    engine.setupMatch(initialPool);
    engine.setPlaying(false);
    engine.startLoop();

    const handleResize = () => {
      engine.resize();
    };

    const resizeObserver = new ResizeObserver(handleResize);
    if (containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
      resizeObserver.disconnect();
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  // Sync settings to engine dynamically
  useEffect(() => {
    engineRef.current?.updateSettings(settings);
  }, [settings]);

  // Sync Stream Mode & exact stage box insets/size so arena stays centered above bottom strip
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setStreamMode(streamMode);

    const updateClearance = () => {
      if (!streamMode || !containerRef.current || !stageBoxRef.current) {
        engine.setStageMetrics(null);
      } else {
        const containerRect = containerRef.current.getBoundingClientRect();
        const stageRect = stageBoxRef.current.getBoundingClientRect();
        if (
          containerRect.width > 10 &&
          containerRect.height > 10 &&
          stageRect.width > 10 &&
          stageRect.height > 10
        ) {
          const cs = window.getComputedStyle(stageBoxRef.current);
          const padTop = parseFloat(cs.paddingTop) || 0;
          const padBottom = parseFloat(cs.paddingBottom) || 0;
          const padLeft = parseFloat(cs.paddingLeft) || 0;
          const padRight = parseFloat(cs.paddingRight) || 0;

          const topInset = Math.max(0, stageRect.top - containerRect.top + padTop);
          const bottomInset = Math.max(0, containerRect.bottom - stageRect.bottom + padBottom);
          const stageWidth = Math.max(0, stageRect.width - padLeft - padRight);
          const stageHeight = Math.max(0, stageRect.height - padTop - padBottom);

          if (
            stageWidth >= 120 &&
            stageHeight >= 120 &&
            topInset + bottomInset < containerRect.height - 100
          ) {
            engine.setStageMetrics({
              topInset,
              bottomInset,
              stageWidth,
              stageHeight,
            });
          } else {
            engine.setStageMetrics(null);
          }
        } else {
          engine.setStageMetrics(null);
        }
      }
      engine.resize();
    };

    updateClearance();
    const raf = requestAnimationFrame(updateClearance);
    const settleTimer = window.setTimeout(updateClearance, 60);
    let ro: ResizeObserver | null = null;
    if (streamMode) {
      ro = new ResizeObserver(updateClearance);
      if (streamStripRef.current) ro.observe(streamStripRef.current);
      if (stageBoxRef.current) ro.observe(stageBoxRef.current);
      if (containerRef.current) ro.observe(containerRef.current);
    }
    window.addEventListener('resize', updateClearance);
    window.addEventListener('orientationchange', updateClearance);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(settleTimer);
      window.removeEventListener('resize', updateClearance);
      window.removeEventListener('orientationchange', updateClearance);
      ro?.disconnect();
    };
  }, [streamMode]);

  // Initial 5-second Auto Mode Countdown
  useEffect(() => {
    if (phase !== 'COUNTDOWN') return;
    if (settings.mode !== 'auto') {
      setPhase('TITLE_MENU');
      return;
    }

    if (countdownSec <= 0) {
      engineRef.current?.setPlaying(true);
      setPhase('PLAYING');
      return;
    }

    const timer = window.setTimeout(() => {
      setCountdownSec((c) => c - 1);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [phase, countdownSec, settings.mode]);

  // 3-second Auto-Reset Countdown after Winner
  useEffect(() => {
    if (phase !== 'WINNER' || settings.mode !== 'auto') return;

    const endAt = performance.now() + WINNER_DISPLAY_SEC * 1000;
    const interval = window.setInterval(() => {
      const remaining = Math.max(0, (endAt - performance.now()) / 1000);
      setWinnerCountdownSec(remaining);
      if (remaining <= 0) {
        window.clearInterval(interval);
        startFreshMatch(true, true);
      }
    }, 50);

    return () => window.clearInterval(interval);
  }, [phase, settings.mode, startFreshMatch]);

  const handleUpdateSettings = useCallback(
    (patch: Partial<GameSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        // If flag count changed, immediately respawn arena cleanly
        if (patch.flagCount !== undefined && patch.flagCount !== prev.flagCount) {
          setTimeout(() => {
            startFreshMatch(next.mode === 'auto', false);
          }, 0);
        }
        return next;
      });
    },
    [startFreshMatch]
  );

  const handleTogglePlay = useCallback(() => {
    soundEngine.unlock();
    if (phase === 'PLAYING') {
      engineRef.current?.setPlaying(false);
      setPhase('PAUSED');
    } else if (phase === 'WINNER') {
      startFreshMatch(true, true);
    } else {
      engineRef.current?.setPlaying(true);
      setPhase('PLAYING');
    }
  }, [phase, startFreshMatch]);

  const handleRestart = useCallback(() => {
    soundEngine.unlock();
    startFreshMatch(true, false);
  }, [startFreshMatch]);

  const handleShuffle = useCallback(() => {
    soundEngine.unlock();
    engineRef.current?.shuffleVelocities();
  }, []);

  const handleClearHistory = useCallback(() => {
    setLeaderboard([]);
    setRecentWinners([]);
    setRoundNumber(1);
  }, []);

  // Global hotkeys (Space/Enter, R, H, M)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        handleRestart();
      } else if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        setStreamMode((s) => !s);
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        handleUpdateSettings({ muted: !settingsRef.current.muted });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTogglePlay, handleRestart, handleUpdateSettings]);

  const eliminatedCount = Math.max(0, stats.total - stats.remaining);
  const activeTheme = BACKDROP_THEMES[settings.bgTheme] ?? BACKDROP_THEMES.broadcast;
  const winnerTotalWins = useMemo(() => {
    if (!winnerData) return 1;
    const found = leaderboard.find((l) => l.code === winnerData.country.code);
    return found ? found.wins : winnerData.totalWins;
  }, [leaderboard, winnerData]);

  const overlayContent = (
    <>
      {(phase === 'COUNTDOWN' || phase === 'TITLE_MENU' || phase === 'PAUSED') && (
        <div className="w-full h-full flex items-center justify-center p-3 sm:p-4 pointer-events-none">
          <div className="pointer-events-auto animate-pop-in bg-slate-950/75 backdrop-blur-xl border border-sky-300/20 rounded-2xl px-5 py-4 sm:px-7 sm:py-6 text-center max-w-xs sm:max-w-sm shadow-2xl">
            <div className="font-display text-xs font-bold uppercase tracking-widest text-sky-400 mb-1">
              Round {roundNumber} · {stats.total} Nations
            </div>

            {phase === 'COUNTDOWN' ? (
              <>
                <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-white tracking-tight mb-1">
                  Match Starting
                </h2>
                <div className="font-mono-num text-4xl sm:text-5xl font-bold text-amber-400 my-2 sm:my-3">
                  {countdownSec}
                </div>
              </>
            ) : (
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white tracking-tight mb-3 sm:mb-4">
                {phase === 'PAUSED' ? 'Match Paused' : 'Ready for Drop'}
              </h2>
            )}

            <button
              type="button"
              onClick={handleTogglePlay}
              className="w-full min-h-[42px] sm:min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-display text-base sm:text-lg font-bold tracking-wide uppercase transition-colors cursor-pointer whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>
                {phase === 'PAUSED'
                  ? 'Resume Match'
                  : phase === 'COUNTDOWN'
                  ? 'Start Now'
                  : 'Start Battle'}
              </span>
            </button>

            <p className="mt-2.5 text-[10px] sm:text-[11px] text-slate-400 whitespace-nowrap">
              Space Start/Pause · R Restart · H Stream · M Mute
            </p>
          </div>
        </div>
      )}

      {phase === 'WINNER' && winnerData && (
        <WinnerOverlay
          winner={winnerData.country}
          roundNumber={roundNumber}
          elapsedSec={winnerData.elapsedSec}
          totalWins={winnerTotalWins}
          mode={settings.mode}
          autoResetRemaining={winnerCountdownSec}
          autoResetDuration={WINNER_DISPLAY_SEC}
          onNextRound={() => startFreshMatch(true, true)}
        />
      )}
    </>
  );

  return (
    <div
      className="w-screen h-dvh flex flex-col text-slate-100 overflow-hidden"
      style={{ backgroundColor: activeTheme.diagEnd }}
    >
      {/* Top Broadcast HUD Bar (hidden completely in Stream Mode) */}
      {!streamMode && (
        <header className={`shrink-0 w-full backdrop-blur-md border-b px-3 sm:px-6 py-2.5 z-20 transition-colors ${activeTheme.hudBarClass}`}>
          <div className="max-w-[1600px] mx-auto flex items-center justify-between gap-4">
            {/* Bespoke SVG Title Lockup */}
            <div className="flex items-center gap-2.5 min-w-0">
              <svg
                width="28"
                height="28"
                viewBox="0 0 32 32"
                fill="none"
                aria-hidden="true"
                className="shrink-0"
              >
                <circle
                  cx="16"
                  cy="16"
                  r="13"
                  stroke="#38bdf8"
                  strokeWidth="2.5"
                  strokeDasharray="66 16"
                  strokeLinecap="round"
                />
                <circle cx="16" cy="16" r="5" fill="#f59e0b" />
              </svg>
              <h1 className="font-display text-lg sm:text-2xl font-extrabold tracking-wide uppercase text-white whitespace-nowrap truncate">
                World Flag Battle Royale
              </h1>
            </div>

            {/* Bold Live Stream HUD Counters */}
            <div className="flex items-center gap-4 sm:gap-7 shrink-0">
              {stats.isFinalShowdown && phase === 'PLAYING' && (
                <div className="hidden sm:flex items-center gap-1.5 text-amber-400 font-display text-sm font-bold tracking-wider uppercase">
                  <Flame className="w-4 h-4" />
                  <span>Final Showdown</span>
                </div>
              )}

              {stats.isAntiStuckActive && phase === 'PLAYING' && (
                <div className="hidden md:flex items-center gap-1 text-emerald-400 font-display text-sm font-bold tracking-wider uppercase">
                  <Zap className="w-3.5 h-3.5" />
                  <span>Gate Boost</span>
                </div>
              )}

              <div className="flex items-baseline gap-1.5">
                <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold hidden sm:inline">
                  Alive
                </span>
                <span className="font-mono-num text-base sm:text-xl font-bold text-white">
                  {stats.remaining}
                  <span className="text-slate-500 text-xs sm:text-sm font-medium">
                    /{stats.total}
                  </span>
                </span>
              </div>

              <div className="flex items-baseline gap-1.5">
                <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold hidden sm:inline">
                  Round
                </span>
                <span className="font-mono-num text-base sm:text-xl font-bold text-sky-400">
                  #{roundNumber}
                </span>
              </div>

              <div className="flex items-baseline gap-1.5">
                <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold hidden sm:inline">
                  Time
                </span>
                <span className="font-mono-num text-base sm:text-xl font-bold text-slate-100">
                  {formatClock(stats.elapsedSec)}
                </span>
              </div>
            </div>
          </div>
        </header>
      )}

      {/* Main Arena + Responsive 16:9 / 9:16 Broadcast Panels */}
      <main className="flex-1 min-h-0 flex flex-col lg:flex-row lg:justify-between relative overflow-hidden">
        {/* Left Side Rail (16:9 Desktop): Live Leaderboard */}
        {!streamMode && (
          <aside className="hidden lg:flex w-64 xl:w-72 shrink-0 flex-col justify-start p-3 gap-3 z-10 overflow-y-auto clean-scroll">
            <LeaderboardPanel
              entries={leaderboard}
              recentWinners={recentWinners}
              onClearHistory={handleClearHistory}
              bgTheme={settings.bgTheme}
            />
          {preloadProgress.loaded < preloadProgress.total && (
            <div className={`px-3.5 py-2.5 backdrop-blur-md border rounded-xl text-xs text-slate-300 flex items-center justify-between font-mono-num transition-colors ${activeTheme.hudPanelClass}`}>
              <span>Caching Flags</span>
              <span className={activeTheme.hudAccentText}>
                {preloadProgress.loaded}/{preloadProgress.total}
              </span>
            </div>
          )}
          </aside>
        )}

        {/* Central Physics Canvas Viewport (pure absolute full-bleed in Stream Mode & desktop so flex flow never shifts) */}
        <div
          ref={containerRef}
          className={
            streamMode
              ? 'absolute inset-0 z-0 w-full h-full overflow-hidden'
              : 'max-lg:relative max-lg:flex-1 max-lg:min-h-[260px] w-full overflow-hidden lg:absolute lg:inset-0 lg:z-0'
          }
        >
          <canvas ref={canvasRef} className="block absolute inset-0 w-full h-full" />

          {/* Overlays in Normal Mode center inside canvas viewport */}
          {!streamMode && (
            <div className="absolute inset-0 z-20 pointer-events-none">
              {overlayContent}
            </div>
          )}
        </div>

        {/* Right Side Rail (16:9 Desktop): Eliminated Ticker */}
        {!streamMode && (
          <aside className="hidden lg:flex w-64 xl:w-72 shrink-0 flex-col justify-start p-3 gap-3 z-10 overflow-y-auto clean-scroll">
            <EliminationFeed
              events={eliminations}
              eliminatedCount={eliminatedCount}
              bgTheme={settings.bgTheme}
            />
          </aside>
        )}

        {/* Portrait / 9:16 Compact Bottom Panels (Normal Mode) */}
        {!streamMode && (
          <div className="lg:hidden shrink-0 grid grid-cols-2 gap-2 px-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] z-10">
            <LeaderboardPanel
              entries={leaderboard}
              recentWinners={recentWinners}
              onClearHistory={handleClearHistory}
              compact
              bgTheme={settings.bgTheme}
            />
            <EliminationFeed
              events={eliminations}
              eliminatedCount={eliminatedCount}
              compact
              bgTheme={settings.bgTheme}
            />
          </div>
        )}

        {/* Stream Mode Foreground: Non-Collapsing Stage Box above Capped Bottom Docked Strip */}
        {streamMode && (
          <div className="flex-1 min-h-0 w-full flex flex-col relative z-10 pointer-events-none">
            <div
              ref={stageBoxRef}
              className="flex-1 min-h-[260px] w-full relative flex items-center justify-center px-3 pt-[max(2.75rem,calc(env(safe-area-inset-top)+2.25rem))] pb-2"
            >
              {overlayContent}
            </div>

            <div
              ref={streamStripRef}
              className="shrink-0 w-full max-h-[27dvh] md:max-h-none overflow-hidden px-2.5 sm:px-3 pb-[max(0.625rem,env(safe-area-inset-bottom))] pt-1 pointer-events-auto"
            >
              <div className="max-w-[1440px] mx-auto grid grid-cols-1 md:grid-cols-2 gap-2">
                <LeaderboardPanel
                  entries={leaderboard}
                  recentWinners={recentWinners}
                  onClearHistory={handleClearHistory}
                  variant="streamStrip"
                  bgTheme={settings.bgTheme}
                />
                <EliminationFeed
                  events={eliminations}
                  eliminatedCount={eliminatedCount}
                  variant="streamStrip"
                  bgTheme={settings.bgTheme}
                />
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Collapsible Settings & Automation Control Bar */}
      {!streamMode && (
        <ControlBar
          settings={settings}
          phase={phase}
          onUpdateSettings={handleUpdateSettings}
          onTogglePlay={handleTogglePlay}
          onRestart={handleRestart}
          onShuffle={handleShuffle}
          onToggleStreamMode={() => setStreamMode(true)}
        />
      )}

      {/* Discreet Hover-Only Corner Exit Button in Stream Mode */}
      {streamMode && (
        <button
          type="button"
          onClick={() => setStreamMode(false)}
          title="Exit Stream Mode (H)"
          aria-label="Exit Stream Mode"
          className={`fixed top-3 right-3 z-30 min-h-[36px] flex items-center gap-1.5 px-3 py-1.5 rounded-lg backdrop-blur-md border text-xs font-semibold text-slate-200 opacity-15 hover:opacity-95 focus-visible:opacity-95 transition-opacity whitespace-nowrap cursor-pointer ${activeTheme.hudBarClass}`}
        >
          <Eye className="w-3.5 h-3.5" />
          <span>Controls (H)</span>
        </button>
      )}
    </div>
  );
}
