import { useEffect, useMemo, useState } from 'react';
import {
  X,
  Plus,
  Check,
  RefreshCw,
  AlertCircle,
  UserCheck,
  RectangleVertical,
  Cross,
  Trophy,
  Lock,
  CircleDot,
} from 'lucide-react';
import type {
  ApiEventItem,
  ApiFixtureItem,
  ApiInjuryItem,
  ApiTeamStatistics,
  LeagueStandingRow,
  MatchAnalysisData,
  TeamLast5Summary,
  TeamLineupColumn,
} from '../types/football';
import { evaluateBojal } from '../utils/bojal';
import {
  formatJakartaKickoff,
  formatJakartaShortDate,
  isFixtureFinished,
  isFixtureLive,
} from '../utils/dateJakarta';
import { computeMatureMatchAnalysis } from '../utils/matureAnalysis';
import { buildDynamic1xBetPredictions } from '../utils/predictions';
import { CountryFlag } from './CountryFlag';
import { TacticalPitch } from './TacticalPitch';
import { TeamBadge } from './TeamBadge';

interface AnalysisPanelProps {
  fixture: ApiFixtureItem | null;
  analysis: MatchAnalysisData | null;
  loading: boolean;
  error: string | null;
  isInBill: boolean;
  onClose: () => void;
  onRetry: () => void;
  onAddToBill: (fixture: ApiFixtureItem, pickLabel: string) => void;
}

type DetailTab = 'summary' | 'history' | 'lineup' | 'standings';

const DETAIL_TABS: { id: DetailTab; label: string }[] = [
  { id: 'summary', label: 'Ringkasan & Pola' },
  { id: 'history', label: '5 Laga & H2H' },
  { id: 'lineup', label: 'Lineup' },
  { id: 'standings', label: 'Klasemen' },
];

function formatIndoResultCode(result: 'W' | 'D' | 'L'): 'M' | 'S' | 'K' {
  if (result === 'W') return 'M';
  if (result === 'D') return 'S';
  return 'K';
}

function getResultBadgeStyle(code: 'M' | 'S' | 'K'): string {
  if (code === 'M') return 'bg-[#10B981] text-[#051209]';
  if (code === 'S') return 'bg-[#F59E0B] text-[#051209]';
  return 'bg-[#EF4444] text-white';
}

function getLiveStatPair(fixture: ApiFixtureItem, typeName: string): [string, string] {
  if (!fixture.statistics || fixture.statistics.length < 2) return ['-', '-'];
  const homeId = fixture.teams.home.id;
  const homeSide =
    fixture.statistics.find((s) => s.team.id === homeId) ?? fixture.statistics[0];
  const awaySide =
    fixture.statistics.find((s) => s.team.id !== homeSide.team.id) ??
    fixture.statistics[1];

  const hVal = homeSide.statistics.find((s) => s.type === typeName)?.value;
  const aVal = awaySide.statistics.find((s) => s.type === typeName)?.value;
  return [
    hVal !== null && hVal !== undefined ? String(hVal) : '-',
    aVal !== null && aVal !== undefined ? String(aVal) : '-',
  ];
}

function teamNamesEqualLoose(a: string, b: string): boolean {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\b(fc|cf|sc|ac|as|us|cd|ud|sd|rc|afc|ssc|fk|sk|bk|ik)\b/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  const na = norm(a);
  const nb = norm(b);
  if (!na || !nb) return false;
  return na === nb || na.includes(nb) || nb.includes(na);
}

function parseStatValNumber(raw: string): number {
  const num = Number(raw.replace('%', '').trim());
  return Number.isFinite(num) ? Math.max(0, num) : 0;
}

