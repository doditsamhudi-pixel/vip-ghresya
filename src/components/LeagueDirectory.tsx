import { useMemo } from 'react';
import { ArrowLeft, ChevronRight, Pin } from 'lucide-react';
import type { ApiFixtureItem } from '../types/football';
import { isStrictlyLiveFixture } from '../utils/dateJakarta';
import { CountryFlag } from './CountryFlag';
import { MatchCard } from './MatchCard';

interface LeagueGroup {
  leagueKey: string;
  leagueId: number;
  leagueName: string;
  country: string;
  flag?: string | null;
  pinRank: number;
  liveCount: number;
  fixtures: ApiFixtureItem[];
}

interface LeagueDirectoryProps {
  fixtures: ApiFixtureItem[];
  billIdSet: Set<number>;
  isSearching: boolean;
  selectedLeagueKey: string | null;
  onSelectLeague: (leagueKey: string | null) => void;
  onSelectMatch: (fixture: ApiFixtureItem) => void;
  onToggleBill: (fixture: ApiFixtureItem) => void;
}

function getTop5EuropeRank(leagueId: number, leagueName: string, country: string): number {
  const n = leagueName.toLowerCase();
  const c = country.toLowerCase();

  if (leagueId === 39 || (n === 'premier league' && c === 'england')) return 1;
  if (leagueId === 140 || ((n === 'la liga' || n === 'primera division') && c === 'spain')) return 2;
  if (leagueId === 135 || (n === 'serie a' && c === 'italy')) return 3;
  if (leagueId === 78 || (n === 'bundesliga' && c === 'germany')) return 4;
  if (leagueId === 61 || (n === 'ligue 1' && c === 'france')) return 5;
  return 999;
}

