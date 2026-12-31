import { Trophy, Play } from 'lucide-react';
import { CountryInfo, GameMode } from '../engine/types';
import { FlagAvatar } from './FlagAvatar';

interface WinnerOverlayProps {
  winner: CountryInfo;
  roundNumber: number;
  elapsedSec: number;
  totalWins: number;
  mode: GameMode;
  autoResetRemaining: number;
  autoResetDuration: number;
  onNextRound: () => void;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function WinnerOverlay({
  winner,
  roundNumber,
  elapsedSec,
  totalWins,
  mode,
  autoResetRemaining,
  autoResetDuration,
  onNextRound,
}: WinnerOverlayProps) {
  const progressPct = Math.max(0, Math.min(100, (autoResetRemaining / autoResetDuration) * 100));

  return (
    <div
      role="dialog"
      aria-label={`Round ${roundNumber} Winner: ${winner.name}`}
      className="w-full h-full flex items-center justify-center p-3 sm:p-4 pointer-events-auto"
    >
      <div className="animate-pop-in w-full max-w-sm sm:max-w-md max-h-[65dvh] overflow-y-auto clean-scroll bg-slate-950/75 backdrop-blur-xl border border-amber-400/45 rounded-2xl p-4 sm:p-8 text-center shadow-2xl">
        <div className="inline-flex items-center gap-1.5 text-amber-400 font-display text-xs sm:text-sm font-bold tracking-widest uppercase mb-2.5 sm:mb-4">
          <Trophy className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          <span>Round {roundNumber} Champion</span>
        </div>

        <div className="flex justify-center mb-3 sm:mb-5">
          <div className="relative">
            <FlagAvatar
              code={winner.code}
              name={winner.name}
              colors={winner.colors}
              size="xl"
              className="border-4 border-amber-400/80 shadow-lg"
            />
          </div>
        </div>

        <h2 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white mb-1.5 sm:mb-2">
          {winner.name}
        </h2>

        <div className="flex items-center justify-center flex-wrap gap-2 text-xs sm:text-sm text-slate-300 font-mono-num mb-4 sm:mb-6">
          <span>{winner.code.toUpperCase()}</span>
          <span aria-hidden="true">·</span>
          <span>Survived {formatDuration(elapsedSec)}</span>
          <span aria-hidden="true">·</span>
          <span>{totalWins} {totalWins === 1 ? 'Total Win' : 'Total Wins'}</span>
        </div>

        {mode === 'auto' ? (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span>Next round starting automatically</span>
              <span className="font-mono-num font-bold text-amber-400">
                {Math.ceil(autoResetRemaining)}s
              </span>
            </div>
            <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-amber-400 transition-[width] duration-75 ease-linear"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <button
              type="button"
              onClick={onNextRound}
              className="mt-2 inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 text-xs font-semibold text-slate-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Start Next Round Now</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onNextRound}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-lg font-bold tracking-wide uppercase transition-colors cursor-pointer whitespace-nowrap"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Play Next Round</span>
          </button>
        )}
      </div>
    </div>
  );
}
