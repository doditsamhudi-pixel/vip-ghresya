import { useMemo } from 'react';
import type { ApiFixtureItem } from '../types/football';
import { CountryFlag } from './CountryFlag';
import { MatchCard } from './MatchCard';

interface LiveLeagueGroup {
  leagueKey: string;
  leagueId: number;
  leagueName: string;
  country: string;
  flag?: string | null;
  pinRank: number;
  fixtures: ApiFixtureItem[];
}

interface LiveLeagueFeedProps {
  fixtures: ApiFixtureItem[];
  billIdSet: Set<number>;
  onSelectMatch: (fixture: ApiFixtureItem) => void;
  onToggleBill: (fixture: ApiFixtureItem) => void;
}

function getPriorityRank(leagueId: number, leagueName: string, country: string): number {
  const n = leagueName.toLowerCase();
  const c = country.toLowerCase();

  if (leagueId === 39 || (n === 'premier league' && c === 'england')) return 1;
  if (leagueId === 140 || ((n === 'la liga' || n === 'primera division') && c === 'spain')) return 2;
  if (leagueId === 135 || (n === 'serie a' && c === 'italy')) return 3;
  if (leagueId === 78 || (n === 'bundesliga' && c === 'germany')) return 4;
  if (leagueId === 61 || (n === 'ligue 1' && c === 'france')) return 5;
  if (leagueId === 2 || n.includes('uefa champions league') || n === 'champions league') return 6;
  if (leagueId === 3 || n.includes('uefa europa league') || n === 'europa league') return 7;
  if (leagueId === 274 || (n.includes('liga 1') && c === 'indonesia')) return 8;
  if (leagueId === 98 || n.includes('j1 league') || (n.includes('j-league') && c === 'japan')) return 9;
  return 999;
}

export function LiveLeagueFeed({
  fixtures,
  billIdSet,
  onSelectMatch,
  onToggleBill,
}: LiveLeagueFeedProps) {
  const groups = useMemo<LiveLeagueGroup[]>(() => {
    const map = new Map<string, LiveLeagueGroup>();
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
          pinRank: getPriorityRank(f.league.id, f.league.name, f.league.country),
          fixtures: [],
        };
        map.set(key, group);
      }
      group.fixtures.push(f);
    }

    const list = Array.from(map.values());
    for (const g of list) {
      g.fixtures.sort(
        (a, b) => (b.fixture.status.elapsed ?? 0) - (a.fixture.status.elapsed ?? 0)
      );
    }
    list.sort((a, b) => {
      if (a.pinRank !== b.pinRank) return a.pinRank - b.pinRank;
      return a.leagueName.localeCompare(b.leagueName);
    });
    return list;
  }, [fixtures]);

  return (
    <div className="space-y-4">
      {groups.map((group) => (
        <section key={group.leagueKey} className="space-y-1.5">
          {/* Slim League Header Bar */}
          <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[#0D1218] border border-[#1E2631]">
            <div className="flex items-center gap-2 min-w-0">
              <CountryFlag
                country={group.country}
                flagUrl={group.flag}
                size="sm"
                rounded="sm"
              />
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#9CA3AF] shrink-0">
                {group.country}
              </span>
              <span aria-hidden="true" className="text-[#374151] text-xs">·</span>
              <h2 className="font-display text-xs sm:text-sm font-bold text-[#F4F5F6] truncate">
                {group.leagueName}
              </h2>
            </div>

            <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-[#EF4444] shrink-0 tabular-nums">
              <span className="h-1.5 w-1.5 rounded-full bg-[#EF4444] animate-pulse" aria-hidden="true" />
              {group.fixtures.length} LIVE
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
