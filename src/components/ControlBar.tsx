import { useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Shuffle,
  Volume2,
  VolumeX,
  EyeOff,
  SlidersHorizontal,
  ChevronDown,
} from 'lucide-react';
import { BACKDROP_THEMES } from '../engine/themes';
import { BackgroundTheme, FlagCountPreset, GamePhase, GameSettings } from '../engine/types';

interface ControlBarProps {
  settings: GameSettings;
  phase: GamePhase;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onTogglePlay: () => void;
  onRestart: () => void;
  onShuffle: () => void;
  onToggleStreamMode: () => void;
}

const FLAG_PRESETS: { value: FlagCountPreset; label: string }[] = [
  { value: 50, label: '50' },
  { value: 100, label: '100' },
  { value: 195, label: '195 UN' },
  { value: 999, label: 'All 253' },
];

const BG_THEMES: { value: BackgroundTheme; label: string }[] = [
  { value: 'broadcast', label: 'Broadcast Dark' },
  { value: 'aurora', label: 'Aurora Grid' },
  { value: 'crimson', label: 'Crimson Arena' },
  { value: 'emerald', label: 'Emerald Studio' },
];

export function ControlBar({
  settings,
  phase,
  onUpdateSettings,
  onTogglePlay,
  onRestart,
  onShuffle,
  onToggleStreamMode,
}: ControlBarProps) {
  const isPlaying = phase === 'PLAYING';
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const activeTheme = BACKDROP_THEMES[settings.bgTheme] ?? BACKDROP_THEMES.broadcast;

  return (
    <div className={`shrink-0 w-full backdrop-blur-md border-t px-2.5 sm:px-5 py-2 sm:py-2.5 z-20 overflow-hidden transition-colors ${activeTheme.hudBarClass}`}>
      <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-2 sm:gap-2.5">
        {/* Primary Playback Row (compact and non-overflowing on phone) */}
        <div className="w-full md:w-auto flex flex-wrap items-center justify-between md:justify-start gap-1.5 sm:gap-2">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <div
              role="group"
              aria-label="Automation Mode"
              className="flex items-center p-0.5 sm:p-1 bg-slate-950/60 border border-white/10 rounded-lg"
            >
              <button
                type="button"
                onClick={() => onUpdateSettings({ mode: 'auto' })}
                className={`min-h-[32px] sm:min-h-[34px] px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  settings.mode === 'auto'
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                Auto 24/7
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ mode: 'manual' })}
                className={`min-h-[32px] sm:min-h-[34px] px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  settings.mode === 'manual'
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                Manual
              </button>
            </div>

            <button
              type="button"
              onClick={onTogglePlay}
              className="min-h-[34px] sm:min-h-[40px] flex items-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 text-[11px] sm:text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlaying ? 'Pause' : 'Start'}</span>
            </button>

            <button
              type="button"
              onClick={onRestart}
              aria-label="Restart Round"
              className="min-h-[34px] sm:min-h-[40px] flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-semibold rounded-lg bg-slate-800/90 text-slate-100 hover:bg-slate-700 border border-slate-700/80 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Restart</span>
            </button>

            <button
              type="button"
              onClick={onShuffle}
              aria-label="Shuffle Flags"
              className="min-h-[34px] sm:min-h-[40px] flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-semibold rounded-lg bg-slate-800/90 text-slate-100 hover:bg-slate-700 border border-slate-700/80 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Shuffle</span>
            </button>
          </div>

          {/* Mobile Quick Actions + Collapsible Drawer Toggle */}
          <div className="flex md:hidden items-center gap-1.5">
            <button
              type="button"
              onClick={() => onUpdateSettings({ muted: !settings.muted })}
              aria-label={settings.muted ? 'Unmute Audio' : 'Mute Audio'}
              className="min-h-[34px] flex items-center justify-center px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-slate-800/90 text-slate-100 border border-slate-700/80 cursor-pointer"
            >
              {settings.muted ? (
                <VolumeX className="w-3.5 h-3.5 text-rose-400" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-sky-400" />
              )}
            </button>

            <button
              type="button"
              onClick={onToggleStreamMode}
              title="Stream Mode (H)"
              className="min-h-[34px] flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg bg-slate-800/90 text-slate-100 border border-slate-700/80 whitespace-nowrap cursor-pointer"
            >
              <EyeOff className="w-3.5 h-3.5" />
              <span>Stream</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileDrawerOpen((v) => !v)}
              aria-expanded={mobileDrawerOpen}
              className={`min-h-[34px] flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                mobileDrawerOpen
                  ? 'bg-sky-500/20 text-sky-300 border-sky-400/40'
                  : 'bg-slate-800/90 text-slate-200 border-slate-700/80'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Tune</span>
              <ChevronDown
                className={`w-3 h-3 transition-transform ${
                  mobileDrawerOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
          </div>
        </div>

        {/* Presets & Sliders: Inline on Desktop/Tablet, Scrollable Drawer on Narrow Phones */}
        <div
          className={`${
            mobileDrawerOpen ? 'flex' : 'hidden'
          } md:flex w-full md:w-auto max-h-[24dvh] md:max-h-none overflow-y-auto clean-scroll flex-wrap items-center gap-2 sm:gap-3 pt-1.5 md:pt-0 border-t border-white/10 md:border-t-0`}
        >
          {/* Flag Count Preset */}
          <div className="flex items-center gap-1.5 max-w-full min-w-0">
            <span className="text-[11px] font-medium text-slate-400 whitespace-nowrap shrink-0">
              Flags:
            </span>
            <div className="flex items-center p-0.5 sm:p-1 bg-slate-950/60 border border-white/10 rounded-lg overflow-x-auto no-scrollbar max-w-full">
              {FLAG_PRESETS.map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => onUpdateSettings({ flagCount: preset.value })}
                  className={`min-h-[28px] sm:min-h-[30px] px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    settings.flagCount === preset.value
                      ? 'bg-slate-700/90 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Backdrop Preset Switcher */}
          <div className="flex items-center gap-1.5 max-w-full min-w-0">
            <span className="text-[11px] font-medium text-slate-400 whitespace-nowrap shrink-0">
              Backdrop:
            </span>
            <div
              role="group"
              aria-label="Backdrop Theme"
              className="flex items-center p-0.5 sm:p-1 bg-slate-950/60 border border-white/10 rounded-lg overflow-x-auto no-scrollbar max-w-full"
            >
              {BG_THEMES.map((theme) => (
                <button
                  key={theme.value}
                  type="button"
                  onClick={() => onUpdateSettings({ bgTheme: theme.value })}
                  className={`min-h-[28px] sm:min-h-[30px] px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    settings.bgTheme === theme.value
                      ? 'bg-sky-500/25 text-sky-300 border border-sky-400/30'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  {theme.label}
                </button>
              ))}
            </div>
          </div>

          {/* Physics Tuners */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <label className="flex items-center gap-1.5 text-[11px] sm:text-xs text-slate-300 whitespace-nowrap">
              <span className="text-slate-400">Ring Speed</span>
              <input
                type="range"
                min="0.2"
                max="3.2"
                step="0.1"
                value={settings.ringSpeed}
                onChange={(e) => onUpdateSettings({ ringSpeed: Number(e.target.value) })}
                className="studio-slider w-16 sm:w-20"
              />
              <span className="font-mono-num text-[11px] text-sky-400 w-8">
                {settings.ringSpeed.toFixed(1)}x
              </span>
            </label>

            <label className="flex items-center gap-1.5 text-[11px] sm:text-xs text-slate-300 whitespace-nowrap">
              <span className="text-slate-400">Gap</span>
              <input
                type="range"
                min="14"
                max="45"
                step="1"
                value={settings.gapDegrees}
                onChange={(e) => onUpdateSettings({ gapDegrees: Number(e.target.value) })}
                className="studio-slider w-16 sm:w-20"
              />
              <span className="font-mono-num text-[11px] text-sky-400 w-7">
                {settings.gapDegrees}°
              </span>
            </label>

            <label className="flex items-center gap-1.5 text-[11px] sm:text-xs text-slate-300 whitespace-nowrap">
              <span className="text-slate-400">Gravity</span>
              <input
                type="range"
                min="100"
                max="560"
                step="20"
                value={settings.gravity}
                onChange={(e) => onUpdateSettings({ gravity: Number(e.target.value) })}
                className="studio-slider w-16 sm:w-20"
              />
              <span className="font-mono-num text-[11px] text-sky-400 w-8">
                {Math.round((settings.gravity / 270) * 100)}%
              </span>
            </label>
          </div>
        </div>

        {/* Desktop Audio & Stream Mode */}
        <div className="hidden md:flex items-center gap-2">
          <button
            type="button"
            onClick={() => onUpdateSettings({ muted: !settings.muted })}
            title="Mute or Unmute Audio (M)"
            className="min-h-[40px] flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-slate-800/90 text-slate-100 hover:bg-slate-700 border border-slate-700/80 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {settings.muted ? (
              <VolumeX className="w-3.5 h-3.5 text-rose-400" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 text-sky-400" />
            )}
            <span>{settings.muted ? 'Muted' : 'Sound'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleStreamMode}
            title="Hide Controls for Clean Stream (H)"
            className="min-h-[40px] flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-slate-800/90 text-slate-100 hover:bg-slate-700 border border-slate-700/80 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <EyeOff className="w-3.5 h-3.5" />
            <span>Stream Mode</span>
          </button>
        </div>
      </div>
    </div>
  );
}
