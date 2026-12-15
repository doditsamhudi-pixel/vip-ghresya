import { useState } from 'react';
import { Globe } from 'lucide-react';
import { getCountryFlagUrl } from '../utils/countryFlag';

interface CountryFlagProps {
  country?: string | null;
  flagUrl?: string | null;
  size?: 'xs' | 'sm' | 'md';
  rounded?: 'full' | 'sm';
}

export function CountryFlag({
  country,
  flagUrl,
  size = 'sm',
  rounded = 'sm',
}: CountryFlagProps) {
  const [failed, setFailed] = useState(false);
  const src = getCountryFlagUrl(country, flagUrl);

  const dim =
    size === 'xs'
      ? 'h-3.5 w-4.5'
      : size === 'md'
        ? 'h-6 w-6'
        : 'h-4 w-5';
  const radius = rounded === 'full' ? 'rounded-full' : 'rounded-[3px]';

  if (!src || failed) {
    return (
      <span
        aria-hidden="true"
        className={`${dim} ${radius} shrink-0 bg-[#161D26] border border-[#1E2631] inline-flex items-center justify-center text-[#6B7280]`}
      >
        <Globe className="h-2.5 w-2.5" />
      </span>
    );
  }

  return (
    <span
      className={`${dim} ${radius} shrink-0 overflow-hidden border border-[#1E2631] bg-[#0B0F14] inline-flex items-center justify-center`}
    >
      <img
        src={src}
        alt={country || 'Bendera'}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover"
      />
    </span>
  );
}
