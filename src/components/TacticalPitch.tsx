import { useState } from 'react';
import type { TeamLineupColumn } from '../types/football';

interface TacticalPitchProps {
  homeLineup: TeamLineupColumn;
  awayLineup: TeamLineupColumn;
}

interface PositionedPlayer {
  id: number;
  name: string;
  number: number | null;
  pos: string;
  photo?: string | null;
  fallbackPhoto?: string | null;
  xPct: number;
  yPct: number;
}

function getShortPlayerName(fullName: string): string {
  const cleaned = fullName.trim();
  if (!cleaned) return 'Pemain';
  const parts = cleaned.split(/\s+/);
  const last = parts.length > 1 ? parts[parts.length - 1] : parts[0];
  return last.length > 10 ? `${last.slice(0, 9)}.` : last;
}

function parseFormationLines(formation?: string | null): number[] {
  if (formation) {
    const nums = formation
      .split('-')
      .map((s) => Number.parseInt(s.trim(), 10))
      .filter((n) => Number.isFinite(n) && n > 0 && n <= 6);
    const total = nums.reduce((acc, n) => acc + n, 0);
    if (nums.length >= 2 && total >= 8 && total <= 10) {
      return [1, ...nums];
    }
  }
  return [1, 4, 3, 3];
}

function sortPlayersByRole(players: TeamLineupColumn['players']): TeamLineupColumn['players'] {
  const rank = (pos: string): number => {
    const p = pos.toUpperCase();
    if (p === 'G' || p === 'GK') return 0;
    if (p === 'D' || p === 'DF') return 1;
    if (p === 'M' || p === 'MF') return 2;
    if (p === 'F' || p === 'FW') return 3;
    return 2;
  };
  return [...players].slice(0, 11).sort((a, b) => rank(a.pos) - rank(b.pos));
}

function layoutTeamOnHalf(
  lineup: TeamLineupColumn,
  side: 'home' | 'away'
): { formationLabel: string; nodes: PositionedPlayer[] } {
  const ordered = sortPlayersByRole(lineup.players);
  if (ordered.length === 0) {
    return { formationLabel: lineup.formation || '4-3-3', nodes: [] };
  }

  const lines = parseFormationLines(lineup.formation);
  const formationLabel = lineup.formation || lines.slice(1).join('-');
  const nodes: PositionedPlayer[] = [];

  // Percentage coordinates inside 360x480 tactical canvas
  const startY = side === 'home' ? 8.5 : 91.5;
  const endY = side === 'home' ? 42 : 58;
  const lineCount = lines.length;

  let cursor = 0;
  for (let rowIdx = 0; rowIdx < lineCount && cursor < ordered.length; rowIdx++) {
    const isLastLine = rowIdx === lineCount - 1;
    const count = isLastLine
      ? ordered.length - cursor
      : Math.min(lines[rowIdx], ordered.length - cursor);

    const progress = lineCount > 1 ? rowIdx / (lineCount - 1) : 0;
    const yPct = startY + (endY - startY) * progress;

    for (let colIdx = 0; colIdx < count; colIdx++) {
      const player = ordered[cursor++];
      const marginPct = count >= 5 ? 11 : count === 4 ? 14 : count === 3 ? 20 : 32;
      const usablePct = 100 - marginPct * 2;
      const xPct =
        count === 1 ? 50 : marginPct + (usablePct * colIdx) / (count - 1);

      nodes.push({
        id: player.id,
        name: getShortPlayerName(player.name),
        number: player.number,
        pos: player.pos,
        photo: player.photo,
        fallbackPhoto: player.fallbackPhoto,
        xPct,
        yPct,
      });
    }
  }

  return { formationLabel, nodes };
}

function NumberedJerseySvg({
  jerseyNumber,
  side,
  isGk,
}: {
  jerseyNumber: number | string;
  side: 'home' | 'away';
  isGk: boolean;
}) {
  const fillColor = isGk ? '#F59E0B' : side === 'home' ? '#10B981' : '#2563EB';
  const collarColor = isGk ? '#B45309' : side === 'home' ? '#047857' : '#1D4ED8';
  const textColor = isGk || side === 'home' ? '#051209' : '#FFFFFF';

  return (
    <div className="relative h-8 w-8 sm:h-9 sm:w-9 flex items-center justify-center drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)]">
      <svg viewBox="0 0 36 36" className="h-full w-full" aria-hidden="true">
        <path
          d="M11.5 5.5L5 9.5L7.5 15.5L10.5 14V30.5H25.5V14L28.5 15.5L31 9.5L24.5 5.5C23 7.3 20.7 8.2 18 8.2C15.3 8.2 13 7.3 11.5 5.5Z"
          fill={fillColor}
          stroke="#080B0E"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <path
          d="M13.2 5.9C14.5 7.4 16.1 8.1 18 8.1C19.9 8.1 21.5 7.4 22.8 5.9"
          fill="none"
          stroke={collarColor}
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
      <span
        style={{ color: textColor }}
        className="absolute inset-0 flex items-center justify-center pt-1 font-mono text-[10px] font-extrabold leading-none tabular-nums"
      >
        {jerseyNumber}
      </span>
    </div>
  );
}

