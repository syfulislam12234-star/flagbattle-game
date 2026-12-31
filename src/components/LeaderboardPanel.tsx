import { Trophy, RotateCcw } from 'lucide-react';
import { COUNTRIES } from '../data/countries';
import { BACKDROP_THEMES } from '../engine/themes';
import { BackgroundTheme, LeaderboardEntry } from '../engine/types';
import { FlagAvatar } from './FlagAvatar';

interface LeaderboardPanelProps {
  entries: LeaderboardEntry[];
  recentWinners: LeaderboardEntry[];
  onClearHistory: () => void;
  compact?: boolean;
  variant?: 'sidebar' | 'compact' | 'streamStrip';
  bgTheme?: BackgroundTheme;
}

const COUNTRY_LOOKUP = new Map(COUNTRIES.map((c) => [c.code, c]));

export function LeaderboardPanel({
  entries,
  recentWinners,
  onClearHistory,
  compact = false,
  variant,
  bgTheme = 'broadcast',
}: LeaderboardPanelProps) {
  const mode = variant ?? (compact ? 'compact' : 'sidebar');
  const theme = BACKDROP_THEMES[bgTheme] ?? BACKDROP_THEMES.broadcast;
  const sorted = [...entries].sort((a, b) => b.wins - a.wins || b.lastWonAt - a.lastWonAt);

  if (mode === 'streamStrip') {
    const topItems = sorted.slice(0, 4);
    const recentItems = recentWinners.slice(0, 4);

    return (
      <section
        aria-label="Top Winners"
        className={`flex flex-col justify-between backdrop-blur-md border rounded-xl px-2.5 sm:px-3.5 py-2 shadow-lg min-w-0 transition-colors ${theme.hudPanelClass}`}
      >
        <div className="flex items-center justify-between gap-2 mb-1.5 min-w-0">
          <div className="flex items-center gap-1.5 shrink-0">
            <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <h2 className="font-display text-xs sm:text-sm font-bold tracking-wider uppercase text-slate-100 whitespace-nowrap">
              Top Winners
            </h2>
          </div>
          {recentItems.length > 0 && (
            <div className="flex items-center gap-1.5 min-w-0 flex-1 justify-end overflow-hidden">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 shrink-0">
                Recent
              </span>
              <div className="flex items-center gap-1.5 min-w-0 overflow-x-auto no-scrollbar pr-1">
                {recentItems.map((w, idx) => {
                  const info = COUNTRY_LOOKUP.get(w.code);
                  return (
                    <div
                      key={`${w.code}-${w.lastWonAt}-${idx}`}
                      className="flex items-center gap-1 bg-white/5 border border-white/10 rounded-md px-1.5 py-0.5 shrink-0"
                    >
                      <FlagAvatar
                        code={w.code}
                        name={w.name}
                        colors={info?.colors}
                        size="sm"
                        className="w-3.5 h-3.5 sm:w-4 sm:h-4"
                      />
                      <span className="text-[10px] font-medium text-slate-200 max-w-[64px] truncate">
                        {w.name}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {topItems.length === 0 ? (
          <div className="text-[11px] sm:text-xs text-slate-400 py-0.5 truncate">
            No champions crowned yet. First winner will appear here.
          </div>
        ) : (
          <div className="flex md:grid md:grid-cols-4 gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar pr-1 md:pr-0">
            {topItems.map((entry, idx) => {
              const info = COUNTRY_LOOKUP.get(entry.code);
              return (
                <div
                  key={entry.code}
                  className="flex items-center justify-between gap-1.5 bg-white/[0.04] border border-white/10 rounded-lg px-2 py-1 sm:px-2.5 sm:py-1.5 shrink-0 md:shrink min-w-[116px] md:min-w-0"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`font-mono-num text-[10px] sm:text-[11px] font-bold shrink-0 ${
                        idx === 0
                          ? 'text-amber-400'
                          : idx === 1
                          ? 'text-slate-300'
                          : idx === 2
                          ? 'text-amber-600'
                          : 'text-slate-500'
                      }`}
                    >
                      #{idx + 1}
                    </span>
                    <FlagAvatar
                      code={entry.code}
                      name={entry.name}
                      colors={info?.colors}
                      size="sm"
                      className="w-4 h-4 sm:w-5 sm:h-5"
                    />
                    <span className="text-[11px] sm:text-xs font-medium text-slate-100 truncate">
                      {entry.name}
                    </span>
                  </div>
                  <span className={`font-mono-num text-[10px] sm:text-[11px] font-bold shrink-0 ${theme.hudAccentText}`}>
                    {entry.wins}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    );
  }

  const topList = sorted.slice(0, mode === 'compact' ? 4 : 8);

  return (
    <section
      aria-label="Live Leaderboard and Recent Winners"
      className={`flex flex-col backdrop-blur-md border rounded-xl overflow-hidden shadow-lg transition-colors ${theme.hudPanelClass}`}
    >
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-white/10">
        <div className="flex items-center gap-2">
          <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
          <h2 className="font-display text-sm font-bold tracking-wider uppercase text-slate-100">
            Top Winners
          </h2>
        </div>
        {entries.length > 0 && mode !== 'compact' && (
          <button
            type="button"
            onClick={onClearHistory}
            title="Clear saved leaderboard"
            className="flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-400 hover:text-slate-100 transition-colors rounded cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        )}
      </div>

      {topList.length === 0 ? (
        <div className="px-3.5 py-4 text-xs text-slate-400">
          No champions crowned yet. First winner will appear here.
        </div>
      ) : (
        <ul className="divide-y divide-slate-800/50">
          {topList.map((entry, idx) => {
            const info = COUNTRY_LOOKUP.get(entry.code);
            return (
              <li
                key={entry.code}
                className="flex items-center justify-between gap-2.5 px-3.5 py-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`font-mono-num text-xs font-bold w-4 text-right shrink-0 ${
                      idx === 0
                        ? 'text-amber-400'
                        : idx === 1
                        ? 'text-slate-300'
                        : idx === 2
                        ? 'text-amber-600'
                        : 'text-slate-500'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <FlagAvatar
                    code={entry.code}
                    name={entry.name}
                    colors={info?.colors}
                    size="sm"
                  />
                  <span className="text-xs font-medium text-slate-100 truncate">
                    {entry.name}
                  </span>
                </div>
                <span className={`font-mono-num text-xs font-bold shrink-0 ${theme.hudAccentText}`}>
                  {entry.wins} {entry.wins === 1 ? 'win' : 'wins'}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {recentWinners.length > 0 && mode !== 'compact' && (
        <div className="border-t border-white/10 px-3.5 py-2.5 bg-slate-950/40">
          <div className="text-[11px] font-medium text-slate-400 mb-1.5">
            Recent Champions
          </div>
          <div className="flex flex-col gap-1.5">
            {recentWinners.slice(0, 3).map((w, idx) => {
              const info = COUNTRY_LOOKUP.get(w.code);
              return (
                <div
                  key={`${w.code}-${w.lastWonAt}-${idx}`}
                  className="flex items-center gap-2 text-xs text-slate-300"
                >
                  <FlagAvatar
                    code={w.code}
                    name={w.name}
                    colors={info?.colors}
                    size="sm"
                    className="w-5 h-5"
                  />
                  <span className="truncate">{w.name}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
