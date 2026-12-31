import { BACKDROP_THEMES } from '../engine/themes';
import { BackgroundTheme, EliminationEvent } from '../engine/types';
import { FlagAvatar } from './FlagAvatar';

interface EliminationFeedProps {
  events: EliminationEvent[];
  eliminatedCount: number;
  compact?: boolean;
  variant?: 'sidebar' | 'compact' | 'streamStrip';
  bgTheme?: BackgroundTheme;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function EliminationFeed({
  events,
  eliminatedCount,
  compact = false,
  variant,
  bgTheme = 'broadcast',
}: EliminationFeedProps) {
  const mode = variant ?? (compact ? 'compact' : 'sidebar');
  const theme = BACKDROP_THEMES[bgTheme] ?? BACKDROP_THEMES.broadcast;

  if (mode === 'streamStrip') {
    const tickerItems = events.slice(0, 4);

    return (
      <section
        aria-label="Eliminated Countries Feed"
        className={`flex flex-col justify-between backdrop-blur-md border rounded-xl px-2.5 sm:px-3.5 py-2 shadow-lg min-w-0 transition-colors ${theme.hudPanelClass}`}
      >
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <h2 className="font-display text-xs sm:text-sm font-bold tracking-wider uppercase text-slate-100">
            Eliminated
          </h2>
          <span className="font-mono-num text-[11px] sm:text-xs font-bold text-rose-400 shrink-0">
            {eliminatedCount} out
          </span>
        </div>

        {tickerItems.length === 0 ? (
          <div className="text-[11px] sm:text-xs text-slate-400 py-0.5 truncate">
            Waiting for first exit through the gate...
          </div>
        ) : (
          <div className="flex md:grid md:grid-cols-4 gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar pr-1 md:pr-0">
            {tickerItems.map((ev, idx) => (
              <div
                key={ev.id}
                className="flex items-center justify-between gap-1.5 bg-white/[0.04] border border-white/10 rounded-lg px-2 py-1 sm:px-2.5 sm:py-1.5 shrink-0 md:shrink min-w-[122px] md:min-w-0 animate-slide-fade"
                style={{ opacity: Math.max(0.55, 1 - idx * 0.12) }}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <FlagAvatar
                    code={ev.country.code}
                    name={ev.country.name}
                    colors={ev.country.colors}
                    size="sm"
                    className="w-4 h-4 sm:w-5 sm:h-5"
                  />
                  <span className="text-[11px] sm:text-xs font-medium text-slate-200 truncate">
                    {ev.country.name}
                  </span>
                </div>
                <span className="font-mono-num text-[10px] text-slate-400 shrink-0">
                  #{ev.placement}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    );
  }

  const visible = events.slice(0, mode === 'compact' ? 4 : 10);

  return (
    <section
      aria-label="Eliminated Countries Feed"
      className={`flex flex-col backdrop-blur-md border rounded-xl overflow-hidden shadow-lg transition-colors ${theme.hudPanelClass}`}
    >
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-white/10">
        <h2 className="font-display text-sm font-bold tracking-wider uppercase text-slate-100">
          Eliminated
        </h2>
        <span className="font-mono-num text-xs font-bold text-rose-400">
          {eliminatedCount} out
        </span>
      </div>

      {visible.length === 0 ? (
        <div className="px-3.5 py-4 text-xs text-slate-400">
          Waiting for first exit through the gate...
        </div>
      ) : (
        <ul className="divide-y divide-slate-800/50">
          {visible.map((ev, idx) => (
            <li
              key={ev.id}
              className="flex items-center justify-between gap-2 px-3.5 py-1.5 animate-slide-fade"
              style={{ opacity: Math.max(0.45, 1 - idx * 0.06) }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <FlagAvatar
                  code={ev.country.code}
                  name={ev.country.name}
                  colors={ev.country.colors}
                  size="sm"
                />
                <span className="text-xs font-medium text-slate-200 truncate">
                  {ev.country.name}
                </span>
              </div>
              <div className="flex items-center gap-2 font-mono-num text-[11px] text-slate-400 shrink-0">
                <span>#{ev.placement}</span>
                <span aria-hidden="true">·</span>
                <span>{formatTime(ev.eliminatedAtSec)}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
