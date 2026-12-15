import { useState } from 'react';

interface TeamBadgeProps {
  name: string;
  logo?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

export function TeamBadge({ name, logo, size = 'sm' }: TeamBadgeProps) {
  const [failed, setFailed] = useState(false);

  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

  const dim =
    size === 'xs'
      ? 'h-4 w-4 text-[8px] rounded-[4px]'
      : size === 'md'
        ? 'h-8 w-8 text-[11px] rounded-lg'
        : size === 'lg'
          ? 'h-10 w-10 text-xs rounded-xl'
          : 'h-5 w-5 text-[9px] rounded-md';

  if (!logo || failed) {
    return (
      <span
        aria-hidden="true"
        className={`${dim} shrink-0 bg-[#171E27] border border-[#1E2631] flex items-center justify-center font-mono font-semibold text-[#9CA3AF] select-none`}
      >
        {initials || 'FC'}
      </span>
    );
  }

  return (
    <span
      className={`${dim} shrink-0 bg-[#0D131A] border border-[#1E2631] flex items-center justify-center overflow-hidden p-0.5`}
    >
      <img
        src={logo}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        style={{ filter: 'drop-shadow(0 0 2px rgba(255,255,255,0.4))' }}
        className="h-full w-full object-contain"
      />
    </span>
  );
}
