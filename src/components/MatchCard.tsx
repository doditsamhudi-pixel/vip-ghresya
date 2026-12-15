import { Plus, Check, Lock } from 'lucide-react';
import type { ApiFixtureItem, BojalAssessment } from '../types/football';
import { formatJakartaKickoff, isFixtureFinished, isFixtureLive } from '../utils/dateJakarta';
import { CountryFlag } from './CountryFlag';
import { TeamBadge } from './TeamBadge';

interface MatchCardProps {
  fixture: ApiFixtureItem;
  isInBill: boolean;
  bojal?: BojalAssessment;
  compact?: boolean;
  hideLeagueHeader?: boolean;
  onSelect: (fixture: ApiFixtureItem) => void;
  onToggleBill: (fixture: ApiFixtureItem) => void;
}

export function MatchCard({
  fixture,
  isInBill,
  bojal,
  compact = false,
  hideLeagueHeader = false,
  onSelect,
  onToggleBill,
}: MatchCardProps) {
  const shortStatus = fixture.fixture.status.short;
  const elapsed = fixture.fixture.status.elapsed;
  const isLive = isFixtureLive(shortStatus);
  const isFinished = isFixtureFinished(shortStatus);

  const kickoffWib = formatJakartaKickoff(fixture.fixture.date);
  const hasScore = fixture.goals.home !== null && fixture.goals.away !== null;
  const htHome = fixture.score.halftime.home;
  const htAway = fixture.score.halftime.away;
  const hasHt = htHome !== null && htAway !== null;

  const statusText = isLive
    ? shortStatus === 'HT'
      ? 'HT'
      : `${elapsed ?? 1}'`
    : isFinished
      ? shortStatus
      : kickoffWib;

  const isBigBet = bojal?.tier === 'BIG_BET';
  const isMidBet = bojal?.tier === 'MID_BET';
  const isLateClosed = Boolean(bojal?.isLatePhaseClosed);

  if (compact && !bojal) {
    return (
      <article className="group rounded-xl bg-[#11161D] hover:bg-[#161D26] border border-[#1E2631] hover:border-[#2C3746] transition-colors">
        <div className="flex items-center gap-2.5 py-2.5 px-3.5 min-h-[64px]">
          <button
            type="button"
            onClick={() => onSelect(fixture)}
            className="flex-1 min-w-0 flex items-center gap-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] rounded-lg cursor-pointer"
          >
            {/* Left Time / Live Minute Column */}
            <div className="w-12 shrink-0 flex flex-col items-center justify-center font-mono tabular-nums border-r border-[#1E2631] pr-2.5">
              {isLive ? (
                <>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-[#EF4444]">
                    <span
                      className="h-1.5 w-1.5 rounded-full bg-[#EF4444] animate-pulse"
                      aria-hidden="true"
                    />
                    {statusText}
                  </span>
                  {hasHt && (
                    <span className="text-[9px] text-[#6B7280] mt-0.5">
                      HT {htHome}-{htAway}
                    </span>
                  )}
                </>
              ) : isFinished ? (
                <>
                  <span className="text-[11px] font-semibold text-[#9CA3AF]">
                    {statusText}
                  </span>
                  {hasHt && (
                    <span className="text-[9px] text-[#6B7280] mt-0.5">
                      {htHome}-{htAway}
                    </span>
                  )}
                </>
              ) : (
                <>
                  <span className="text-xs font-semibold text-[#D1D5DB]">
                    {statusText}
                  </span>
                  <span className="text-[9px] text-[#6B7280] mt-0.5">WIB</span>
                </>
              )}
            </div>

            {/* Teams & Scores Stack */}
            <div className="flex-1 min-w-0 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <TeamBadge name={fixture.teams.home.name} logo={fixture.teams.home.logo} size="xs" />
                  <span
                    className={`truncate text-[13px] font-medium ${
                      fixture.teams.home.winner ? 'text-[#F4F5F6] font-semibold' : 'text-[#E5E7EB]'
                    }`}
                  >
                    {fixture.teams.home.name}
                  </span>
                </div>
                <span
                  className={`font-mono text-sm font-bold tabular-nums shrink-0 ${
                    isLive ? 'text-[#10B981]' : hasScore ? 'text-[#F4F5F6]' : 'text-[#4B5563]'
                  }`}
                >
                  {hasScore ? fixture.goals.home : '-'}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <TeamBadge name={fixture.teams.away.name} logo={fixture.teams.away.logo} size="xs" />
                  <span
                    className={`truncate text-[13px] font-medium ${
                      fixture.teams.away.winner ? 'text-[#F4F5F6] font-semibold' : 'text-[#E5E7EB]'
                    }`}
                  >
                    {fixture.teams.away.name}
                  </span>
                </div>
                <span
                  className={`font-mono text-sm font-bold tabular-nums shrink-0 ${
                    isLive ? 'text-[#10B981]' : hasScore ? 'text-[#F4F5F6]' : 'text-[#4B5563]'
                  }`}
                >
                  {hasScore ? fixture.goals.away : '-'}
                </span>
              </div>
            </div>
          </button>

          {/* Compact + Rekap Bill Button */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleBill(fixture);
            }}
            aria-label={
              isInBill
                ? `Hapus ${fixture.teams.home.name} vs ${fixture.teams.away.name} dari Rekap Bill`
                : `Tambah ${fixture.teams.home.name} vs ${fixture.teams.away.name} ke Rekap Bill`
            }
            aria-pressed={isInBill}
            className={`min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
              isInBill
                ? 'bg-[#10B981] text-[#051209] hover:bg-[#059669]'
                : 'bg-[#080B0E] text-[#9CA3AF] hover:bg-[#171E27] hover:text-[#F4F5F6] border border-[#1E2631]'
            }`}
          >
            {isInBill ? <Check className="h-4 w-4 stroke-[2.5]" /> : <Plus className="h-4 w-4" />}
          </button>
        </div>
      </article>
    );
  }

  return (
    <article
      className={`group relative rounded-2xl bg-[#11161D] hover:bg-[#151C25] border transition-colors ${
        isBigBet
          ? 'border-[#10B981]/55'
          : isMidBet
            ? 'border-[#F59E0B]/45'
            : 'border-[#1E2631] hover:border-[#2C3746]'
      }`}
    >
      <div className="flex items-stretch gap-2 p-3.5">
        <button
          type="button"
          onClick={() => onSelect(fixture)}
          className="flex-1 min-w-0 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] rounded-xl cursor-pointer"
        >
          {!hideLeagueHeader && (
            <div className="flex items-center justify-between gap-2 mb-2.5 text-xs">
              <div className="min-w-0 flex items-center gap-2">
                <CountryFlag
                  country={fixture.league.country}
                  flagUrl={fixture.league.flag}
                  size="xs"
                />
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#9CA3AF] shrink-0">
                  {fixture.league.country}
                </span>
                <span aria-hidden="true" className="text-[#374151]">·</span>
                <span className="font-display font-bold text-[#F4F5F6] truncate">
                  {fixture.league.name}
                </span>
              </div>
              <div className="shrink-0 flex items-center gap-1.5 font-mono tabular-nums">
                {isLive && (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isLateClosed ? 'bg-[#6B7280]' : 'bg-[#EF4444] animate-pulse'
                    }`}
                    aria-hidden="true"
                  />
                )}
                <span
                  className={
                    isLive
                      ? isLateClosed
                        ? 'font-semibold text-[#9CA3AF]'
                        : 'font-bold text-[#EF4444]'
                      : isFinished
                        ? 'text-[#9CA3AF]'
                        : 'text-[#D1D5DB]'
                  }
                >
                  {isLive || isFinished ? statusText : `${statusText} WIB`}
                </span>
              </div>
            </div>
          )}

          {/* Teams & Scores */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <TeamBadge name={fixture.teams.home.name} logo={fixture.teams.home.logo} />
                <span className="truncate text-sm font-semibold text-[#F4F5F6]">
                  {fixture.teams.home.name}
                </span>
              </div>
              <span
                className={`font-mono text-base font-bold tabular-nums shrink-0 ${
                  isLive ? 'text-[#10B981]' : hasScore ? 'text-[#F4F5F6]' : 'text-[#4B5563]'
                }`}
              >
                {hasScore ? fixture.goals.home : '-'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <TeamBadge name={fixture.teams.away.name} logo={fixture.teams.away.logo} />
                <span className="truncate text-sm font-semibold text-[#F4F5F6]">
                  {fixture.teams.away.name}
                </span>
              </div>
              <span
                className={`font-mono text-base font-bold tabular-nums shrink-0 ${
                  isLive ? 'text-[#10B981]' : hasScore ? 'text-[#F4F5F6]' : 'text-[#4B5563]'
                }`}
              >
                {hasScore ? fixture.goals.away : '-'}
              </span>
            </div>
          </div>

          {/* Sub-row: BOJAL Radar or HT */}
          {(hasHt || bojal) && (
            <div className="mt-3 pt-2.5 border-t border-[#1E2631] space-y-2">
              {bojal && (
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                    {isLateClosed ? (
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#EF4444]/15 border border-[#EF4444]/35 font-mono text-[11px] font-bold text-[#EF4444]">
                        <Lock className="h-3 w-3 shrink-0" />
                        <span>TERKUNCI (85&apos;+) - Sinyal Ditutup</span>
                      </span>
                    ) : (
                      <span
                        className={`font-mono font-bold ${
                          isBigBet
                            ? 'text-[#10B981]'
                            : isMidBet
                              ? 'text-[#F59E0B]'
                              : 'text-[#9CA3AF] font-sans font-medium'
                        }`}
                      >
                        {bojal.tierLabel ?? bojal.signalLabel}
                      </span>
                    )}
                    {!isLateClosed && (
                      <span className="font-mono font-semibold text-[#F4F5F6] tabular-nums">
                        {bojal.intensityScore}/100
                      </span>
                    )}
                  </div>

                  {!isLateClosed && (
                    <div className="h-1 w-full rounded-full bg-[#080B0E] overflow-hidden mb-1.5">
                      <div
                        className={`h-full transition-all ${
                          isBigBet
                            ? 'bg-[#10B981]'
                            : isMidBet
                              ? 'bg-[#F59E0B]'
                              : 'bg-[#4B5563]'
                        }`}
                        style={{ width: `${bojal.intensityScore}%` }}
                      />
                    </div>
                  )}

                  {bojal.recommendation && !isLateClosed && (
                    <p className="text-xs font-medium text-[#F4F5F6] mb-1">
                      Rekomendasi:{' '}
                      <span className={isBigBet ? 'text-[#10B981]' : 'text-[#F59E0B]'}>
                        {bojal.recommendation}
                      </span>
                    </p>
                  )}

                  {isLateClosed && (
                    <p className="text-[11px] text-[#9CA3AF] mb-1">{bojal.reason}</p>
                  )}

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono text-[#9CA3AF] tabular-nums">
                    {bojal.hasDetailedStats ? (
                      <>
                        <span>SOT {bojal.totalShotsOnTarget}</span>
                        <span aria-hidden="true" className="text-[#4B5563]">·</span>
                        <span>Tembakan {bojal.totalShots}</span>
                        <span aria-hidden="true" className="text-[#4B5563]">·</span>
                        <span>Corner {bojal.totalCorners}</span>
                        {(bojal.totalFouls > 0 || bojal.totalCards > 0) && (
                          <>
                            <span aria-hidden="true" className="text-[#4B5563]">·</span>
                            <span>Pelanggaran {bojal.totalFouls}</span>
                            <span aria-hidden="true" className="text-[#4B5563]">·</span>
                            <span>Kartu {bojal.totalCards}</span>
                          </>
                        )}
                      </>
                    ) : !isLateClosed ? (
                      <span className="font-sans text-[#6B7280]">{bojal.reason}</span>
                    ) : null}
                  </div>
                </div>
              )}

              {hasHt && !bojal && (
                <div className="flex items-center justify-between text-[11px] font-mono text-[#6B7280] tabular-nums">
                  <span>HT {htHome}-{htAway}</span>
                  <span className="text-[#9CA3AF] font-sans group-hover:text-[#F4F5F6] transition-colors">
                    Lihat Analisis Detail
                  </span>
                </div>
              )}
            </div>
          )}
        </button>

        {/* + Button for Rekap Bill (locked when BOJAL >= 85') */}
        <div className="flex items-center pl-1.5 border-l border-[#1E2631]">
          {isLateClosed ? (
            <span
              title="Sinyal BOJAL terkunci pada menit >= 85'"
              aria-label="Sinyal BOJAL terkunci"
              className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center bg-[#EF4444]/10 text-[#EF4444] border border-[#EF4444]/30"
            >
              <Lock className="h-4 w-4" />
            </span>
          ) : (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleBill(fixture);
              }}
              aria-label={
                isInBill
                  ? `Hapus ${fixture.teams.home.name} vs ${fixture.teams.away.name} dari Rekap Bill`
                  : `Tambah ${fixture.teams.home.name} vs ${fixture.teams.away.name} ke Rekap Bill`
              }
              aria-pressed={isInBill}
              className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                isInBill
                  ? 'bg-[#10B981] text-[#051209] hover:bg-[#059669]'
                  : 'bg-[#080B0E] text-[#D1D5DB] hover:bg-[#171E27] hover:text-[#F4F5F6] border border-[#1E2631]'
              }`}
            >
              {isInBill ? <Check className="h-4 w-4 stroke-[2.5]" /> : <Plus className="h-4 w-4" />}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
