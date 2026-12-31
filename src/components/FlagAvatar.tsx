import { useState } from 'react';
import { getFlagImageUrl } from '../engine/flagLoader';

interface FlagAvatarProps {
  code: string;
  name: string;
  colors?: [string, string, string?];
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_MAP = {
  sm: 'w-6 h-6',
  md: 'w-8 h-8',
  lg: 'w-12 h-12',
  xl: 'w-20 h-20 sm:w-32 sm:h-32',
};

export function FlagAvatar({
  code,
  name,
  colors = ['#1e293b', '#475569'],
  size = 'md',
  className = '',
}: FlagAvatarProps) {
  const [failed, setFailed] = useState(false);
  const width = size === 'xl' ? 320 : size === 'lg' ? 160 : 80;

  return (
    <div
      className={`relative shrink-0 rounded-full overflow-hidden border border-white/30 bg-slate-900 ${SIZE_MAP[size]} ${className}`}
    >
      {!failed ? (
        <img
          src={getFlagImageUrl(code, width)}
          alt={`${name} flag`}
          referrerPolicy="no-referrer"
          loading="eager"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <div
          className="w-full h-full flex items-center justify-center font-display font-bold text-white uppercase tracking-wide"
          style={{
            background: `linear-gradient(180deg, ${colors[0]} 0%, ${colors[1]} 50%, ${colors[2] ?? colors[1]} 100%)`,
          }}
        >
          <span className="bg-black/45 px-1 rounded text-[0.65em] leading-none">
            {code.replace('gb-', '')}
          </span>
        </div>
      )}
    </div>
  );
}