function FinishedMatchStatsAndEvents({
  fixture,
  stats,
  events,
}: {
  fixture: ApiFixtureItem;
  stats: ApiTeamStatistics[];
  events: ApiEventItem[];
}) {
  const statFixture: ApiFixtureItem = { ...fixture, statistics: stats };
  const statRows = [
    { label: 'Penguasaan Bola', key: 'Ball Possession' },
    { label: 'Total Tembakan', key: 'Total Shots' },
    { label: 'Tembakan Tepat Sasaran', key: 'Shots on Goal' },
    { label: 'Tendangan Sudut (Corner)', key: 'Corner Kicks' },
    { label: 'Pelanggaran', key: 'Fouls' },
    { label: 'Kartu Kuning', key: 'Yellow Cards' },
    { label: 'Kartu Merah', key: 'Red Cards' },
  ];

  const sortedEvents = [...events].sort(
    (a, b) => (a.time.elapsed ?? 0) - (b.time.elapsed ?? 0)
  );

  return (
    <div className="space-y-4">
      {/* Statistik Pertandingan Nyata */}
      <div className="rounded-2xl bg-[#080B0E] border border-[#1E2631] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[#F4F5F6]">
            Statistik Pertandingan Nyata ({fixture.fixture.status.short})
          </h3>
          <span className="font-mono text-[10px] font-semibold text-[#10B981]">
            Data Final Resmi
          </span>
        </div>

        {stats.length < 2 ? (
          <p className="text-xs text-[#9CA3AF]">
            Statistik detail tembakan belum tersedia dari penyedia untuk pertandingan ini.
          </p>
        ) : (
          <div className="space-y-2.5">
            {statRows.map((row) => {
              const [hRaw, aRaw] = getLiveStatPair(statFixture, row.key);
              const hNum = parseStatValNumber(hRaw);
              const aNum = parseStatValNumber(aRaw);
              const total = hNum + aNum;
              const hPct = total > 0 ? Math.round((hNum / total) * 100) : 50;
              const aPct = total > 0 ? 100 - hPct : 50;

              return (
                <div key={row.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                    <span className="font-bold text-[#10B981] w-12">{hRaw}</span>
                    <span className="font-sans text-[11px] font-medium text-[#D1D5DB] text-center">
                      {row.label}
                    </span>
                    <span className="font-bold text-[#3B82F6] w-12 text-right">{aRaw}</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#11161D] overflow-hidden flex gap-0.5">
                    <div
                      className="h-full bg-[#10B981] rounded-l-full"
                      style={{ width: `${hPct}%` }}
                    />
                    <div
                      className="h-full bg-[#3B82F6] rounded-r-full"
                      style={{ width: `${aPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Pencetak Gol & Momen Laga */}
      <div className="rounded-2xl bg-[#080B0E] border border-[#1E2631] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[#F4F5F6]">
            Pencetak Gol &amp; Momen Laga
          </h3>
          <span className="font-mono text-[10px] text-[#6B7280] tabular-nums">
            {sortedEvents.length} momen
          </span>
        </div>

        {sortedEvents.length === 0 ? (
          <p className="text-xs text-[#9CA3AF]">
            Tidak ada gol atau kartu yang tercatat dalam ringkasan laga ini.
          </p>
        ) : (
          <div className="divide-y divide-[#1E2631] rounded-xl bg-[#11161D] border border-[#1E2631] overflow-hidden">
            {sortedEvents.map((ev, idx) => {
              const isGoal = ev.type === 'Goal';
              const isRed =
                ev.type === 'Card' && ev.detail.toLowerCase().includes('red');
              const isHomeEv =
                ev.team.id === fixture.teams.home.id ||
                teamNamesEqualLoose(ev.team.name, fixture.teams.home.name);

              return (
                <div
                  key={`${ev.time.elapsed}_${ev.player?.name ?? ''}_${idx}`}
                  className="px-3 py-2 flex items-center justify-between gap-2.5 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-10 shrink-0 font-mono text-[11px] font-bold text-[#9CA3AF] tabular-nums">
                      {ev.time.elapsed}
                      {ev.time.extra ? `+${ev.time.extra}` : ''}&apos;
                    </span>

                    {isGoal ? (
                      <CircleDot className="h-3.5 w-3.5 text-[#10B981] shrink-0" />
                    ) : (
                      <RectangleVertical
                        className={`h-3.5 w-3.5 shrink-0 ${
                          isRed ? 'text-[#EF4444] fill-[#EF4444]' : 'text-[#F59E0B] fill-[#F59E0B]'
                        }`}
                      />
                    )}

                    <div className="min-w-0">
                      <p className="font-semibold text-[#F4F5F6] truncate">
                        {ev.player?.name || ev.detail}
                      </p>
                      <p className="text-[10px] text-[#9CA3AF] truncate">
                        {ev.team.name} · {ev.detail}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold shrink-0 ${
                      isHomeEv
                        ? 'bg-[#10B981]/15 text-[#10B981]'
                        : 'bg-[#3B82F6]/15 text-[#3B82F6]'
                    }`}
                  >
                    {isHomeEv ? 'HOME' : 'AWAY'}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function FormComparisonCards({
  fixture,
  homeSummary,
  awaySummary,
  homeRank,
  awayRank,
}: {
  fixture: ApiFixtureItem;
  homeSummary: TeamLast5Summary;
  awaySummary: TeamLast5Summary;
  homeRank?: number | null;
  awayRank?: number | null;
}) {
  const renderCard = (
    summary: TeamLast5Summary,
    logo: string | undefined,
    rank: number | null | undefined,
    side: 'home' | 'away'
  ) => {
    const matches = summary.matches.slice(0, 5);
    const wins = matches.filter((m) => m.result === 'W').length;
    const winRate =
      matches.length > 0
        ? Math.round((wins / matches.length) * 100)
        : Math.min(85, Math.max(25, Math.round((summary.avgFtScored / Math.max(1, summary.avgFtScored + summary.avgFtConceded)) * 100)));

    return (
      <div
        className={`rounded-2xl p-[1px] bg-gradient-to-br ${
          side === 'home'
            ? 'from-[#10B981]/45 via-[#1E2631] to-[#11161D]'
            : 'from-[#3B82F6]/45 via-[#1E2631] to-[#11161D]'
        }`}
      >
        <div className="h-full rounded-[15px] bg-[#11161D] p-3 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <TeamBadge name={summary.teamName} logo={logo} size="sm" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#F4F5F6] truncate">
                  {summary.teamName}
                </p>
                <p className="text-[10px] text-[#9CA3AF]">
                  {side === 'home' ? 'Tuan Rumah' : 'Tim Tamu'}
                </p>
              </div>
            </div>
            {(rank || summary.standingsInfo?.rank) && (
              <span className="px-1.5 py-0.5 rounded bg-[#080B0E] border border-[#1E2631] font-mono text-[10px] font-bold text-[#3B82F6] shrink-0 tabular-nums">
                #{rank ?? summary.standingsInfo?.rank}
              </span>
            )}
          </div>

          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1">
              {matches.length > 0 ? (
                matches.map((m) => {
                  const code = formatIndoResultCode(m.result);
                  return (
                    <span
                      key={m.fixtureId}
                      title={`${m.isHome ? 'vs' : '@'} ${m.opponentName} (${m.teamGoalsFt}-${m.oppGoalsFt})`}
                      className={`h-5 w-5 rounded-[5px] flex items-center justify-center font-mono text-[10px] font-extrabold ${getResultBadgeStyle(
                        code
                      )}`}
                    >
                      {code}
                    </span>
                  );
                })
              ) : (
                <span className="text-[11px] font-mono text-[#9CA3AF]">
                  {summary.standingsInfo
                    ? `${summary.standingsInfo.points} Poin`
                    : `${summary.avgFtScored} gol/laga`}
                </span>
              )}
            </div>

            <span
              className={`font-mono text-[11px] font-bold tabular-nums shrink-0 ${
                winRate >= 60
                  ? 'text-[#10B981]'
                  : winRate >= 40
                    ? 'text-[#F59E0B]'
                    : 'text-[#EF4444]'
              }`}
            >
              {winRate}% Win
            </span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[#9CA3AF]">
          Pola / Form 5 Laga Terakhir
        </h3>
        <span className="font-mono text-[10px] text-[#6B7280]">
          M Menang · S Seri · K Kalah
        </span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {renderCard(homeSummary, fixture.teams.home.logo, homeRank, 'home')}
        {renderCard(awaySummary, fixture.teams.away.logo, awayRank, 'away')}
      </div>
    </div>
  );
}

function DenseRecentTable({
  summary,
  teamLogo,
}: {
  summary: TeamLast5Summary;
  teamLogo?: string;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <TeamBadge name={summary.teamName} logo={teamLogo} size="xs" />
          <h4 className="font-display text-xs font-bold text-[#F4F5F6] truncate">
            5 Laga Terakhir · {summary.teamName}
          </h4>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {summary.matches.slice(0, 5).map((m) => {
            const code = formatIndoResultCode(m.result);
            return (
              <span
                key={m.fixtureId}
                className={`h-4 w-4 rounded-[3px] flex items-center justify-center font-mono text-[9px] font-bold ${getResultBadgeStyle(
                  code
                )}`}
              >
                {code}
              </span>
            );
          })}
        </div>
      </div>

      {summary.matches.length === 0 ? (
        <div className="rounded-xl bg-[#080B0E] border border-[#1E2631] px-3 py-2.5 text-xs text-[#9CA3AF]">
          {summary.statsNote ?? 'Statistik tim dihitung dari performa kompetisi berjalan.'}
        </div>
      ) : (
        <div className="rounded-xl bg-[#080B0E] border border-[#1E2631] divide-y divide-[#1E2631] overflow-hidden">
          {summary.matches.slice(0, 5).map((m) => {
            const code = formatIndoResultCode(m.result);
            const homeName = m.isHome ? summary.teamName : m.opponentName;
            const awayName = m.isHome ? m.opponentName : summary.teamName;
            const resolvedTeamLogo = m.teamLogo ?? teamLogo;
            const homeLogo = m.isHome ? resolvedTeamLogo : m.opponentLogo;
            const awayLogo = m.isHome ? m.opponentLogo : resolvedTeamLogo;
            const homeGoals = m.isHome ? m.teamGoalsFt : m.oppGoalsFt;
            const awayGoals = m.isHome ? m.oppGoalsFt : m.teamGoalsFt;
            const htHome = m.isHome ? m.teamGoalsHt : m.oppGoalsHt;
            const htAway = m.isHome ? m.oppGoalsHt : m.teamGoalsHt;

            return (
              <div
                key={m.fixtureId}
                className="px-3 py-2 flex items-center justify-between gap-2.5 text-xs"
              >
                <span className="w-14 shrink-0 font-mono text-[10px] text-[#6B7280] tabular-nums">
                  {formatJakartaShortDate(m.date)}
                </span>

                <div className="flex-1 min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <TeamBadge name={homeName} logo={homeLogo} size="xs" />
                    <span
                      className={`truncate text-[11px] ${
                        m.isHome ? 'font-semibold text-[#F4F5F6]' : 'text-[#9CA3AF]'
                      }`}
                    >
                      {homeName}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <TeamBadge name={awayName} logo={awayLogo} size="xs" />
                    <span
                      className={`truncate text-[11px] ${
                        !m.isHome ? 'font-semibold text-[#F4F5F6]' : 'text-[#9CA3AF]'
                      }`}
                    >
                      {awayName}
                    </span>
                  </div>
                </div>

                <div className="shrink-0 text-right font-mono tabular-nums">
                  <p className="text-xs font-bold text-[#F4F5F6]">
                    {homeGoals} - {awayGoals}
                  </p>
                  <p className="text-[10px] text-[#6B7280]">
                    HT {htHome}-{htAway}
                  </p>
                </div>

                <span
                  className={`h-6 w-6 rounded-md flex items-center justify-center font-mono text-[10px] font-extrabold shrink-0 ${getResultBadgeStyle(
                    code
                  )}`}
                >
                  {code}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function H2HDenseTable({
  h2hMatches,
  homeTeamId,
  homeTeamName,
}: {
  h2hMatches: ApiFixtureItem[];
  homeTeamId: number;
  homeTeamName: string;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h4 className="font-display text-xs font-bold uppercase tracking-wider text-[#9CA3AF]">
          Head-to-Head (H2H)
        </h4>
        <span className="font-mono text-[10px] text-[#6B7280] tabular-nums">
          {h2hMatches.length} pertemuan
        </span>
      </div>

      {h2hMatches.length === 0 ? (
        <div className="rounded-xl bg-[#080B0E] border border-[#1E2631] px-3 py-3 text-xs text-[#9CA3AF]">
          Belum ada catatan pertemuan langsung dalam periode kompetisi terakhir.
        </div>
      ) : (
        <div className="rounded-xl bg-[#080B0E] border border-[#1E2631] divide-y divide-[#1E2631] overflow-hidden">
          {h2hMatches.slice(0, 6).map((m) => {
            const hg = m.goals.home ?? 0;
            const ag = m.goals.away ?? 0;
            const isMainTeamHome =
              m.teams.home.id === homeTeamId ||
              teamNamesEqualLoose(m.teams.home.name, homeTeamName);

            let code: 'M' | 'S' | 'K' = 'S';
            if (hg !== ag) {
              const homeWon = hg > ag;
              code = isMainTeamHome ? (homeWon ? 'M' : 'K') : homeWon ? 'K' : 'M';
            }

            return (
              <div
                key={m.fixture.id}
                className="px-3 py-2 flex items-center justify-between gap-2.5 text-xs"
              >
                <div className="w-14 shrink-0">
                  <p className="font-mono text-[10px] text-[#6B7280] tabular-nums">
                    {formatJakartaShortDate(m.fixture.date)}
                  </p>
                </div>

                <div className="flex-1 min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <TeamBadge name={m.teams.home.name} logo={m.teams.home.logo} size="xs" />
                    <span
                      className={`truncate text-[11px] ${
                        hg > ag ? 'font-bold text-[#F4F5F6]' : 'text-[#D1D5DB]'
                      }`}
                    >
                      {m.teams.home.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <TeamBadge name={m.teams.away.name} logo={m.teams.away.logo} size="xs" />
                    <span
                      className={`truncate text-[11px] ${
                        ag > hg ? 'font-bold text-[#F4F5F6]' : 'text-[#D1D5DB]'
                      }`}
                    >
                      {m.teams.away.name}
                    </span>
                  </div>
                </div>

                <div className="shrink-0 text-right font-mono tabular-nums">
                  <p className="text-xs font-bold text-[#F4F5F6]">
                    {hg} - {ag}
                  </p>
                  {m.score.halftime.home !== null && m.score.halftime.away !== null && (
                    <p className="text-[10px] text-[#6B7280]">
                      HT {m.score.halftime.home}-{m.score.halftime.away}
                    </p>
                  )}
                </div>

                <span
                  title={`Hasil relatif terhadap ${homeTeamName}`}
                  className={`h-6 w-6 rounded-md flex items-center justify-center font-mono text-[10px] font-extrabold shrink-0 ${getResultBadgeStyle(
                    code
                  )}`}
                >
                  {code}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function SymmetricalLineupTab({
  homeLineup,
  awayLineup,
  injuries,
}: {
  homeLineup: TeamLineupColumn;
  awayLineup: TeamLineupColumn;
  injuries: ApiInjuryItem[];
}) {
  const uniqueInjuriesMap = new Map<string, ApiInjuryItem>();
  for (const item of injuries) {
    const key = `${item.player.id}_${item.player.name}_${item.player.reason ?? ''}`;
    if (!uniqueInjuriesMap.has(key)) uniqueInjuriesMap.set(key, item);
  }
  const injuryList = Array.from(uniqueInjuriesMap.values()).slice(0, 14);
  const isOfficial = homeLineup.isOfficial || awayLineup.isOfficial;

  const homeXI = homeLineup.players.slice(0, 11);
  const awayXI = awayLineup.players.slice(0, 11);
  const homeSubs = (homeLineup.substitutes ?? []).slice(0, 12);
  const awaySubs = (awayLineup.substitutes ?? []).slice(0, 12);
  const hasAnySubstitutes = homeSubs.length > 0 || awaySubs.length > 0;

  return (
    <div className="space-y-4">
      <TacticalPitch homeLineup={homeLineup} awayLineup={awayLineup} />

      {/* Symmetrical 2-Column Lineup */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[#9CA3AF]">
            {isOfficial ? 'Susunan Pemain Inti (Resmi)' : 'Prediksi Susunan XI'}
          </h3>
          <span className="font-mono text-[10px] text-[#10B981]">
            {isOfficial ? 'XI Terkonfirmasi' : 'Rilis resmi H-1 jam'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {/* Home Column: [Nomor] [Bendera] [Nama] */}
          <div className="rounded-xl bg-[#080B0E] border border-[#1E2631] overflow-hidden">
            <div className="px-2.5 py-2 bg-[#11161D] border-b border-[#1E2631] flex items-center justify-between gap-1">
              <span className="text-[11px] font-bold text-[#F4F5F6] truncate">
                {homeLineup.teamName}
              </span>
              <span className="font-mono text-[10px] font-bold text-[#10B981] shrink-0">
                {homeLineup.formation || 'XI'}
              </span>
            </div>
            <ul className="divide-y divide-[#1E2631]/60">
              {homeXI.map((p, idx) => (
                <li
                  key={`hl_${p.id}_${idx}`}
                  className="px-2.5 py-1.5 flex items-center gap-1.5 text-[11px]"
                >
                  <span className="font-mono text-[10px] font-bold text-[#10B981] w-5 shrink-0 tabular-nums">
                    {p.number !== null ? p.number : '-'}
                  </span>
                  <CountryFlag country={p.nationality} flagUrl={p.flag} size="xs" />
                  <span className="text-[#E5E7EB] min-w-0 truncate">{p.name}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Away Column: [Nama] [Bendera] [Nomor] */}
          <div className="rounded-xl bg-[#080B0E] border border-[#1E2631] overflow-hidden">
            <div className="px-2.5 py-2 bg-[#11161D] border-b border-[#1E2631] flex items-center justify-between gap-1">
              <span className="font-mono text-[10px] font-bold text-[#3B82F6] shrink-0">
                {awayLineup.formation || 'XI'}
              </span>
              <span className="text-[11px] font-bold text-[#F4F5F6] truncate text-right">
                {awayLineup.teamName}
              </span>
            </div>
            <ul className="divide-y divide-[#1E2631]/60">
              {awayXI.map((p, idx) => (
                <li
                  key={`al_${p.id}_${idx}`}
                  className="px-2.5 py-1.5 flex items-center justify-end gap-1.5 text-[11px]"
                >
                  <span className="text-[#E5E7EB] min-w-0 truncate text-right">{p.name}</span>
                  <CountryFlag country={p.nationality} flagUrl={p.flag} size="xs" />
                  <span className="font-mono text-[10px] font-bold text-[#3B82F6] w-5 shrink-0 text-right tabular-nums">
                    {p.number !== null ? p.number : '-'}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* 2-Column Pemain Cadangan (Substitutes) */}
      {hasAnySubstitutes && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[#9CA3AF]">
              Pemain Cadangan (Substitutes)
            </h3>
            <span className="font-mono text-[10px] text-[#6B7280]">
              {homeSubs.length} · {awaySubs.length}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-[#080B0E] border border-[#1E2631] overflow-hidden">
              {homeSubs.length === 0 ? (
                <p className="px-2.5 py-2.5 text-[11px] text-[#6B7280]">
                  Cadangan belum dirilis
                </p>
              ) : (
                <ul className="divide-y divide-[#1E2631]/60">
                  {homeSubs.map((p, idx) => (
                    <li
                      key={`hs_${p.id}_${idx}`}
                      className="px-2.5 py-1.5 flex items-center gap-1.5 text-[11px]"
                    >
                      <span className="font-mono text-[10px] font-semibold text-[#10B981]/80 w-5 shrink-0 tabular-nums">
                        {p.number !== null ? p.number : '-'}
                      </span>
                      <CountryFlag country={p.nationality} flagUrl={p.flag} size="xs" />
                      <span className="text-[#D1D5DB] min-w-0 truncate">{p.name}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-xl bg-[#080B0E] border border-[#1E2631] overflow-hidden">
              {awaySubs.length === 0 ? (
                <p className="px-2.5 py-2.5 text-[11px] text-[#6B7280] text-right">
                  Cadangan belum dirilis
                </p>
              ) : (
                <ul className="divide-y divide-[#1E2631]/60">
                  {awaySubs.map((p, idx) => (
                    <li
                      key={`as_${p.id}_${idx}`}
                      className="px-2.5 py-1.5 flex items-center justify-end gap-1.5 text-[11px]"
                    >
                      <span className="text-[#D1D5DB] min-w-0 truncate text-right">{p.name}</span>
                      <CountryFlag country={p.nationality} flagUrl={p.flag} size="xs" />
                      <span className="font-mono text-[10px] font-semibold text-[#3B82F6]/80 w-5 shrink-0 text-right tabular-nums">
                        {p.number !== null ? p.number : '-'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Absent / Injured Players */}
      <div className="space-y-2">
        <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[#9CA3AF]">
          Pemain Absen &amp; Cedera
        </h3>

        {injuryList.length === 0 ? (
          <div className="rounded-xl bg-[#080B0E] border border-[#1E2631] px-3 py-2.5 text-xs text-[#10B981]">
            Skuad Lengkap (Tidak ada laporan cedera)
          </div>
        ) : (
          <div className="rounded-xl bg-[#080B0E] border border-[#1E2631] divide-y divide-[#1E2631] overflow-hidden">
            {injuryList.map((item, idx) => {
              const reasonText = item.player.reason || item.player.type || 'Cedera';
              const isCardBan = /kartu|suspend|ban|akumulasi|red|yellow/i.test(reasonText);

              return (
                <div
                  key={`${item.player.id}_${item.team.id}_${idx}`}
                  className="px-3 py-2 flex items-center justify-between gap-2.5 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {isCardBan ? (
                      <span
                        className="h-6 w-6 rounded-md bg-[#F59E0B]/15 border border-[#F59E0B]/35 flex items-center justify-center shrink-0"
                        title="Akumulasi Kartu / Skorsing"
                      >
                        <RectangleVertical className="h-3.5 w-3.5 text-[#EF4444] fill-[#EF4444]" />
                      </span>
                    ) : (
                      <span
                        className="h-6 w-6 rounded-md bg-[#EF4444]/15 border border-[#EF4444]/35 flex items-center justify-center shrink-0"
                        title="Cedera"
                      >
                        <Cross className="h-3 w-3 text-[#EF4444] fill-[#EF4444]" />
                      </span>
                    )}

                    <CountryFlag
                      country={item.player.nationality}
                      flagUrl={item.player.flag}
                      size="xs"
                    />

                    <div className="min-w-0">
                      <p className="font-semibold text-[#F4F5F6] truncate">{item.player.name}</p>
                      <p className="text-[10px] text-[#6B7280] truncate">{item.team.name}</p>
                    </div>
                  </div>

                  <span className="shrink-0 px-2 py-0.5 rounded bg-[#11161D] border border-[#1E2631] text-[10px] font-medium text-[#EF4444] text-right max-w-[44%] break-words">
                    {reasonText}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 2-Column Pelatih Kepala Card (Zero Truncation) */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5">
          <UserCheck className="h-3.5 w-3.5 text-[#10B981]" />
          <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[#9CA3AF]">
            Pelatih Kepala
          </h3>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-xl bg-[#080B0E] border border-[#1E2631] p-3">
            <p className="text-[10px] uppercase tracking-wider text-[#6B7280] break-words">
              {homeLineup.teamName}
            </p>
            <p className="mt-1 text-xs font-bold text-[#F4F5F6] break-words [overflow-wrap:anywhere] leading-snug">
              {homeLineup.coachName}
            </p>
          </div>
          <div className="rounded-xl bg-[#080B0E] border border-[#1E2631] p-3 text-right">
            <p className="text-[10px] uppercase tracking-wider text-[#6B7280] break-words">
              {awayLineup.teamName}
            </p>
            <p className="mt-1 text-xs font-bold text-[#F4F5F6] break-words [overflow-wrap:anywhere] leading-snug">
              {awayLineup.coachName}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function StandingsTab({
  standings,
  homeId,
  awayId,
  homeName,
  awayName,
  leagueName,
}: {
  standings: LeagueStandingRow[];
  homeId: number;
  awayId: number;
  homeName: string;
  awayName: string;
  leagueName: string;
}) {
  if (standings.length === 0) {
    return (
      <div className="rounded-2xl bg-[#080B0E] border border-[#1E2631] p-6 text-center space-y-2">
        <Trophy className="h-5 w-5 text-[#6B7280] mx-auto" />
        <p className="text-xs font-medium text-[#D1D5DB]">
          Klasemen {leagueName} belum tersedia
        </p>
        <p className="text-[11px] text-[#6B7280]">
          Kompetisi sistem gugur atau kualifikasi tidak memiliki tabel klasemen liga reguler.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[#9CA3AF]">
          Klasemen {leagueName}
        </h3>
        <span className="font-mono text-[10px] text-[#6B7280]">{standings.length} tim</span>
      </div>

      <div className="rounded-xl bg-[#080B0E] border border-[#1E2631] overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[340px]">
          <thead>
            <tr className="border-b border-[#1E2631] bg-[#11161D] font-mono text-[10px] font-bold text-[#6B7280] uppercase">
              <th className="py-2 pl-3 pr-1.5 w-8">#</th>
              <th className="py-2 px-1.5">TIM</th>
              <th className="py-2 px-1.5 text-center w-8">MP</th>
              <th className="py-2 px-1.5 text-center w-14">W-D-L</th>
              <th className="py-2 px-1.5 text-center w-12">G</th>
              <th className="py-2 pl-1.5 pr-3 text-right w-10 text-[#F4F5F6]">PTS</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1E2631]/60 text-[11px]">
            {standings.map((row) => {
              const isCompetingTeam =
                row.teamId === homeId ||
                row.teamId === awayId ||
                teamNamesEqualLoose(row.teamName, homeName) ||
                teamNamesEqualLoose(row.teamName, awayName);

              const zoneColor =
                row.zoneType === 'ucl'
                  ? 'bg-[#3B82F6]'
                  : row.zoneType === 'uel'
                    ? 'bg-[#F59E0B]'
                    : row.zoneType === 'relegation'
                      ? 'bg-[#EF4444]'
                      : 'bg-transparent';

              return (
                <tr
                  key={`${row.rank}_${row.teamId}_${row.teamName}`}
                  className={
                    isCompetingTeam
                      ? 'bg-[#10B981]/12'
                      : 'hover:bg-[#11161D]/60 transition-colors'
                  }
                >
                  <td className="py-2 pl-2 pr-1.5 font-mono font-bold tabular-nums">
                    <div className="flex items-center gap-1.5">
                      <span className={`w-1 h-4 rounded-full shrink-0 ${zoneColor}`} />
                      <span className={isCompetingTeam ? 'text-[#10B981]' : 'text-[#9CA3AF]'}>
                        {row.rank}
                      </span>
                    </div>
                  </td>
                  <td className="py-2 px-1.5 max-w-[150px]">
                    <div className="flex items-center gap-2 min-w-0">
                      <TeamBadge name={row.teamName} logo={row.teamLogo} size="xs" />
                      <span
                        className={`truncate ${
                          isCompetingTeam
                            ? 'font-bold text-[#10B981]'
                            : 'font-medium text-[#E5E7EB]'
                        }`}
                      >
                        {row.teamName}
                      </span>
                    </div>
                  </td>
                  <td className="py-2 px-1.5 text-center font-mono text-[#9CA3AF] tabular-nums">
                    {row.played}
                  </td>
                  <td className="py-2 px-1.5 text-center font-mono text-[10px] text-[#9CA3AF] tabular-nums whitespace-nowrap">
                    {row.win}-{row.draw}-{row.lose}
                  </td>
                  <td className="py-2 px-1.5 text-center font-mono text-[10px] text-[#9CA3AF] tabular-nums whitespace-nowrap">
                    {row.goalsFor}:{row.goalsAgainst}
                  </td>
                  <td className="py-2 pl-1.5 pr-3 text-right font-mono font-extrabold text-[#F4F5F6] tabular-nums">
                    {row.points}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Zone Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-1 text-[10px] text-[#9CA3AF]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#3B82F6]" />
          Zona Champions (UCL)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
          Europa / Kualifikasi
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#EF4444]" />
          Zona Degradasi
        </span>
      </div>
    </div>
  );
}

export function AnalysisPanel({
  fixture,
  analysis,
  loading,
  error,
  isInBill,
  onClose,
  onRetry,
  onAddToBill,
}: AnalysisPanelProps) {
  const [activeDetailTab, setActiveDetailTab] = useState<DetailTab>('summary');
  const [customPick, setCustomPick] = useState('');

  const isLive = fixture ? isFixtureLive(fixture.fixture.status.short) : false;
  const isFinished = fixture ? isFixtureFinished(fixture.fixture.status.short) : false;
  const liveSource = fixture ? analysis?.liveFixture ?? fixture : null;
  const bojal = isLive && liveSource ? evaluateBojal(liveSource) : null;

  const homeSummary = analysis?.homeSummary;
  const awaySummary = analysis?.awaySummary;

  const matureAnalysis = useMemo(() => {
    if (!fixture || !analysis || loading || error) return null;
    return computeMatureMatchAnalysis(fixture, analysis);
  }, [fixture, analysis, loading, error]);

  const dynamicPredictions = useMemo(() => {
    if (!fixture || !homeSummary || !awaySummary) return null;
    return buildDynamic1xBetPredictions(fixture, homeSummary, awaySummary, bojal, matureAnalysis);
  }, [fixture, homeSummary, awaySummary, bojal, matureAnalysis]);

  useEffect(() => {
    setActiveDetailTab('summary');
  }, [fixture?.fixture.id]);

  useEffect(() => {
    if (dynamicPredictions?.primary.market) {
      setCustomPick(dynamicPredictions.primary.market);
    } else if (bojal?.recommendation) {
      setCustomPick(bojal.recommendation);
    } else if (fixture) {
      setCustomPick('Total Gol Over 2.5');
    }
  }, [fixture?.fixture.id, dynamicPredictions?.primary.market, bojal?.recommendation]);

  if (!fixture) return null;

  const combinedHtAvg =
    homeSummary && awaySummary
      ? Math.max(1.05, Number(((homeSummary.avgHtTotal + awaySummary.avgHtTotal) / 2).toFixed(2)))
      : null;

  const combinedFtAvg =
    homeSummary && awaySummary
      ? Math.max(2.2, Number(((homeSummary.avgFtTotal + awaySummary.avgFtTotal) / 2).toFixed(2)))
      : null;

  const combinedCornersAvg =
    matureAnalysis?.projectedCorners ??
    (homeSummary && awaySummary
      ? Math.max(
          8.2,
          Number(((homeSummary.avgCornersTotal + awaySummary.avgCornersTotal) / 2).toFixed(1))
        )
      : null);

  const combinedCardsAvg =
    matureAnalysis?.projectedCards ??
    (homeSummary && awaySummary
      ? Math.max(
          3.4,
          Number(((homeSummary.avgCardsTotal + awaySummary.avgCardsTotal) / 2).toFixed(1))
        )
      : null);

  const hasEstimatedCorners = Boolean(
    homeSummary?.cornersEstimated || awaySummary?.cornersEstimated
  );
  const hasEstimatedCards = Boolean(
    homeSummary?.cardsEstimated || awaySummary?.cardsEstimated
  );

  const sourceLabel =
    homeSummary?.dataSource === 'history' || awaySummary?.dataSource === 'history'
      ? 'Rata-Rata 5 Laga Terakhir'
      : homeSummary?.dataSource === 'football_data' || awaySummary?.dataSource === 'football_data'
        ? 'Rata-Rata 5 Laga (Football-Data)'
        : homeSummary?.dataSource === 'team_stats' || awaySummary?.dataSource === 'team_stats'
          ? 'Statistik Musim Tim'
          : homeSummary?.dataSource === 'standings' || awaySummary?.dataSource === 'standings'
            ? 'Rata-Rata Klasemen Musim'
            : 'Estimasi Profil Pertandingan';

  const trimmedPick = customPick.trim() || dynamicPredictions?.primary.market || 'Over 2.5';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center md:justify-end bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Analisis ${fixture.teams.home.name} vs ${fixture.teams.away.name}`}
    >
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />

      <section className="relative z-10 w-full md:w-[580px] md:h-full max-h-[94dvh] md:max-h-none bg-[#11161D] border-t md:border-t-0 md:border-l border-[#1E2631] rounded-t-3xl md:rounded-none flex flex-col overflow-hidden">
        <div className="md:hidden pt-3 pb-1 flex justify-center shrink-0">
          <div className="w-10 h-1 rounded-full bg-white/20" />
        </div>

        {/* Sticky Header + Mini Scoreboard */}
        <header className="px-4 sm:px-5 pt-2 pb-3 border-b border-[#1E2631] space-y-3 shrink-0 bg-[#11161D]">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex items-center gap-2">
              <CountryFlag
                country={fixture.league.country}
                flagUrl={fixture.league.flag}
                size="sm"
              />
              <div className="min-w-0">
                <p className="text-[11px] text-[#9CA3AF] truncate">
                  <span className="uppercase tracking-wider font-semibold">
                    {fixture.league.country}
                  </span>{' '}
                  · <span className="text-[#F4F5F6] font-semibold">{fixture.league.name}</span> ·{' '}
                  <span
                    className={`font-mono tabular-nums font-bold ${
                      isLive ? 'text-[#EF4444]' : isFinished ? 'text-[#10B981]' : 'text-[#D1D5DB]'
                    }`}
                  >
                    {isLive
                      ? fixture.fixture.status.short === 'HT'
                        ? 'HT'
                        : `LIVE ${fixture.fixture.status.elapsed ?? 1}'`
                      : isFinished
                        ? `${fixture.fixture.status.short} · Laga Selesai`
                        : `${formatJakartaKickoff(fixture.fixture.date)} WIB`}
                  </span>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup panel analisis"
              className="min-h-[40px] min-w-[40px] rounded-xl bg-[#080B0E] hover:bg-[#171E27] border border-[#1E2631] flex items-center justify-center text-[#D1D5DB] cursor-pointer shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Scoreboard Compact Banner */}
          <div className="rounded-xl bg-[#080B0E] border border-[#1E2631] px-3 py-2.5 flex items-center justify-between gap-2">
            <div className="flex-1 min-w-0 flex items-center gap-2">
              <TeamBadge name={fixture.teams.home.name} logo={fixture.teams.home.logo} size="md" />
              <div className="min-w-0">
                <span className="block text-xs sm:text-sm font-bold text-[#F4F5F6] truncate">
                  {fixture.teams.home.name}
                </span>
                {analysis?.homeRank && (
                  <span className="font-mono text-[10px] text-[#3B82F6]">
                    Peringkat #{analysis.homeRank}
                  </span>
                )}
              </div>
            </div>

            <div className="shrink-0 text-center px-2">
              <div
                className={`font-mono text-xl sm:text-2xl font-extrabold tabular-nums ${
                  isLive ? 'text-[#10B981]' : 'text-[#F4F5F6]'
                }`}
              >
                {fixture.goals.home !== null ? fixture.goals.home : '-'} :{' '}
                {fixture.goals.away !== null ? fixture.goals.away : '-'}
              </div>
              {fixture.score.halftime.home !== null && (
                <div className="font-mono text-[10px] text-[#6B7280] tabular-nums">
                  HT {fixture.score.halftime.home}-{fixture.score.halftime.away}
                </div>
              )}
            </div>

            <div className="flex-1 min-w-0 flex items-center justify-end gap-2">
              <div className="min-w-0 text-right">
                <span className="block text-xs sm:text-sm font-bold text-[#F4F5F6] truncate">
                  {fixture.teams.away.name}
                </span>
                {analysis?.awayRank && (
                  <span className="font-mono text-[10px] text-[#3B82F6]">
                    Peringkat #{analysis.awayRank}
                  </span>
                )}
              </div>
              <TeamBadge name={fixture.teams.away.name} logo={fixture.teams.away.logo} size="md" />
            </div>
          </div>

          {/* 4-Tab Horizontal Bar */}
          <div
            role="tablist"
            aria-label="Detail Analisis Pertandingan"
            className="grid grid-cols-4 gap-1 rounded-xl bg-[#080B0E] p-1 border border-[#1E2631]"
          >
            {DETAIL_TABS.map((tab) => {
              const active = activeDetailTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveDetailTab(tab.id)}
                  className={`py-2 px-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer truncate ${
                    active
                      ? 'bg-[#11161D] text-[#10B981] border border-[#10B981]/35'
                      : 'text-[#9CA3AF] hover:text-[#F4F5F6] border border-transparent'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </header>

        {/* Scrollable Tab Content */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-5">
          {loading && (
            <div className="space-y-3" aria-busy="true">
              <p className="text-xs text-[#9CA3AF]">
                Memuat statistik 5 laga, H2H, susunan pemain, dan klasemen...
              </p>
              <div className="grid grid-cols-2 gap-3">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-24 rounded-2xl bg-[#080B0E] animate-pulse border border-[#1E2631]"
                  />
                ))}
              </div>
            </div>
          )}

          {error && !loading && (
            <div className="rounded-2xl bg-red-950/20 border border-[#EF4444]/35 p-4 flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-[#EF4444] shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-sm font-medium text-red-200">
                  Gagal memuat analisis pertandingan
                </p>
                <p className="text-xs text-red-300/80 mt-1">{error}</p>
                <button
                  type="button"
                  onClick={onRetry}
                  className="mt-3 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#080B0E] border border-[#1E2631] text-xs font-medium text-[#F4F5F6] cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Coba Lagi
                </button>
              </div>
            </div>
          )}

          {!loading && !error && homeSummary && awaySummary && (
            <>
              {/* TAB A: RINGKASAN & POLA */}
              {activeDetailTab === 'summary' && isFinished && (
                <div className="space-y-5">
                  <FinishedMatchStatsAndEvents
                    fixture={fixture}
                    stats={
                      analysis?.matchStatistics && analysis.matchStatistics.length >= 2
                        ? analysis.matchStatistics
                        : fixture.statistics ?? []
                    }
                    events={
                      analysis?.matchEvents && analysis.matchEvents.length > 0
                        ? analysis.matchEvents
                        : fixture.events ?? []
                    }
                  />
                </div>
              )}

              {activeDetailTab === 'summary' && !isFinished && (
                <div className="space-y-5">
                  <FormComparisonCards
                    fixture={fixture}
                    homeSummary={homeSummary}
                    awaySummary={awaySummary}
                    homeRank={analysis?.homeRank}
                    awayRank={analysis?.awayRank}
                  />

                  {/* Live BOJAL Signal Block */}
                  {bojal && liveSource && (
                    <div
                      className={`rounded-2xl p-4 space-y-3 border ${
                        bojal.isLatePhaseClosed
                          ? 'bg-[#190C0E] border-[#EF4444]/40'
                          : bojal.tier === 'BIG_BET'
                            ? 'bg-[#091812] border-[#10B981]/45'
                            : bojal.tier === 'MID_BET'
                              ? 'bg-[#171309] border-[#F59E0B]/40'
                              : 'bg-[#080B0E] border-[#1E2631]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          {bojal.isLatePhaseClosed ? (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#EF4444]/15 border border-[#EF4444]/35 font-mono text-[11px] font-bold text-[#EF4444]">
                              <Lock className="h-3 w-3 shrink-0" />
                              <span>TERKUNCI (85&apos;+) - Sinyal Ditutup</span>
                            </span>
                          ) : (
                            <p
                              className={`text-xs font-mono font-bold ${
                                bojal.tier === 'BIG_BET'
                                  ? 'text-[#10B981]'
                                  : bojal.tier === 'MID_BET'
                                    ? 'text-[#F59E0B]'
                                    : 'text-[#9CA3AF]'
                              }`}
                            >
                              {bojal.tierLabel ?? 'Sinyal BOJAL Live'}
                            </p>
                          )}
                          <h3 className="font-display text-base font-bold text-[#F4F5F6] mt-1">
                            {bojal.isLatePhaseClosed
                              ? "Sinyal Baru Ditutup (Menit ≥ 85')"
                              : bojal.recommendation ?? bojal.signalLabel}
                          </h3>
                        </div>
                        {!bojal.isLatePhaseClosed && (
                          <div className="text-right font-mono tabular-nums">
                            <span
                              className={`text-2xl font-bold ${
                                bojal.tier === 'BIG_BET'
                                  ? 'text-[#10B981]'
                                  : bojal.tier === 'MID_BET'
                                    ? 'text-[#F59E0B]'
                                    : 'text-[#D1D5DB]'
                              }`}
                            >
                              {bojal.intensityScore}
                            </span>
                            <span className="text-xs text-[#9CA3AF]">/100</span>
                          </div>
                        )}
                      </div>

                      {!bojal.isLatePhaseClosed && (
                        <div className="h-1.5 w-full rounded-full bg-[#1E2631] overflow-hidden">
                          <div
                            className={`h-full ${
                              bojal.tier === 'BIG_BET'
                                ? 'bg-[#10B981]'
                                : bojal.tier === 'MID_BET'
                                  ? 'bg-[#F59E0B]'
                                  : 'bg-[#6B7280]'
                            }`}
                            style={{ width: `${bojal.intensityScore}%` }}
                          />
                        </div>
                      )}

                      <p className="text-xs text-[#D1D5DB]">{bojal.reason}</p>

                      {liveSource.statistics && liveSource.statistics.length >= 2 && (
                        <div className="pt-2 border-t border-[#1E2631] grid grid-cols-2 gap-2 text-xs">
                          {[
                            ['Tembakan Tepat', 'Shots on Goal'],
                            ['Total Tembakan', 'Total Shots'],
                            ['Corner', 'Corner Kicks'],
                            ['Penguasaan Bola', 'Ball Possession'],
                            ['Pelanggaran', 'Fouls'],
                            ['Kartu Kuning', 'Yellow Cards'],
                          ].map(([label, statKey]) => {
                            const [h, a] = getLiveStatPair(liveSource, statKey);
                            return (
                              <div
                                key={statKey}
                                className="rounded-xl bg-[#080B0E] border border-[#1E2631] px-3 py-2 flex items-center justify-between"
                              >
                                <span className="text-[#9CA3AF] truncate pr-1">{label}</span>
                                <span className="font-mono font-semibold text-[#F4F5F6] tabular-nums shrink-0">
                                  {h} - {a}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Kesimpulan Analisis Matang 4-Faktor */}
                  {matureAnalysis && (
                    <div className="rounded-2xl bg-[#080B0E] border border-[#1E2631] p-4 space-y-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[#F4F5F6]">
                            Kesimpulan Analisis Matang 4-Faktor
                          </h3>
                          <p className="text-[11px] text-[#6B7280] mt-0.5">
                            Proyeksi Skor:{' '}
                            <span className="font-mono font-bold text-[#10B981] tabular-nums">
                              {matureAnalysis.projectedHomeGoals} - {matureAnalysis.projectedAwayGoals}
                            </span>
                          </p>
                        </div>
                        <span className="px-2 py-0.5 rounded bg-[#11161D] border border-[#1E2631] font-mono text-[10px] font-semibold text-[#3B82F6] shrink-0">
                          {matureAnalysis.tacticalTempoLabel}
                        </span>
                      </div>

                      {/* Win / Draw / Away Probability Bar */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                          <span className="text-[#10B981] font-bold truncate max-w-[38%]">
                            {fixture.teams.home.name} {matureAnalysis.homeWinProb}%
                          </span>
                          <span className="text-[#F59E0B] font-bold shrink-0">
                            Seri {matureAnalysis.drawProb}%
                          </span>
                          <span className="text-[#3B82F6] font-bold truncate max-w-[38%] text-right">
                            {matureAnalysis.awayWinProb}% {fixture.teams.away.name}
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-[#11161D] overflow-hidden flex">
                          <div
                            className="h-full bg-[#10B981]"
                            style={{ width: `${matureAnalysis.homeWinProb}%` }}
                          />
                          <div
                            className="h-full bg-[#F59E0B]"
                            style={{ width: `${matureAnalysis.drawProb}%` }}
                          />
                          <div
                            className="h-full bg-[#3B82F6]"
                            style={{ width: `${matureAnalysis.awayWinProb}%` }}
                          />
                        </div>
                      </div>

                      {/* 4 Compact Stat Chips */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                        <div className="rounded-lg bg-[#11161D] border border-[#1E2631] px-2.5 py-1.5 text-center">
                          <p className="text-[10px] text-[#9CA3AF]">Gol HT</p>
                          <p className="font-mono text-xs font-bold text-[#F4F5F6] tabular-nums">
                            {matureAnalysis.htPercent}%
                          </p>
                        </div>
                        <div className="rounded-lg bg-[#11161D] border border-[#1E2631] px-2.5 py-1.5 text-center">
                          <p className="text-[10px] text-[#9CA3AF]">Over 1.5</p>
                          <p className="font-mono text-xs font-bold text-[#10B981] tabular-nums">
                            {matureAnalysis.over15Percent}%
                          </p>
                        </div>
                        <div className="rounded-lg bg-[#11161D] border border-[#1E2631] px-2.5 py-1.5 text-center">
                          <p className="text-[10px] text-[#9CA3AF]">Over 2.5</p>
                          <p className="font-mono text-xs font-bold text-[#3B82F6] tabular-nums">
                            {matureAnalysis.over25Percent}%
                          </p>
                        </div>
                        <div className="rounded-lg bg-[#11161D] border border-[#1E2631] px-2.5 py-1.5 text-center">
                          <p className="text-[10px] text-[#9CA3AF]">BTTS</p>
                          <p className="font-mono text-xs font-bold text-[#F59E0B] tabular-nums">
                            {matureAnalysis.bttsPercent}%
                          </p>
                        </div>
                      </div>

                      {/* 4-Pillar Compact Breakdown */}
                      <div className="space-y-2 pt-1 border-t border-[#1E2631]">
                        {/* Pilar 1 (35%) */}
                        <div className="rounded-xl bg-[#11161D] border border-[#1E2631] p-2.5 space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-bold text-[#10B981]">
                              Pilar 1 (35%) · Pemain Inti &amp; Absen
                            </span>
                            <span className="font-mono text-[10px] text-[#9CA3AF] tabular-nums shrink-0">
                              Serang {matureAnalysis.homeAttackPower}:{matureAnalysis.awayAttackPower} · Bek{' '}
                              {matureAnalysis.homeDefenseRating}:{matureAnalysis.awayDefenseRating}
                            </span>
                          </div>
                          <ul className="space-y-1">
                            {matureAnalysis.pilar1Notes.map((note, idx) => (
                              <li
                                key={idx}
                                className="text-[11px] text-[#D1D5DB] leading-relaxed flex items-start gap-1.5"
                              >
                                <span className="text-[#10B981] font-bold shrink-0">•</span>
                                <span>{note}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        {/* Pilar 2 (35%) */}
                        <div className="rounded-xl bg-[#11161D] border border-[#1E2631] p-2.5 space-y-1">
                          <p className="text-[11px] font-bold text-[#3B82F6]">
                            Pilar 2 (35%) · 5 Laga &amp; Split Kandang/Tandang
                          </p>
                          <p className="text-[11px] text-[#D1D5DB] leading-relaxed">
                            {matureAnalysis.pilar2Summary}
                          </p>
                        </div>

                        {/* Pilar 3 (15%) */}
                        <div className="rounded-xl bg-[#11161D] border border-[#1E2631] p-2.5 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[11px] font-bold text-[#F59E0B]">
                              Pilar 3 (15%) · Taktik &amp; Formasi
                            </p>
                            <span className="font-mono text-[10px] text-[#9CA3AF] shrink-0">
                              {matureAnalysis.tacticalTempoLabel}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#D1D5DB] leading-relaxed">
                            {matureAnalysis.pilar3Summary}
                          </p>
                        </div>

                        {/* Pilar 4 (15%) */}
                        <div className="rounded-xl bg-[#11161D] border border-[#1E2631] p-2.5 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-1">
                            <p className="text-[11px] font-bold text-[#F4F5F6]">
                              Pilar 4 (15%) · Klasemen &amp; Motivasi
                            </p>
                            <span className="font-mono text-[10px] text-[#9CA3AF]">
                              {matureAnalysis.homeMotivationLabel} vs {matureAnalysis.awayMotivationLabel}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#D1D5DB] leading-relaxed">
                            {matureAnalysis.pilar4Summary}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Rekomendasi Utama Dinamis (Pasaran 1xBet) */}
                  {dynamicPredictions && (
                    <div className="rounded-2xl bg-[#091712] border border-[#10B981]/35 p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono font-semibold text-[#10B981]">
                          Rekomendasi Utama 1xBet · {dynamicPredictions.primary.category}
                        </span>
                        <span className="text-[11px] font-mono text-[#D1D5DB]">
                          Keyakinan {dynamicPredictions.primary.confidence}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => setCustomPick(dynamicPredictions.primary.market)}
                        className="w-full text-left rounded-xl bg-[#0E221A] hover:bg-[#132B21] border border-[#10B981]/35 px-3.5 py-3 transition-colors cursor-pointer"
                      >
                        <p className="font-display text-base font-bold text-[#F4F5F6]">
                          {dynamicPredictions.primary.market}
                        </p>
                        <p className="mt-1 text-xs text-[#9CA3AF] leading-relaxed">
                          {dynamicPredictions.primary.reason}
                        </p>
                      </button>

                      {dynamicPredictions.alternatives.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="text-[11px] text-[#9CA3AF]">
                            Opsi Pasaran Alternatif (klik untuk memilih):
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {dynamicPredictions.alternatives.map((alt) => (
                              <button
                                key={alt.market}
                                type="button"
                                onClick={() => setCustomPick(alt.market)}
                                title={alt.reason}
                                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                                  customPick === alt.market
                                    ? 'bg-[#10B981] text-[#051209] border-[#10B981]'
                                    : 'bg-[#080B0E] text-[#D1D5DB] border-[#1E2631] hover:border-[#3B82F6]/50'
                                }`}
                              >
                                {alt.market}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 4 Key Averages */}
                  <div>
                    <div className="flex items-baseline justify-between mb-2.5">
                      <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[#9CA3AF]">
                        {sourceLabel}
                      </h3>
                      <span className="text-[11px] text-[#6B7280]">Proyeksi gabungan laga</span>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="rounded-xl bg-[#080B0E] border border-[#1E2631] p-3.5">
                        <p className="text-xs text-[#9CA3AF]">Gol Babak 1 (HT)</p>
                        <p className="mt-1 font-mono text-xl font-bold text-[#F4F5F6] tabular-nums">
                          {combinedHtAvg}
                        </p>
                        <p className="mt-1 text-[11px] font-mono text-[#6B7280] tabular-nums">
                          H {homeSummary.avgHtTotal} · A {awaySummary.avgHtTotal}
                        </p>
                      </div>

                      <div className="rounded-xl bg-[#080B0E] border border-[#1E2631] p-3.5">
                        <p className="text-xs text-[#9CA3AF]">Gol Penuh (FT)</p>
                        <p className="mt-1 font-mono text-xl font-bold text-[#10B981] tabular-nums">
                          {combinedFtAvg}
                        </p>
                        <p className="mt-1 text-[11px] font-mono text-[#6B7280] tabular-nums">
                          H {homeSummary.avgFtTotal} · A {awaySummary.avgFtTotal}
                        </p>
                      </div>

                      <div className="rounded-xl bg-[#080B0E] border border-[#1E2631] p-3.5">
                        <p className="text-xs text-[#9CA3AF]">
                          Rata-Rata Corner{hasEstimatedCorners ? ' (Est.)' : ''}
                        </p>
                        <p className="mt-1 font-mono text-xl font-bold text-[#3B82F6] tabular-nums">
                          {combinedCornersAvg}
                        </p>
                        <p className="mt-1 text-[11px] font-mono text-[#6B7280] tabular-nums">
                          H {homeSummary.avgCornersTotal} · A {awaySummary.avgCornersTotal}
                        </p>
                      </div>

                      <div className="rounded-xl bg-[#080B0E] border border-[#1E2631] p-3.5">
                        <p className="text-xs text-[#9CA3AF]">
                          Rata-Rata Kartu{hasEstimatedCards ? ' (Est.)' : ''}
                        </p>
                        <p className="mt-1 font-mono text-xl font-bold text-[#F59E0B] tabular-nums">
                          {combinedCardsAvg}
                        </p>
                        <p className="mt-1 text-[11px] font-mono text-[#6B7280] tabular-nums">
                          H {homeSummary.avgCardsTotal} · A {awaySummary.avgCardsTotal}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Per-Team Attack vs Defense Breakdown */}
                  <div className="rounded-xl bg-[#080B0E] border border-[#1E2631] p-3.5 space-y-2 text-xs">
                    <p className="font-display font-bold text-[#F4F5F6]">
                      Produktivitas Gol (Cetak / Kebobolan per Laga)
                    </p>
                    <div className="flex items-center justify-between text-[#D1D5DB]">
                      <span className="truncate pr-2">{homeSummary.teamName}</span>
                      <span className="font-mono tabular-nums shrink-0 text-[#10B981]">
                        HT {homeSummary.avgHtScored}/{homeSummary.avgHtConceded} · FT{' '}
                        {homeSummary.avgFtScored}/{homeSummary.avgFtConceded}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[#D1D5DB]">
                      <span className="truncate pr-2">{awaySummary.teamName}</span>
                      <span className="font-mono tabular-nums shrink-0 text-[#3B82F6]">
                        HT {awaySummary.avgHtScored}/{awaySummary.avgHtConceded} · FT{' '}
                        {awaySummary.avgFtScored}/{awaySummary.avgFtConceded}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB B: 5 LAGA & H2H */}
              {activeDetailTab === 'history' && (
                <div className="space-y-5">
                  <H2HDenseTable
                    h2hMatches={analysis?.h2hMatches ?? []}
                    homeTeamId={fixture.teams.home.id}
                    homeTeamName={fixture.teams.home.name}
                  />
                  <DenseRecentTable
                    summary={homeSummary}
                    teamLogo={fixture.teams.home.logo}
                  />
                  <DenseRecentTable
                    summary={awaySummary}
                    teamLogo={fixture.teams.away.logo}
                  />
                </div>
              )}

              {/* TAB C: LINEUP */}
              {activeDetailTab === 'lineup' && analysis && (
                <SymmetricalLineupTab
                  homeLineup={analysis.homeLineup}
                  awayLineup={analysis.awayLineup}
                  injuries={analysis.injuries}
                />
              )}

              {/* TAB D: KLASEMEN */}
              {activeDetailTab === 'standings' && (
                <StandingsTab
                  standings={analysis?.standings ?? []}
                  homeId={fixture.teams.home.id}
                  awayId={fixture.teams.away.id}
                  homeName={fixture.teams.home.name}
                  awayName={fixture.teams.away.name}
                  leagueName={fixture.league.name}
                />
              )}
            </>
          )}
        </div>

        {/* Sticky Bottom Custom Pick + Add to Rekap Bill (hidden on FT / locked on 85'+) */}
        {!isFinished && (
          <footer className="px-4 sm:px-5 py-3.5 bg-[#080B0E] border-t border-[#1E2631] space-y-2.5 shrink-0">
            {bojal?.isLatePhaseClosed ? (
              <div className="rounded-xl bg-[#EF4444]/12 border border-[#EF4444]/35 px-3.5 py-2.5 flex items-center justify-center gap-2 text-xs font-mono font-bold text-[#EF4444]">
                <Lock className="h-4 w-4 shrink-0" />
                <span>TERKUNCI (85&apos;+) - Sinyal &amp; Rekap Ditutup</span>
              </div>
            ) : (
              <>
                <div>
                  <label
                    htmlFor="custom-pick-input"
                    className="block text-[11px] font-medium text-[#9CA3AF] mb-1"
                  >
                    Custom Pick / Pasaran Pilihan (dapat diedit bebas):
                  </label>
                  <input
                    id="custom-pick-input"
                    type="text"
                    value={customPick}
                    onChange={(e) => setCustomPick(e.target.value)}
                    placeholder="Contoh: Total Individu Arsenal Over 1.5"
                    className="w-full h-10 rounded-xl bg-[#11161D] border border-[#1E2631] px-3 text-xs text-[#F4F5F6] placeholder:text-[#6B7280] focus:outline-none focus:border-[#10B981]"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => onAddToBill(fixture, trimmedPick)}
                  className={`w-full h-11 rounded-xl font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    isInBill
                      ? 'bg-[#11161D] text-[#10B981] border border-[#10B981]/45 hover:bg-[#171E27]'
                      : 'bg-[#10B981] hover:bg-[#059669] text-[#051209]'
                  }`}
                >
                  {isInBill ? (
                    <>
                      <Check className="h-4 w-4" />
                      <span>Perbarui di Rekap Bill</span>
                    </>
                  ) : (
                    <>
                      <Plus className="h-4 w-4" />
                      <span>Tambah ke Rekap Bill</span>
                    </>
                  )}
                </button>
              </>
            )}
          </footer>
        )}
      </section>
    </div>
  );
}