export function LeagueDirectory({
  fixtures,
  billIdSet,
  isSearching,
  selectedLeagueKey,
  onSelectLeague,
  onSelectMatch,
  onToggleBill,
}: LeagueDirectoryProps) {
  const groups = useMemo<LeagueGroup[]>(() => {
    const map = new Map<string, LeagueGroup>();
    for (const f of fixtures) {
      const key = `${f.league.id}_${f.league.name}`;
      let group = map.get(key);
      if (!group) {
        group = {
          leagueKey: key,
          leagueId: f.league.id,
          leagueName: f.league.name,
          country: f.league.country,
          flag: f.league.flag,
          pinRank: getTop5EuropeRank(f.league.id, f.league.name, f.league.country),
          liveCount: 0,
          fixtures: [],
        };
        map.set(key, group);
      }
      group.fixtures.push(f);
      if (isStrictlyLiveFixture(f)) {
        group.liveCount++;
      }
    }

    const list = Array.from(map.values());
    for (const g of list) {
      g.fixtures.sort((a, b) => a.fixture.timestamp - b.fixture.timestamp);
    }

    return list;
  }, [fixtures]);

  const topEuropeGroups = useMemo(
    () =>
      groups
        .filter((g) => g.pinRank <= 5)
        .sort((a, b) => a.pinRank - b.pinRank),
    [groups]
  );

  const worldGroups = useMemo(
    () =>
      groups
        .filter((g) => g.pinRank > 5)
        .sort((a, b) => a.leagueName.localeCompare(b.leagueName)),
    [groups]
  );

  const activeGroup = useMemo(
    () => (selectedLeagueKey ? groups.find((g) => g.leagueKey === selectedLeagueKey) ?? null : null),
    [groups, selectedLeagueKey]
  );

  // Mode Pencarian Langsung: tampilkan hasil pencarian dikelompokkan rapi per liga
  if (isSearching) {
    const ordered = [...topEuropeGroups, ...worldGroups];
    return (
      <div className="space-y-4">
        {ordered.map((group) => (
          <section key={group.leagueKey} className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[#0D1218] border border-[#1E2631]">
              <div className="flex items-center gap-2 min-w-0">
                <CountryFlag country={group.country} flagUrl={group.flag} size="sm" />
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#9CA3AF] shrink-0">
                  {group.country}
                </span>
                <span aria-hidden="true" className="text-[#374151] text-xs">·</span>
                <h2 className="font-display text-xs sm:text-sm font-bold text-[#F4F5F6] truncate">
                  {group.leagueName}
                </h2>
              </div>
              <span className="font-mono text-[11px] text-[#9CA3AF] tabular-nums shrink-0">
                {group.fixtures.length} laga
              </span>
            </div>

            <div className="space-y-1.5">
              {group.fixtures.map((fixture) => (
                <MatchCard
                  key={fixture.fixture.id}
                  fixture={fixture}
                  compact
                  hideLeagueHeader
                  isInBill={billIdSet.has(fixture.fixture.id)}
                  onSelect={onSelectMatch}
                  onToggleBill={onToggleBill}
                />
              ))}
            </div>
          </section>
        ))}
      </div>
    );
  }

  // Drill-Down View: Menampilkan pertandingan khusus dari liga yang diklik
  if (activeGroup) {
    return (
      <div className="space-y-3">
        <div className="rounded-xl bg-[#11161D] border border-[#1E2631] p-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => onSelectLeague(null)}
              className="min-h-[38px] px-3 rounded-lg bg-[#080B0E] hover:bg-[#171E27] border border-[#1E2631] text-xs font-semibold text-[#10B981] flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Semua Liga</span>
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <CountryFlag country={activeGroup.country} flagUrl={activeGroup.flag} size="md" />
              <div className="min-w-0">
                <h2 className="font-display text-sm font-bold text-[#F4F5F6] truncate">
                  {activeGroup.leagueName}
                </h2>
                <p className="text-[11px] uppercase tracking-wider text-[#9CA3AF] truncate">
                  {activeGroup.country}
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeGroup.liveCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#EF4444]/15 border border-[#EF4444]/35 font-mono text-[10px] font-bold text-[#EF4444]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#EF4444] animate-pulse" aria-hidden="true" />
                {activeGroup.liveCount} LIVE
              </span>
            )}
            <span className="font-mono text-xs font-semibold text-[#D1D5DB] tabular-nums">
              {activeGroup.fixtures.length} laga
            </span>
          </div>
        </div>

        <div className="space-y-1.5">
          {activeGroup.fixtures.map((fixture) => (
            <MatchCard
              key={fixture.fixture.id}
              fixture={fixture}
              compact
              hideLeagueHeader
              isInBill={billIdSet.has(fixture.fixture.id)}
              onSelect={onSelectMatch}
              onToggleBill={onToggleBill}
            />
          ))}
        </div>
      </div>
    );
  }

  const renderLeagueRow = (group: LeagueGroup, pinned: boolean) => (
    <button
      key={group.leagueKey}
      type="button"
      onClick={() => onSelectLeague(group.leagueKey)}
      className={`w-full min-h-[60px] px-3.5 py-2.5 rounded-xl bg-[#11161D] hover:bg-[#161D26] border flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
        pinned
          ? 'border-[#10B981]/30 hover:border-[#10B981]/60'
          : 'border-[#1E2631] hover:border-[#2C3746]'
      }`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <CountryFlag country={group.country} flagUrl={group.flag} size="md" rounded="sm" />
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            {pinned && (
              <Pin
                className="h-3.5 w-3.5 text-[#10B981] shrink-0 fill-[#10B981]/25"
                aria-label="Liga Top Eropa"
              />
            )}
            <p className="font-display text-sm font-bold text-[#F4F5F6] truncate">
              {group.leagueName}
            </p>
          </div>
          <p className="text-[11px] text-[#9CA3AF] truncate mt-0.5">{group.country}</p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {group.liveCount > 0 && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#EF4444]/15 border border-[#EF4444]/35 font-mono text-[10px] font-bold text-[#EF4444] tabular-nums">
            <span className="h-1.5 w-1.5 rounded-full bg-[#EF4444] animate-pulse" aria-hidden="true" />
            {group.liveCount} LIVE
          </span>
        )}
        <span className="min-w-[28px] h-7 px-2 rounded-lg bg-[#080B0E] border border-[#1E2631] font-mono text-xs font-bold text-[#F4F5F6] inline-flex items-center justify-center tabular-nums">
          {group.fixtures.length}
        </span>
        <ChevronRight className="h-4 w-4 text-[#6B7280]" />
      </div>
    </button>
  );

  // Initial View: Clean League Directory (Top 5 Europe Pinned + Kompetisi Dunia A-Z)
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between text-xs text-[#9CA3AF] px-0.5">
        <span>
          <span className="font-mono font-semibold text-[#F4F5F6] tabular-nums">
            {groups.length}
          </span>{' '}
          liga ·{' '}
          <span className="font-mono font-semibold text-[#F4F5F6] tabular-nums">
            {fixtures.length}
          </span>{' '}
          pertandingan
        </span>
        <span className="text-[11px] text-[#6B7280]">Pilih liga untuk melihat jadwal</span>
      </div>

      {topEuropeGroups.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-center gap-2 px-0.5">
            <Pin className="h-3.5 w-3.5 text-[#10B981]" />
            <h2 className="font-display text-[11px] font-extrabold uppercase tracking-wider text-[#10B981]">
              LIGA TOP EROPA
            </h2>
          </div>
          <div className="space-y-1.5">
            {topEuropeGroups.map((g) => renderLeagueRow(g, true))}
          </div>
        </section>
      )}

      {worldGroups.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-center justify-between px-0.5">
            <h2 className="font-display text-[11px] font-extrabold uppercase tracking-wider text-[#9CA3AF]">
              KOMPETISI DUNIA [A-Z]
            </h2>
            <span className="font-mono text-[11px] text-[#6B7280] tabular-nums">
              {worldGroups.length} liga
            </span>
          </div>
          <div className="space-y-1.5">
            {worldGroups.map((g) => renderLeagueRow(g, false))}
          </div>
        </section>
      )}
    </div>
  );
}