function PitchPlayerMarker({
  player,
  idx,
  side,
}: {
  player: PositionedPlayer;
  idx: number;
  side: 'home' | 'away';
}) {
  const [primaryFailed, setPrimaryFailed] = useState(false);
  const [fallbackFailed, setFallbackFailed] = useState(false);
  const isGk = player.pos === 'GK' || player.pos === 'G';

  const activePhotoUrl = !primaryFailed && player.photo
    ? player.photo
    : !fallbackFailed && player.fallbackPhoto && player.fallbackPhoto !== player.photo
      ? player.fallbackPhoto
      : null;

  const displayNumber = player.number ?? idx + 1;

  return (
    <div
      style={{ left: `${player.xPct}%`, top: `${player.yPct}%` }}
      className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center pointer-events-none select-none"
    >
      <div className="relative">
        {activePhotoUrl ? (
          <div
            className={`h-7 w-7 sm:h-8 sm:w-8 rounded-full border-2 overflow-hidden bg-[#080B0E] shadow-md ${
              isGk
                ? 'border-[#F59E0B]'
                : side === 'home'
                  ? 'border-[#10B981]'
                  : 'border-[#3B82F6]'
            }`}
          >
            <img
              src={activePhotoUrl}
              alt={player.name}
              referrerPolicy="no-referrer"
              onError={() => {
                if (!primaryFailed && player.photo) {
                  setPrimaryFailed(true);
                } else {
                  setFallbackFailed(true);
                }
              }}
              className="h-full w-full object-cover object-top"
            />
          </div>
        ) : (
          <NumberedJerseySvg jerseyNumber={displayNumber} side={side} isGk={isGk} />
        )}

        {activePhotoUrl && player.number !== null && (
          <span
            className={`absolute -bottom-0.5 -right-1 px-1 rounded-full font-mono text-[8px] font-extrabold leading-tight border border-[#080B0E] ${
              isGk
                ? 'bg-[#F59E0B] text-[#051209]'
                : side === 'home'
                  ? 'bg-[#10B981] text-[#051209]'
                  : 'bg-[#3B82F6] text-white'
            }`}
          >
            {player.number}
          </span>
        )}
      </div>

      <span className="mt-0.5 px-1.5 py-[1px] rounded bg-[#080B0E]/85 text-[9px] font-semibold text-[#F4F5F6] whitespace-nowrap leading-tight shadow">
        {player.name}
      </span>
    </div>
  );
}

export function TacticalPitch({ homeLineup, awayLineup }: TacticalPitchProps) {
  const home = layoutTeamOnHalf(homeLineup, 'home');
  const away = layoutTeamOnHalf(awayLineup, 'away');

  return (
    <div className="rounded-2xl bg-[#080B0E] border border-[#1E2631] overflow-hidden">
      <div className="px-3.5 py-2 bg-[#11161D] border-b border-[#1E2631] flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className="h-2.5 w-2.5 rounded-full bg-[#10B981] shrink-0" aria-hidden="true" />
          <span className="font-semibold text-[#F4F5F6] truncate">{homeLineup.teamName}</span>
          <span className="font-mono text-[11px] font-bold text-[#10B981] shrink-0">
            {home.formationLabel}
          </span>
        </div>

        <div className="flex items-center gap-2 min-w-0 justify-end">
          <span className="font-mono text-[11px] font-bold text-[#3B82F6] shrink-0">
            {away.formationLabel}
          </span>
          <span className="font-semibold text-[#F4F5F6] truncate text-right">
            {awayLineup.teamName}
          </span>
          <span className="h-2.5 w-2.5 rounded-full bg-[#3B82F6] shrink-0" aria-hidden="true" />
        </div>
      </div>

      <div className="p-2.5 bg-[#07150F]">
        <div className="relative w-full aspect-[360/480] rounded-xl overflow-hidden">
          <svg
            viewBox="0 0 360 480"
            className="w-full h-full block"
            role="img"
            aria-label={`Formasi taktik ${homeLineup.teamName} (${home.formationLabel}) melawan ${awayLineup.teamName} (${away.formationLabel})`}
          >
            <rect x="0" y="0" width="360" height="480" rx="10" fill="#0B2419" />
            {[0, 1, 2, 3, 4].map((idx) => (
              <rect
                key={idx}
                x="0"
                y={idx * 96 + 24}
                width="360"
                height="48"
                fill="#0E2E20"
                opacity="0.7"
              />
            ))}

            <rect
              x="14"
              y="14"
              width="332"
              height="452"
              rx="4"
              fill="none"
              stroke="rgba(255,255,255,0.28)"
              strokeWidth="1.25"
            />
            <line
              x1="14"
              y1="240"
              x2="346"
              y2="240"
              stroke="rgba(255,255,255,0.28)"
              strokeWidth="1.25"
            />
            <circle
              cx="180"
              cy="240"
              r="38"
              fill="none"
              stroke="rgba(255,255,255,0.26)"
              strokeWidth="1.25"
            />
            <circle cx="180" cy="240" r="2.5" fill="rgba(255,255,255,0.45)" />

            <rect
              x="92"
              y="14"
              width="176"
              height="60"
              fill="none"
              stroke="rgba(255,255,255,0.24)"
              strokeWidth="1.2"
            />
            <rect
              x="136"
              y="14"
              width="88"
              height="22"
              fill="none"
              stroke="rgba(255,255,255,0.2)"
              strokeWidth="1.1"
            />

            <rect
              x="92"
              y="406"
              width="176"
              height="60"
              fill="none"
              stroke="rgba(255,255,255,0.24)"
              strokeWidth="1.2"
            />
            <rect
              x="136"
              y="444"
              width="88"
              height="22"
              fill="none"
              stroke="rgba(255,255,255,0.2)"
              strokeWidth="1.1"
            />
          </svg>

          {home.nodes.map((p, idx) => (
            <PitchPlayerMarker key={`h_${p.id}_${idx}`} player={p} idx={idx} side="home" />
          ))}
          {away.nodes.map((p, idx) => (
            <PitchPlayerMarker key={`a_${p.id}_${idx}`} player={p} idx={idx} side="away" />
          ))}
        </div>
      </div>
    </div>
  );
}
