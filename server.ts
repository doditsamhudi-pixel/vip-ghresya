import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const API_BASE = 'https://v3.football.api-sports.io';
const FD_API_BASE = 'https://api.football-data.org/v4';
const ESPN_SOCCER_BASE = 'https://site.api.espn.com/apis/site/v2/sports/soccer';
const ESPN_SOCCER_V2_BASE = 'https://site.api.espn.com/apis/v2/sports/soccer';
const THESPORTSDB_BASE = 'https://www.thesportsdb.com/api/v1/json/123';

// Explicitly excludes ids= and last= across all API-Football endpoints
const FIXTURES_ALLOWED_PARAMS = new Set([
  'date',
  'timezone',
  'live',
  'id',
  'team',
  'status',
  'from',
  'to',
  'season',
]);
const H2H_ALLOWED_PARAMS = new Set(['h2h', 'status', 'from', 'to', 'timezone']);
const STATS_ALLOWED_PARAMS = new Set(['fixture', 'team', 'half']);
const LINEUPS_ALLOWED_PARAMS = new Set(['fixture', 'team']);
const SQUADS_ALLOWED_PARAMS = new Set(['team']);
const TEAM_STATS_ALLOWED_PARAMS = new Set(['league', 'season', 'team']);
const STANDINGS_ALLOWED_PARAMS = new Set(['league', 'season', 'team']);
const INJURIES_ALLOWED_PARAMS = new Set(['fixture']);

interface EspnLeagueConfig {
  slug: string;
  leagueId: number;
  name: string;
  country: string;
}

const ESPN_LEAGUES: EspnLeagueConfig[] = [
  { slug: 'eng.1', leagueId: 39, name: 'Premier League', country: 'England' },
  { slug: 'esp.1', leagueId: 140, name: 'La Liga', country: 'Spain' },
  { slug: 'ita.1', leagueId: 135, name: 'Serie A', country: 'Italy' },
  { slug: 'ger.1', leagueId: 78, name: 'Bundesliga', country: 'Germany' },
  { slug: 'fra.1', leagueId: 61, name: 'Ligue 1', country: 'France' },
  { slug: 'uefa.champions', leagueId: 2, name: 'UEFA Champions League', country: 'Europe' },
  { slug: 'uefa.europa', leagueId: 3, name: 'UEFA Europa League', country: 'Europe' },
  { slug: 'idn.1', leagueId: 274, name: 'Liga 1', country: 'Indonesia' },
  { slug: 'jpn.1', leagueId: 98, name: 'J1 League', country: 'Japan' },
  { slug: 'ned.1', leagueId: 88, name: 'Eredivisie', country: 'Netherlands' },
  { slug: 'por.1', leagueId: 94, name: 'Primeira Liga', country: 'Portugal' },
  { slug: 'eng.2', leagueId: 40, name: 'Championship', country: 'England' },
  { slug: 'usa.1', leagueId: 253, name: 'MLS', country: 'USA' },
  { slug: 'tur.1', leagueId: 203, name: 'Super Lig', country: 'Turkey' },
  { slug: 'sau.1', leagueId: 307, name: 'Saudi Pro League', country: 'Saudi Arabia' },
];

function normalizeName(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\b(fc|cf|sc|ac|as|afc|ss|us|cd|ud|rc|rcd|vfl|vfb|tsv|fsv|bsc|fk|sk|bk|cf|utd|united)\b/g, '')
    .replace(/[^a-z0-9]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function namesLikelyMatch(a: string, b: string): boolean {
  const na = normalizeName(a);
  const nb = normalizeName(b);
  if (!na || !nb) return false;
  if (na === nb || na.includes(nb) || nb.includes(na)) return true;
  const wordsA = na.split(' ').filter((w) => w.length >= 3);
  const wordsB = nb.split(' ').filter((w) => w.length >= 3);
  return wordsA.some((w) => wordsB.includes(w));
}

function stableNumericId(raw: string | number | undefined, fallbackSeed = 100000): number {
  const str = String(raw ?? '');
  const parsed = Number(str);
  if (!Number.isNaN(parsed) && parsed > 0) return parsed;
  let hash = fallbackSeed;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) % 90000000;
  }
  return Math.max(10000, hash);
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 7000): Promise<T | null> {
  try {
    const res = await fetch(url, {
      method: 'GET',
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        'User-Agent': 'VIP-GHRESYA-App/1.0',
      },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

function mapEspnPosition(posText?: string | null): string {
  const p = (posText ?? '').toLowerCase();
  if (p === 'g' || p.includes('goal') || p === 'gk') return 'GK';
  if (p === 'd' || p.includes('def') || p.includes('back')) return 'DF';
  if (p === 'm' || p.includes('mid')) return 'MF';
  if (p === 'f' || p.includes('forw') || p.includes('striker') || p.includes('wing')) return 'FW';
  return 'MF';
}

function mapEspnStatus(statusObj: {
  clock?: number;
  displayClock?: string;
  period?: number;
  type?: { state?: string; name?: string; shortDetail?: string; description?: string; completed?: boolean };
}): { long: string; short: string; elapsed: number | null } {
  const state = statusObj?.type?.state ?? 'pre';
  const name = (statusObj?.type?.name ?? '').toUpperCase();
  const shortDetail = (statusObj?.type?.shortDetail ?? '').toUpperCase();
  const desc = statusObj?.type?.description ?? 'Scheduled';
  const displayClock = statusObj?.displayClock ?? '';
  const period = statusObj?.period ?? 0;

  if (name.includes('POSTPONED') || shortDetail === 'PPD') {
    return { long: 'Match Postponed', short: 'PST', elapsed: null };
  }
  if (name.includes('CANCELED') || name.includes('CANCELLED')) {
    return { long: 'Match Cancelled', short: 'CANC', elapsed: null };
  }

  if (state === 'in') {
    if (shortDetail === 'HT' || name.includes('HALFTIME') || desc.toLowerCase().includes('halftime')) {
      return { long: 'Halftime', short: 'HT', elapsed: 45 };
    }
    const clockMatch = displayClock.match(/\d+/);
    let elapsed = clockMatch ? Number(clockMatch[0]) : Math.max(1, Math.round((statusObj?.clock ?? 60) / 60));
    if (!elapsed || Number.isNaN(elapsed)) elapsed = period >= 2 ? 46 : 1;

    if (period === 1) {
      return { long: 'First Half', short: '1H', elapsed: Math.min(45, Math.max(1, elapsed)) };
    }
    if (period === 2) {
      return { long: 'Second Half', short: '2H', elapsed: Math.max(46, elapsed) };
    }
    if (period > 2) {
      return { long: 'Extra Time', short: 'ET', elapsed: Math.max(91, elapsed) };
    }
    return { long: desc, short: 'LIVE', elapsed };
  }

  if (state === 'post' || statusObj?.type?.completed) {
    if (shortDetail.includes('PEN') || name.includes('SHOOTOUT')) {
      return { long: 'Match Finished', short: 'PEN', elapsed: 120 };
    }
    if (shortDetail.includes('AET')) {
      return { long: 'Match Finished', short: 'AET', elapsed: 120 };
    }
    return { long: 'Match Finished', short: 'FT', elapsed: 90 };
  }

  return { long: 'Not Started', short: 'NS', elapsed: null };
}

function mapEspnStatsToApiStats(
  competitor: {
    team?: { id?: string; displayName?: string; logo?: string };
    statistics?: { name?: string; displayValue?: string }[];
  },
  fallbackTeamId: number
) {
  const stats = competitor.statistics ?? [];
  const findVal = (name: string): string | number | null => {
    const found = stats.find((s) => s.name === name);
    if (!found || found.displayValue === undefined) return null;
    if (name === 'possessionPct') {
      const n = Number(found.displayValue.replace('%', '').trim());
      return Number.isNaN(n) ? null : `${Math.round(n)}%`;
    }
    const n = Number(found.displayValue);
    return Number.isNaN(n) ? found.displayValue : n;
  };

  return {
    team: {
      id: stableNumericId(competitor.team?.id, fallbackTeamId),
      name: competitor.team?.displayName ?? 'Team',
      logo: competitor.team?.logo,
    },
    statistics: [
      { type: 'Shots on Goal', value: findVal('shotsOnTarget') },
      { type: 'Total Shots', value: findVal('totalShots') },
      { type: 'Corner Kicks', value: findVal('wonCorners') },
      { type: 'Fouls', value: findVal('foulsCommitted') },
      { type: 'Ball Possession', value: findVal('possessionPct') },
      { type: 'Yellow Cards', value: findVal('yellowCards') },
      { type: 'Red Cards', value: findVal('redCards') },
    ].filter((item) => item.value !== null),
  };
}

interface EspnCompetitorRaw {
  homeAway?: 'home' | 'away';
  score?: string | { value?: number; displayValue?: string };
  winner?: boolean;
  team?: {
    id?: string;
    displayName?: string;
    shortDisplayName?: string;
    logo?: string;
  };
  statistics?: { name?: string; displayValue?: string }[];
}

interface EspnEventRaw {
  id?: string;
  date?: string;
  status?: {
    clock?: number;
    displayClock?: string;
    period?: number;
    type?: {
      state?: string;
      name?: string;
      shortDetail?: string;
      description?: string;
      completed?: boolean;
    };
  };
  competitions?: {
    id?: string;
    date?: string;
    status?: EspnEventRaw['status'];
    competitors?: EspnCompetitorRaw[];
    details?: {
      clock?: { displayValue?: string };
      type?: { text?: string };
      team?: { id?: string };
      scoringPlay?: boolean;
      yellowCard?: boolean;
      redCard?: boolean;
      athletesInvolved?: { id?: string; displayName?: string }[];
    }[];
  }[];
}

function parseEspnScore(score: EspnCompetitorRaw['score']): number | null {
  if (score === undefined || score === null) return null;
  if (typeof score === 'object') {
    if (typeof score.value === 'number') return score.value;
    if (score.displayValue !== undefined) {
      const n = Number(score.displayValue);
      return Number.isNaN(n) ? null : n;
    }
    return null;
  }
  const n = Number(score);
  return Number.isNaN(n) ? null : n;
}

function mapEspnEventToFixture(ev: EspnEventRaw, league: EspnLeagueConfig) {
  const comp = ev.competitions?.[0];
  if (!comp || !comp.competitors || comp.competitors.length < 2) return null;

  const homeComp =
    comp.competitors.find((c) => c.homeAway === 'home') ?? comp.competitors[0];
  const awayComp =
    comp.competitors.find((c) => c.homeAway === 'away') ?? comp.competitors[1];

  const statusRaw = comp.status ?? ev.status ?? {};
  const mappedStatus = mapEspnStatus(statusRaw);

  const isoDate = comp.date ?? ev.date ?? new Date().toISOString();
  const timestamp = Math.floor(new Date(isoDate).getTime() / 1000);

  const homeId = stableNumericId(homeComp.team?.id, 1001);
  const awayId = stableNumericId(awayComp.team?.id, 1002);
  const fixtureId = 800000000 + stableNumericId(ev.id, 10000);

  const isStarted = mappedStatus.short !== 'NS' && mappedStatus.short !== 'PST' && mappedStatus.short !== 'CANC';
  const homeGoals = isStarted ? parseEspnScore(homeComp.score) : null;
  const awayGoals = isStarted ? parseEspnScore(awayComp.score) : null;

  const events = (comp.details ?? []).map((d) => {
    const minMatch = d.clock?.displayValue?.match(/\d+/);
    const elapsed = minMatch ? Number(minMatch[0]) : 1;
    const isGoal = Boolean(d.scoringPlay);
    const isCard = Boolean(d.yellowCard || d.redCard);
    const evTeamId = stableNumericId(d.team?.id, homeId);
    const evTeamName =
      evTeamId === homeId
        ? homeComp.team?.displayName ?? 'Home'
        : awayComp.team?.displayName ?? 'Away';

    return {
      time: { elapsed },
      team: { id: evTeamId, name: evTeamName },
      player: d.athletesInvolved?.[0]
        ? {
            id: stableNumericId(d.athletesInvolved[0].id, 1),
            name: d.athletesInvolved[0].displayName,
          }
        : undefined,
      type: isGoal ? 'Goal' : isCard ? 'Card' : 'Other',
      detail: d.redCard
        ? 'Red Card'
        : d.yellowCard
          ? 'Yellow Card'
          : d.type?.text ?? 'Goal',
    };
  });

  const homeStats = mapEspnStatsToApiStats(homeComp, homeId);
  const awayStats = mapEspnStatsToApiStats(awayComp, awayId);
  const hasStats =
    isStarted &&
    (homeStats.statistics.length > 0 || awayStats.statistics.length > 0);

  return {
    fixture: {
      id: fixtureId,
      timezone: 'Asia/Jakarta',
      date: isoDate,
      timestamp,
      status: mappedStatus,
    },
    league: {
      id: league.leagueId,
      name: league.name,
      country: league.country,
      logo: `https://a.espncdn.com/i/leaguelogos/soccer/500/${league.leagueId}.png`,
    },
    teams: {
      home: {
        id: homeId,
        name: homeComp.team?.displayName ?? 'Home Team',
        logo: homeComp.team?.logo,
        winner: homeComp.winner ?? null,
      },
      away: {
        id: awayId,
        name: awayComp.team?.displayName ?? 'Away Team',
        logo: awayComp.team?.logo,
        winner: awayComp.winner ?? null,
      },
    },
    goals: {
      home: homeGoals,
      away: awayGoals,
    },
    score: {
      halftime: { home: null as number | null, away: null as number | null },
      fulltime: {
        home: mappedStatus.short === 'FT' || mappedStatus.short === 'AET' || mappedStatus.short === 'PEN' ? homeGoals : null,
        away: mappedStatus.short === 'FT' || mappedStatus.short === 'AET' || mappedStatus.short === 'PEN' ? awayGoals : null,
      },
    },
    events,
    statistics: hasStats ? [homeStats, awayStats] : undefined,
    fallbackMeta: {
      source: 'espn' as 'espn' | 'openligadb',
      espnLeagueSlug: league.slug as string | undefined,
      espnEventId: ev.id as string | undefined,
      espnHomeTeamId: homeComp.team?.id as string | undefined,
      espnAwayTeamId: awayComp.team?.id as string | undefined,
    },
  };
}

function guessEspnSlugsForLeague(leagueName: string, leagueId?: number): string[] {
  const byId: Record<number, string> = {
    39: 'eng.1',
    140: 'esp.1',
    135: 'ita.1',
    78: 'ger.1',
    61: 'fra.1',
    2: 'uefa.champions',
    3: 'uefa.europa',
    274: 'idn.1',
    98: 'jpn.1',
    88: 'ned.1',
    94: 'por.1',
    40: 'eng.2',
    253: 'usa.1',
    203: 'tur.1',
    307: 'sau.1',
  };
  const slugs: string[] = [];
  if (leagueId && byId[leagueId]) slugs.push(byId[leagueId]);

  const ln = leagueName.toLowerCase();
  if (ln.includes('premier') && !ln.includes('scottish')) slugs.push('eng.1');
  if (ln.includes('la liga') || ln.includes('primera')) slugs.push('esp.1');
  if (ln.includes('serie a') && !ln.includes('brazil')) slugs.push('ita.1');
  if (ln.includes('bundesliga')) slugs.push('ger.1');
  if (ln.includes('ligue 1')) slugs.push('fra.1');
  if (ln.includes('champions')) slugs.push('uefa.champions');
  if (ln.includes('europa')) slugs.push('uefa.europa');
  if (ln.includes('liga 1')) slugs.push('idn.1');
  if (ln.includes('j1') || ln.includes('j-league') || ln.includes('j.league')) slugs.push('jpn.1');

  for (const l of ESPN_LEAGUES.slice(0, 9)) {
    if (!slugs.includes(l.slug)) slugs.push(l.slug);
  }
  return Array.from(new Set(slugs)).slice(0, 6);
}

async function resolveEspnTeamInSlug(
  slug: string,
  teamName: string
): Promise<{ espnTeamId: string; displayName: string } | null> {
  const teamsResp = await fetchJsonWithTimeout<{
    sports?: { leagues?: { teams?: { team?: { id?: string; displayName?: string; shortDisplayName?: string } }[] }[] }[];
  }>(`${ESPN_SOCCER_BASE}/${slug}/teams`, 5500);

  const list = teamsResp?.sports?.[0]?.leagues?.[0]?.teams ?? [];
  for (const entry of list) {
    const t = entry.team;
    if (!t?.id || !t.displayName) continue;
    if (
      namesLikelyMatch(t.displayName, teamName) ||
      (t.shortDisplayName && namesLikelyMatch(t.shortDisplayName, teamName))
    ) {
      return { espnTeamId: t.id, displayName: t.displayName };
    }
  }
  return null;
}

async function fetchEspnTeamRosterAndSchedule(
  slug: string,
  espnTeamId: string,
  teamId: number,
  teamName: string,
  opponentTeamName?: string
) {
  const [rosterData, scheduleData] = await Promise.all([
    fetchJsonWithTimeout<{
      coach?: { firstName?: string; lastName?: string }[];
      athletes?: {
        id?: string;
        displayName?: string;
        shortName?: string;
        jersey?: string;
        citizenship?: string;
        flag?: { href?: string; alt?: string };
        position?: { abbreviation?: string; name?: string };
        injuries?: { status?: string; shortComment?: string; longComment?: string; type?: { description?: string } }[];
      }[];
    }>(`${ESPN_SOCCER_BASE}/${slug}/teams/${espnTeamId}/roster`, 6000),
    fetchJsonWithTimeout<{
      events?: {
        id?: string;
        date?: string;
        competitions?: {
          date?: string;
          status?: { type?: { state?: string; completed?: boolean } };
          competitors?: {
            homeAway?: 'home' | 'away';
            team?: { id?: string; displayName?: string; logo?: string; logos?: { href?: string }[] };
            score?: { value?: number; displayValue?: string } | string;
          }[];
        }[];
      }[];
    }>(`${ESPN_SOCCER_BASE}/${slug}/teams/${espnTeamId}/schedule`, 6000),
  ]);

  let scheduleEvents = scheduleData?.events ?? [];
  const completedCount = scheduleEvents.filter((ev) => {
    const st = ev.competitions?.[0]?.status?.type;
    return st?.state === 'post' || st?.completed === true;
  }).length;
  if (completedCount < 5 && slug !== 'all') {
    const allSched = await fetchJsonWithTimeout<typeof scheduleData>(
      `${ESPN_SOCCER_BASE}/all/teams/${espnTeamId}/schedule`,
      6000
    );
    if ((allSched?.events?.length ?? 0) > scheduleEvents.length) {
      scheduleEvents = allSched?.events ?? scheduleEvents;
    }
  }

  // ESPN /roster coach endpoint returns ancient retired managers (e.g. Arsene Wenger, Steve Bruce).
  // Never serve stale legacy names; rely on API-Football official lineups or TSDB active manager.
  const coachName = '';

  const rawAthletes = rosterData?.athletes ?? [];
  const gks = rawAthletes.filter((a) => mapEspnPosition(a.position?.abbreviation ?? a.position?.name) === 'GK').slice(0, 1);
  const dfs = rawAthletes.filter((a) => mapEspnPosition(a.position?.abbreviation ?? a.position?.name) === 'DF').slice(0, 4);
  const mfs = rawAthletes.filter((a) => mapEspnPosition(a.position?.abbreviation ?? a.position?.name) === 'MF').slice(0, 3);
  const fws = rawAthletes.filter((a) => mapEspnPosition(a.position?.abbreviation ?? a.position?.name) === 'FW').slice(0, 3);
  const picked = [...gks, ...dfs, ...mfs, ...fws];
  const seenIds = new Set(picked.map((p) => p.id));
  for (const a of rawAthletes) {
    if (picked.length >= 11) break;
    if (!seenIds.has(a.id)) {
      picked.push(a);
      seenIds.add(a.id);
    }
  }

  const mapRawAthlete = (a: (typeof rawAthletes)[number], idx: number) => ({
    id: stableNumericId(a.id, idx + 1),
    name: a.shortName || a.displayName || 'Pemain Inti',
    number: a.jersey && !Number.isNaN(Number(a.jersey)) ? Number(a.jersey) : null,
    pos: mapEspnPosition(a.position?.abbreviation ?? a.position?.name),
    flag: a.flag?.href ?? null,
    nationality: a.citizenship || a.flag?.alt || null,
    photo: null as string | null,
    fallbackPhoto: a.id
      ? `https://a.espncdn.com/i/headshots/soccer/players/full/${a.id}.png`
      : null,
  });

  const allRosterPlayers = rawAthletes.map((a, idx) => mapRawAthlete(a, idx));
  const players = picked.slice(0, 11).map((a, idx) => mapRawAthlete(a, idx));
  const pickedIdSet = new Set(picked.slice(0, 11).map((a) => a.id));
  const substitutes = rawAthletes
    .filter((a) => !pickedIdSet.has(a.id))
    .slice(0, 9)
    .map((a, idx) => mapRawAthlete(a, idx + 20));

  const rosterLookupByName = new Map<string, { flag: string | null; nationality: string | null; fallbackPhoto: string | null }>();
  for (const a of rawAthletes) {
    const nm = a.displayName || a.shortName || '';
    if (nm) {
      rosterLookupByName.set(normalizeName(nm), {
        flag: a.flag?.href ?? null,
        nationality: a.citizenship || a.flag?.alt || null,
        fallbackPhoto: a.id
          ? `https://a.espncdn.com/i/headshots/soccer/players/full/${a.id}.png`
          : null,
      });
    }
  }

  const rosterInjuries = rawAthletes
    .filter((a) => Array.isArray(a.injuries) && a.injuries.length > 0)
    .slice(0, 8)
    .map((a, idx) => {
      const inj = a.injuries![0];
      return {
        player: {
          id: stableNumericId(a.id, idx + 1),
          name: a.shortName || a.displayName || 'Pemain',
          type: inj.status || 'Cedera',
          reason: inj.type?.description || inj.shortComment || inj.status || 'Cedera / Absen',
          flag: a.flag?.href ?? null,
          nationality: a.citizenship || a.flag?.alt || null,
        },
        team: {
          id: teamId,
          name: teamName,
        },
      };
    });

  const allCompleted = scheduleEvents
    .filter((ev) => {
      const st = ev.competitions?.[0]?.status?.type;
      return st?.state === 'post' || st?.completed === true;
    })
    .sort(
      (a, b) =>
        new Date(b.date ?? 0).getTime() - new Date(a.date ?? 0).getTime()
    );

  // Enrich up to 5 recent matches via ESPN event summary for HT scores, corners, cards, & last XI + bench
  interface PastSummaryRaw {
    header?: {
      competitions?: {
        competitors?: {
          homeAway?: 'home' | 'away';
          team?: { id?: string; displayName?: string };
          linescores?: { displayValue?: string }[];
        }[];
      }[];
    };
    boxscore?: {
      teams?: {
        team?: { id?: string; displayName?: string };
        statistics?: { name?: string; displayValue?: string }[];
      }[];
    };
    rosters?: {
      team?: { id?: string; displayName?: string };
      formation?: string;
      roster?: {
        starter?: boolean;
        jersey?: string;
        position?: { abbreviation?: string; name?: string };
        athlete?: { id?: string; displayName?: string; shortName?: string; jersey?: string };
      }[];
    }[];
  }

  const recentFiveEvents = allCompleted.slice(0, 5);
  const pastSummaries = await Promise.all(
    recentFiveEvents.map((ev) =>
      ev.id
        ? fetchJsonWithTimeout<PastSummaryRaw>(
            `${ESPN_SOCCER_BASE}/${slug}/summary?event=${ev.id}`,
            3800
          )
        : Promise.resolve(null)
    )
  );

  // Extract last match Starting XI & Substitutes when official H-1h lineup isn't released yet
  let lastMatchXI: {
    formation: string | null;
    players: typeof players;
    substitutes: typeof players;
  } | null = null;
  const latestSummary = pastSummaries[0];
  if (latestSummary?.rosters) {
    const teamRoster = latestSummary.rosters.find(
      (r) =>
        r.team?.id === espnTeamId ||
        namesLikelyMatch(r.team?.displayName ?? '', teamName)
    );
    if (teamRoster?.roster && teamRoster.roster.length > 0) {
      const starters = teamRoster.roster.filter((p) => p.starter);
      const bench = teamRoster.roster.filter((p) => p.starter === false);
      const chosen = (starters.length >= 9 ? starters : teamRoster.roster).slice(0, 11);
      const mapRosterEntry = (p: (typeof teamRoster.roster)[number], idx: number) => {
        const pName = p.athlete?.shortName || p.athlete?.displayName || 'Pemain';
        const fullName = p.athlete?.displayName || pName;
        const meta =
          rosterLookupByName.get(normalizeName(fullName)) ??
          rosterLookupByName.get(normalizeName(pName));
        const athleteId = p.athlete?.id;
        return {
          id: stableNumericId(athleteId, idx + 1),
          name: pName,
          number:
            (p.jersey || p.athlete?.jersey) &&
            !Number.isNaN(Number(p.jersey || p.athlete?.jersey))
              ? Number(p.jersey || p.athlete?.jersey)
              : null,
          pos: mapEspnPosition(p.position?.abbreviation ?? p.position?.name),
          flag: meta?.flag ?? null,
          nationality: meta?.nationality ?? null,
          photo: null as string | null,
          fallbackPhoto:
            meta?.fallbackPhoto ??
            (athleteId
              ? `https://a.espncdn.com/i/headshots/soccer/players/full/${athleteId}.png`
              : null),
        };
      };

      if (chosen.length >= 7) {
        lastMatchXI = {
          formation: teamRoster.formation ?? null,
          players: chosen.map((p, idx) => mapRosterEntry(p, idx)),
          substitutes: (bench.length > 0 ? bench.slice(0, 9) : []).map((p, idx) =>
            mapRosterEntry(p, idx + 20)
          ),
        };
      }
    }
  }

  const mapScheduleEvent = (
    ev: (typeof allCompleted)[number],
    pastSum?: PastSummaryRaw | null
  ) => {
    const comp = ev.competitions?.[0];
    if (!comp?.competitors || comp.competitors.length < 2) return null;
    const homeComp = comp.competitors.find((c) => c.homeAway === 'home') ?? comp.competitors[0];
    const awayComp = comp.competitors.find((c) => c.homeAway === 'away') ?? comp.competitors[1];
    const isHome =
      homeComp.team?.id === espnTeamId ||
      namesLikelyMatch(homeComp.team?.displayName ?? '', teamName);

    const hScore = parseEspnScore(homeComp.score) ?? 0;
    const aScore = parseEspnScore(awayComp.score) ?? 0;
    const isoDate = comp.date ?? ev.date ?? new Date().toISOString();

    const mappedHomeId = isHome ? teamId : 900000 + stableNumericId(homeComp.team?.id, 1);
    const mappedAwayId = !isHome ? teamId : 900000 + stableNumericId(awayComp.team?.id, 2);

    let htHome: number | null = null;
    let htAway: number | null = null;
    const headerComps = pastSum?.header?.competitions?.[0]?.competitors;
    if (headerComps && headerComps.length >= 2) {
      const hHdr = headerComps.find((c) => c.homeAway === 'home') ?? headerComps[0];
      const aHdr = headerComps.find((c) => c.homeAway === 'away') ?? headerComps[1];
      const h1 = hHdr.linescores?.[0]?.displayValue;
      const a1 = aHdr.linescores?.[0]?.displayValue;
      if (h1 !== undefined && a1 !== undefined && !Number.isNaN(Number(h1)) && !Number.isNaN(Number(a1))) {
        htHome = Number(h1);
        htAway = Number(a1);
      }
    }

    let statistics: ReturnType<typeof mapEspnStatsToApiStats>[] | undefined;
    const boxTeams = pastSum?.boxscore?.teams;
    if (boxTeams && boxTeams.length >= 2) {
      const hBox =
        boxTeams.find(
          (b) =>
            (homeComp.team?.id && b.team?.id === homeComp.team.id) ||
            namesLikelyMatch(b.team?.displayName ?? '', homeComp.team?.displayName ?? '')
        ) ?? boxTeams[0];
      const aBox = boxTeams.find((b) => b !== hBox) ?? boxTeams[1];
      const sH = mapEspnStatsToApiStats(hBox, mappedHomeId);
      const sA = mapEspnStatsToApiStats(aBox, mappedAwayId);
      sH.team.id = mappedHomeId;
      sA.team.id = mappedAwayId;
      if (sH.statistics.length > 0 || sA.statistics.length > 0) {
        statistics = [sH, sA];
      }
    }

    return {
      fixture: {
        id: 850000000 + stableNumericId(ev.id, 5000),
        timezone: 'Asia/Jakarta',
        date: isoDate,
        timestamp: Math.floor(new Date(isoDate).getTime() / 1000),
        status: { long: 'Match Finished', short: 'FT', elapsed: 90 },
      },
      league: { id: 0, name: slug, country: 'World' },
      teams: {
        home: {
          id: mappedHomeId,
          name: homeComp.team?.displayName ?? 'Home',
          logo:
            homeComp.team?.logo ??
            homeComp.team?.logos?.[0]?.href ??
            (homeComp.team?.id
              ? `https://a.espncdn.com/i/teamlogos/soccer/500/${homeComp.team.id}.png`
              : undefined),
        },
        away: {
          id: mappedAwayId,
          name: awayComp.team?.displayName ?? 'Away',
          logo:
            awayComp.team?.logo ??
            awayComp.team?.logos?.[0]?.href ??
            (awayComp.team?.id
              ? `https://a.espncdn.com/i/teamlogos/soccer/500/${awayComp.team.id}.png`
              : undefined),
        },
      },
      goals: { home: hScore, away: aScore },
      score: {
        halftime: { home: htHome, away: htAway },
        fulltime: { home: hScore, away: aScore },
      },
      statistics,
    };
  };

  const matches = recentFiveEvents
    .map((ev, idx) => mapScheduleEvent(ev, pastSummaries[idx]))
    .filter((m): m is NonNullable<typeof m> => m !== null);

  const h2hMatches = opponentTeamName
    ? allCompleted
        .filter((ev) => {
          const comps = ev.competitions?.[0]?.competitors ?? [];
          return comps.some((c) => namesLikelyMatch(c.team?.displayName ?? '', opponentTeamName));
        })
        .slice(0, 5)
        .map((ev) => mapScheduleEvent(ev, null))
        .filter((m): m is NonNullable<typeof m> => m !== null)
    : [];

  return {
    coachName,
    players,
    substitutes,
    allRosterPlayers,
    lastMatchXI,
    matches,
    h2hMatches,
    rosterInjuries,
  };
}

async function fetchEspnStandingsForSlug(slug: string) {
  const json = await fetchJsonWithTimeout<{
    children?: {
      standings?: {
        entries?: {
          note?: { color?: string; description?: string; rank?: number };
          team?: { id?: string; displayName?: string; logos?: { href?: string }[] };
          stats?: { name?: string; value?: number; displayValue?: string }[];
        }[];
      };
    }[];
  }>(`${ESPN_SOCCER_V2_BASE}/${slug}/standings`, 6000);

  const entries = json?.children?.[0]?.standings?.entries ?? [];
  return entries.map((entry, index) => {
    const statVal = (name: string): number => {
      const s = entry.stats?.find((st) => st.name === name);
      if (!s) return 0;
      if (typeof s.value === 'number') return s.value;
      const n = Number(s.displayValue);
      return Number.isNaN(n) ? 0 : n;
    };
    const noteDesc = (entry.note?.description ?? '').toLowerCase();
    let zoneType: 'ucl' | 'uel' | 'relegation' | 'none' = 'none';
    if (noteDesc.includes('champions')) zoneType = 'ucl';
    else if (noteDesc.includes('europa') || noteDesc.includes('conference')) zoneType = 'uel';
    else if (noteDesc.includes('relegat') || noteDesc.includes('playoff')) zoneType = 'relegation';

    return {
      rank: statVal('rank') || index + 1,
      teamId: stableNumericId(entry.team?.id, index + 1),
      teamName: entry.team?.displayName ?? 'Team',
      teamLogo: entry.team?.logos?.[0]?.href,
      played: statVal('gamesPlayed'),
      win: statVal('wins'),
      draw: statVal('ties'),
      lose: statVal('losses'),
      goalsFor: statVal('pointsFor'),
      goalsAgainst: statVal('pointsAgainst'),
      points: statVal('points'),
      zoneLabel: entry.note?.description,
      zoneType,
    };
  });
}

const tsdbTeamCache = new Map<
  string,
  {
    expiresAt: number;
    data: {
      coachName: string;
      players: {
        id: number;
        name: string;
        number: number | null;
        pos: string;
        flag: string | null;
        nationality: string | null;
        photo: string | null;
      }[];
      matches: unknown[];
    };
  }
>();

async function fetchTheSportsDbTeamFallback(
  teamId: number,
  teamName: string,
  includeLastMatches = true
) {
  const cacheKey = normalizeName(teamName);
  const cached = tsdbTeamCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const search = await fetchJsonWithTimeout<{
    teams?: {
      idTeam?: string;
      strTeam?: string;
      strManager?: string;
      strSport?: string;
    }[];
  }>(`${THESPORTSDB_BASE}/searchteams.php?t=${encodeURIComponent(teamName)}`, 5000);

  const soccerTeams = (search?.teams ?? []).filter(
    (t) => (t.strSport ?? '').toLowerCase() === 'soccer'
  );
  const soccerTeam =
    soccerTeams.find((t) => normalizeName(t.strTeam ?? '') === normalizeName(teamName)) ??
    soccerTeams.find((t) => namesLikelyMatch(t.strTeam ?? '', teamName)) ??
    soccerTeams[0];
  if (!soccerTeam?.idTeam) {
    return { coachName: '', players: [], matches: [] };
  }

  const [lastEvents, playersRes] = await Promise.all([
    includeLastMatches
      ? fetchJsonWithTimeout<{
          results?: {
            idEvent?: string;
            dateEvent?: string;
            strTimestamp?: string;
            strHomeTeam?: string;
            strAwayTeam?: string;
            strHomeTeamBadge?: string | null;
            strAwayTeamBadge?: string | null;
            intHomeScore?: string | null;
            intAwayScore?: string | null;
            strLeague?: string;
          }[];
        }>(`${THESPORTSDB_BASE}/eventslast.php?id=${soccerTeam.idTeam}`, 5000)
      : Promise.resolve(null),
    fetchJsonWithTimeout<{
      player?: {
        idPlayer?: string;
        strPlayer?: string;
        strPosition?: string;
        strNumber?: string;
        strNationality?: string;
        strCutout?: string | null;
        strThumb?: string | null;
      }[];
    }>(`${THESPORTSDB_BASE}/lookup_all_players.php?id=${soccerTeam.idTeam}`, 5000),
  ]);

  const allTsdbPlayers = (playersRes?.player ?? []).map((p, idx) => ({
    id: stableNumericId(p.idPlayer, idx + 1),
    name: p.strPlayer ?? 'Pemain Inti',
    number: p.strNumber && !Number.isNaN(Number(p.strNumber)) ? Number(p.strNumber) : null,
    pos: mapEspnPosition(p.strPosition),
    flag: null as string | null,
    nationality: p.strNationality || null,
    photo: p.strCutout || p.strThumb || null,
  }));

  const matches = (lastEvents?.results ?? [])
    .filter((r) => r.intHomeScore !== null && r.intAwayScore !== null)
    .slice(0, 5)
    .map((r) => {
      const hScore = Number(r.intHomeScore ?? 0);
      const aScore = Number(r.intAwayScore ?? 0);
      const isHome = namesLikelyMatch(r.strHomeTeam ?? '', teamName);
      const isoDate = r.strTimestamp || `${r.dateEvent ?? '2026-01-01'}T19:00:00Z`;
      return {
        fixture: {
          id: 880000000 + stableNumericId(r.idEvent, 900),
          timezone: 'Asia/Jakarta',
          date: isoDate,
          timestamp: Math.floor(new Date(isoDate).getTime() / 1000),
          status: { long: 'Match Finished', short: 'FT', elapsed: 90 },
        },
        league: { id: 0, name: r.strLeague ?? 'League', country: 'World' },
        teams: {
          home: {
            id: isHome ? teamId : 9100001,
            name: r.strHomeTeam ?? 'Home',
            logo: r.strHomeTeamBadge || undefined,
          },
          away: {
            id: !isHome ? teamId : 9100002,
            name: r.strAwayTeam ?? 'Away',
            logo: r.strAwayTeamBadge || undefined,
          },
        },
        goals: { home: hScore, away: aScore },
        score: {
          halftime: { home: null, away: null },
          fulltime: { home: hScore, away: aScore },
        },
      };
    });

  const result = {
    coachName: soccerTeam.strManager?.trim() ?? '',
    players: allTsdbPlayers,
    matches,
  };
  tsdbTeamCache.set(cacheKey, {
    expiresAt: Date.now() + 12 * 60 * 60 * 1000,
    data: result,
  });
  return result;
}

async function forwardApiSports(
  endpointPath: string,
  allowedParams: Set<string>,
  req: express.Request,
  res: express.Response
) {
  const apiKeyHeader = req.headers['x-apisports-key'];
  const apiKey = typeof apiKeyHeader === 'string' ? apiKeyHeader.trim() : '';

  if (!apiKey) {
    res.status(400).json({
      error: 'API Key api-sports.io belum diatur.',
    });
    return;
  }

  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(req.query)) {
    if (allowedParams.has(key) && typeof value === 'string' && value.trim() !== '') {
      searchParams.set(key, value.trim());
    }
  }

  const targetUrl = `${API_BASE}${endpointPath}?${searchParams.toString()}`;

  try {
    const upstream = await fetch(targetUrl, {
      method: 'GET',
      headers: {
        'x-apisports-key': apiKey,
      },
      signal: AbortSignal.timeout(9000),
    });

    const remaining = upstream.headers.get('x-ratelimit-requests-remaining');
    const limit = upstream.headers.get('x-ratelimit-requests-limit');
    const data = (await upstream.json()) as {
      errors?: Record<string, string> | unknown[];
      results?: number;
      response?: unknown;
    };

    const hasObjectErrors =
      data.errors &&
      !Array.isArray(data.errors) &&
      Object.keys(data.errors).length > 0;

    if (!upstream.ok || hasObjectErrors) {
      const errorMessages = hasObjectErrors
        ? Object.values(data.errors as Record<string, string>).join(' · ')
        : `Permintaan API gagal (${upstream.status})`;

      res.status(upstream.ok ? 400 : upstream.status).json({
        error: errorMessages,
        quota: {
          remaining: remaining !== null ? Number(remaining) : null,
          limit: limit !== null ? Number(limit) : null,
        },
      });
      return;
    }

    res.json({
      results: data.results ?? 0,
      response: data.response ?? [],
      quota: {
        remaining: remaining !== null ? Number(remaining) : null,
        limit: limit !== null ? Number(limit) : null,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal menghubungi server API-Football';
    res.status(502).json({ error: message });
  }
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/football/fixtures', (req, res) => {
    void forwardApiSports('/fixtures', FIXTURES_ALLOWED_PARAMS, req, res);
  });

  app.get('/api/football/fixtures/headtohead', (req, res) => {
    void forwardApiSports('/fixtures/headtohead', H2H_ALLOWED_PARAMS, req, res);
  });

  app.get('/api/football/fixtures/statistics', (req, res) => {
    void forwardApiSports('/fixtures/statistics', STATS_ALLOWED_PARAMS, req, res);
  });

  app.get('/api/football/fixtures/lineups', (req, res) => {
    void forwardApiSports('/fixtures/lineups', LINEUPS_ALLOWED_PARAMS, req, res);
  });

  app.get('/api/football/players/squads', (req, res) => {
    void forwardApiSports('/players/squads', SQUADS_ALLOWED_PARAMS, req, res);
  });

  app.get('/api/football/teams/statistics', (req, res) => {
    void forwardApiSports('/teams/statistics', TEAM_STATS_ALLOWED_PARAMS, req, res);
  });

  app.get('/api/football/standings', (req, res) => {
    void forwardApiSports('/standings', STANDINGS_ALLOWED_PARAMS, req, res);
  });

  app.get('/api/football/injuries', (req, res) => {
    void forwardApiSports('/injuries', INJURIES_ALLOWED_PARAMS, req, res);
  });

  // Fallback Gratis Tanpa Limit Harian: Public API ESPN Soccer (+ OpenLigaDB Bundesliga)
  app.get('/api/fallback/fixtures', async (req, res) => {
    const dateParam = typeof req.query.date === 'string' ? req.query.date.trim() : '';
    const liveParam = typeof req.query.live === 'string' ? req.query.live.trim() : '';
    const isLiveQuery = liveParam === 'all';
    const espnDate = dateParam ? dateParam.replace(/-/g, '') : '';

    try {
      const qs = espnDate && !isLiveQuery ? `?dates=${espnDate}` : '';
      const [leagueResults, allScoreboard] = await Promise.all([
        Promise.all(
          ESPN_LEAGUES.map(async (league) => {
            const json = await fetchJsonWithTimeout<{ events?: EspnEventRaw[] }>(
              `${ESPN_SOCCER_BASE}/${league.slug}/scoreboard${qs}`,
              6500
            );
            const events = json?.events ?? [];
            return events
              .map((ev) => mapEspnEventToFixture(ev, league))
              .filter((item): item is NonNullable<typeof item> => item !== null);
          })
        ),
        fetchJsonWithTimeout<{
          leagues?: { id?: string; name?: string; abbreviation?: string; slug?: string }[];
          events?: (EspnEventRaw & { season?: { slug?: string } })[];
        }>(`${ESPN_SOCCER_BASE}/all/scoreboard${qs}`, 6500),
      ]);

      const mergedMap = new Map<number, NonNullable<ReturnType<typeof mapEspnEventToFixture>>>();
      for (const item of leagueResults.flat()) {
        mergedMap.set(item.fixture.id, item);
      }

      if (allScoreboard?.events) {
        const defaultLeagueInfo = allScoreboard.leagues?.[0];
        for (const ev of allScoreboard.events) {
          const evId = 800000000 + stableNumericId(ev.id, 10000);
          if (mergedMap.has(evId)) continue;
          const rawSeasonSlug = ev.season?.slug ?? defaultLeagueInfo?.slug ?? 'world.soccer';
          const cleanedName =
            defaultLeagueInfo?.name && defaultLeagueInfo.name !== 'Soccer'
              ? defaultLeagueInfo.name
              : rawSeasonSlug
                  .replace(/^\d{4}(-\d{2})?-/, '')
                  .replace(/-/g, ' ')
                  .replace(/\b\w/g, (c) => c.toUpperCase());
          const rawSlug = defaultLeagueInfo?.slug && defaultLeagueInfo.slug !== 'soccer' ? defaultLeagueInfo.slug : '';
          const mapped = mapEspnEventToFixture(ev, {
            slug: rawSlug,
            leagueId: stableNumericId(defaultLeagueInfo?.id, 999),
            name: cleanedName || 'International Soccer',
            country: 'World',
          });
          if (mapped) mergedMap.set(mapped.fixture.id, mapped);
        }
      }

      let fixtures = Array.from(mergedMap.values());

      if (isLiveQuery) {
        const nowSec = Math.floor(Date.now() / 1000);
        fixtures = fixtures.filter((f) => {
          const s = f.fixture.status.short;
          const isLiveStatus = ['1H', 'HT', '2H', 'ET', 'BT', 'P', 'LIVE'].includes(s);
          return isLiveStatus && f.fixture.timestamp <= nowSec + 120;
        });
      }

      // OpenLigaDB cadangan ekstra untuk Bundesliga bila belum ada dari ESPN
      if (!isLiveQuery && dateParam && !fixtures.some((f) => f.league.id === 78)) {
        const blMatches = await fetchJsonWithTimeout<
          {
            matchID?: number;
            matchDateTimeUTC?: string;
            matchIsFinished?: boolean;
            team1?: { teamId?: number; teamName?: string; teamIconUrl?: string };
            team2?: { teamId?: number; teamName?: string; teamIconUrl?: string };
            matchResults?: { resultTypeID?: number; pointsTeam1?: number; pointsTeam2?: number }[];
          }[]
        >('https://api.openligadb.de/getmatchdata/bl1', 5000);

        if (Array.isArray(blMatches)) {
          for (const m of blMatches) {
            if (!m.matchDateTimeUTC?.startsWith(dateParam)) continue;
            const ftRes = m.matchResults?.find((r) => r.resultTypeID === 2);
            const htRes = m.matchResults?.find((r) => r.resultTypeID === 1);
            const iso = m.matchDateTimeUTC;
            fixtures.push({
              fixture: {
                id: 890000000 + (m.matchID ?? 1),
                timezone: 'Asia/Jakarta',
                date: iso,
                timestamp: Math.floor(new Date(iso).getTime() / 1000),
                status: m.matchIsFinished
                  ? { long: 'Match Finished', short: 'FT', elapsed: 90 }
                  : { long: 'Not Started', short: 'NS', elapsed: null },
              },
              league: {
                id: 78,
                name: 'Bundesliga',
                country: 'Germany',
                logo: 'https://a.espncdn.com/i/leaguelogos/soccer/500/78.png',
              },
              teams: {
                home: {
                  id: m.team1?.teamId ?? 7801,
                  name: m.team1?.teamName ?? 'Home',
                  logo: m.team1?.teamIconUrl,
                  winner: null,
                },
                away: {
                  id: m.team2?.teamId ?? 7802,
                  name: m.team2?.teamName ?? 'Away',
                  logo: m.team2?.teamIconUrl,
                  winner: null,
                },
              },
              goals: {
                home: m.matchIsFinished ? (ftRes?.pointsTeam1 ?? 0) : null,
                away: m.matchIsFinished ? (ftRes?.pointsTeam2 ?? 0) : null,
              },
              score: {
                halftime: {
                  home: htRes?.pointsTeam1 ?? null,
                  away: htRes?.pointsTeam2 ?? null,
                },
                fulltime: {
                  home: m.matchIsFinished ? (ftRes?.pointsTeam1 ?? null) : null,
                  away: m.matchIsFinished ? (ftRes?.pointsTeam2 ?? null) : null,
                },
              },
              events: [],
              statistics: undefined,
              fallbackMeta: {
                source: 'openligadb',
                espnLeagueSlug: 'ger.1',
                espnEventId: undefined,
                espnHomeTeamId: undefined,
                espnAwayTeamId: undefined,
              },
            });
          }
        }
      }

      res.json({
        source: 'espn_multisource',
        results: fixtures.length,
        response: fixtures,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal memuat mode cadangan ESPN';
      res.status(502).json({ error: message });
    }
  });

  // Fallback Detail Match: Lineup, Pelatih, Cedera, dan 5 Laga Terakhir via ESPN + TheSportsDB
  app.get('/api/fallback/match-details', async (req, res) => {
    const homeTeamName = typeof req.query.homeTeamName === 'string' ? req.query.homeTeamName.trim() : '';
    const awayTeamName = typeof req.query.awayTeamName === 'string' ? req.query.awayTeamName.trim() : '';
    const leagueName = typeof req.query.leagueName === 'string' ? req.query.leagueName.trim() : '';
    const leagueId = Number(req.query.leagueId) || 0;
    const homeTeamId = Number(req.query.homeTeamId) || 1;
    const awayTeamId = Number(req.query.awayTeamId) || 2;
    let espnLeagueSlug = typeof req.query.espnLeagueSlug === 'string' ? req.query.espnLeagueSlug.trim() : '';
    const espnEventId = typeof req.query.espnEventId === 'string' ? req.query.espnEventId.trim() : '';
    let espnHomeTeamId = typeof req.query.espnHomeTeamId === 'string' ? req.query.espnHomeTeamId.trim() : '';
    let espnAwayTeamId = typeof req.query.espnAwayTeamId === 'string' ? req.query.espnAwayTeamId.trim() : '';

    try {
      // 1. Jika belum ada ID tim ESPN, cari berdasarkan nama tim di slug liga kandidat
      if (!espnHomeTeamId || !espnAwayTeamId) {
        const candidateSlugs = espnLeagueSlug
          ? [espnLeagueSlug]
          : guessEspnSlugsForLeague(leagueName, leagueId);

        for (const slug of candidateSlugs) {
          const [hMatch, aMatch] = await Promise.all([
            !espnHomeTeamId && homeTeamName ? resolveEspnTeamInSlug(slug, homeTeamName) : null,
            !espnAwayTeamId && awayTeamName ? resolveEspnTeamInSlug(slug, awayTeamName) : null,
          ]);
          if (hMatch || aMatch) {
            espnLeagueSlug = slug;
            if (hMatch) espnHomeTeamId = hMatch.espnTeamId;
            if (aMatch) espnAwayTeamId = aMatch.espnTeamId;
            if (espnHomeTeamId && espnAwayTeamId) break;
          }
        }
      }

      // 2. Ambil summary event ESPN (rosters, statistik FT/Live, gol/kartu, H2H, cedera) jika espnEventId tersedia
      interface EspnSummaryResponse {
        header?: {
          competitions?: {
            competitors?: {
              homeAway?: 'home' | 'away';
              team?: { id?: string; displayName?: string; logo?: string };
            }[];
            details?: {
              clock?: { displayValue?: string };
              type?: { text?: string };
              team?: { id?: string };
              scoringPlay?: boolean;
              yellowCard?: boolean;
              redCard?: boolean;
              ownGoal?: boolean;
              penaltyKick?: boolean;
              athletesInvolved?: { id?: string; displayName?: string; shortName?: string }[];
              participants?: { athlete?: { id?: string; displayName?: string; shortName?: string } }[];
            }[];
          }[];
        };
        keyEvents?: {
          type?: { text?: string; type?: string };
          text?: string;
          clock?: { displayValue?: string };
          scoringPlay?: boolean;
          team?: { id?: string; displayName?: string };
          participants?: { athlete?: { id?: string; displayName?: string } }[];
        }[];
        boxscore?: {
          teams?: {
            team?: { id?: string; displayName?: string; logo?: string };
            statistics?: { name?: string; displayValue?: string }[];
          }[];
        };
        rosters?: {
          team?: { id?: string; displayName?: string };
          formation?: string;
          roster?: {
            starter?: boolean;
            jersey?: string;
            position?: { abbreviation?: string; name?: string };
            athlete?: { id?: string; displayName?: string; shortName?: string; jersey?: string };
          }[];
        }[];
        injuries?: {
          team?: { id?: string; displayName?: string };
          injuries?: {
            athlete?: { id?: string; displayName?: string };
            status?: string;
            type?: { description?: string };
          }[];
        }[];
        headToHeadGames?: {
          events?: {
            id?: string;
            date?: string;
            competitions?: {
              date?: string;
              competitors?: {
                homeAway?: 'home' | 'away';
                team?: { id?: string; displayName?: string; logo?: string };
                score?: string | { value?: number; displayValue?: string };
              }[];
            }[];
            competitors?: {
              homeAway?: 'home' | 'away';
              team?: { id?: string; displayName?: string; logo?: string };
              score?: string | { value?: number; displayValue?: string };
            }[];
          }[];
        }[];
        seasonseries?: {
          type?: string;
          events?: {
            id?: string;
            date?: string;
            status?: string;
            statusType?: { state?: string; completed?: boolean };
            competitors?: {
              homeAway?: 'home' | 'away';
              team?: { id?: string; displayName?: string; logo?: string };
              score?: string | { value?: number; displayValue?: string };
            }[];
            competitionName?: string;
          }[];
        }[];
      }

      const summary =
        espnLeagueSlug && espnEventId
          ? await fetchJsonWithTimeout<EspnSummaryResponse>(
              `${ESPN_SOCCER_BASE}/${espnLeagueSlug}/summary?event=${espnEventId}`,
              6500
            )
          : null;

      // 3. Ambil roster + jadwal 5 laga terakhir + H2H + klasemen dari ESPN + foto dari TheSportsDB
      const emptyEspn = {
        coachName: '',
        players: [],
        substitutes: [],
        allRosterPlayers: [],
        lastMatchXI: null,
        matches: [],
        h2hMatches: [],
        rosterInjuries: [],
      };

      const [homeEspn, awayEspn, rawStandings, homeTsdb, awayTsdb] = await Promise.all([
        espnLeagueSlug && espnHomeTeamId
          ? fetchEspnTeamRosterAndSchedule(
              espnLeagueSlug,
              espnHomeTeamId,
              homeTeamId,
              homeTeamName,
              awayTeamName
            )
          : Promise.resolve(emptyEspn),
        espnLeagueSlug && espnAwayTeamId
          ? fetchEspnTeamRosterAndSchedule(
              espnLeagueSlug,
              espnAwayTeamId,
              awayTeamId,
              awayTeamName,
              homeTeamName
            )
          : Promise.resolve(emptyEspn),
        espnLeagueSlug
          ? fetchEspnStandingsForSlug(espnLeagueSlug)
          : Promise.resolve([]),
        fetchTheSportsDbTeamFallback(homeTeamId, homeTeamName, true),
        fetchTheSportsDbTeamFallback(awayTeamId, awayTeamName, true),
      ]);

      let standings = rawStandings;
      if (standings.length === 0) {
        const lowerLeague = leagueName.toLowerCase();
        const isCup =
          lowerLeague.includes('cup') ||
          lowerLeague.includes('trophy') ||
          lowerLeague.includes('piala') ||
          lowerLeague.includes('champions') ||
          lowerLeague.includes('europa');
        if (!isCup) {
          const fallbackSlug = guessEspnSlugsForLeague(leagueName, leagueId)[0];
          if (fallbackSlug && fallbackSlug !== espnLeagueSlug) {
            standings = await fetchEspnStandingsForSlug(fallbackSlug);
          }
        }
      }

      const allEspnRosterPool = [...homeEspn.allRosterPlayers, ...awayEspn.allRosterPlayers];

      const attachPhotos = (
        list: {
          id: number;
          name: string;
          number: number | null;
          pos: string;
          flag: string | null;
          nationality: string | null;
          photo?: string | null;
          fallbackPhoto?: string | null;
        }[],
        tsdbPlayers: typeof homeTsdb.players
      ) =>
        list.map((p) => {
          const matched =
            tsdbPlayers.find((tp) => namesLikelyMatch(tp.name, p.name)) ??
            (p.number !== null ? tsdbPlayers.find((tp) => tp.number === p.number) : undefined);
          return {
            ...p,
            photo: p.photo ?? matched?.photo ?? p.fallbackPhoto ?? null,
            fallbackPhoto: p.fallbackPhoto ?? null,
            nationality: p.nationality ?? matched?.nationality ?? null,
          };
        });

      const extractSummaryRoster = (targetTeamId: string, targetName: string) => {
        const found = (summary?.rosters ?? []).find(
          (r) =>
            (targetTeamId && r.team?.id === targetTeamId) ||
            namesLikelyMatch(r.team?.displayName ?? '', targetName)
        );
        if (!found || !found.roster || found.roster.length === 0) return null;
        const starters = found.roster.filter((p) => p.starter);
        const bench = found.roster.filter((p) => p.starter === false);
        const list = (starters.length >= 7 ? starters : found.roster).slice(0, 11);

        const mapSumPlayer = (p: (typeof found.roster)[number], idx: number) => {
          const pName = p.athlete?.shortName || p.athlete?.displayName || 'Pemain';
          const fullName = p.athlete?.displayName || pName;
          const rosterMatch =
            allEspnRosterPool.find((rp) => namesLikelyMatch(rp.name, fullName)) ??
            allEspnRosterPool.find((rp) => namesLikelyMatch(rp.name, pName));
          const athleteId = p.athlete?.id;
          return {
            id: stableNumericId(athleteId, idx + 1),
            name: pName,
            number:
              (p.jersey || p.athlete?.jersey) && !Number.isNaN(Number(p.jersey || p.athlete?.jersey))
                ? Number(p.jersey || p.athlete?.jersey)
                : null,
            pos: mapEspnPosition(p.position?.abbreviation ?? p.position?.name),
            flag: rosterMatch?.flag ?? null,
            nationality: rosterMatch?.nationality ?? null,
            photo: null as string | null,
            fallbackPhoto:
              rosterMatch?.fallbackPhoto ??
              (athleteId
                ? `https://a.espncdn.com/i/headshots/soccer/players/full/${athleteId}.png`
                : null),
          };
        };

        return {
          formation: found.formation ?? null,
          isOfficial: starters.length >= 11,
          players: list.map((p, idx) => mapSumPlayer(p, idx)),
          substitutes: bench.slice(0, 9).map((p, idx) => mapSumPlayer(p, idx + 20)),
        };
      };

      const homeSumRoster = extractSummaryRoster(espnHomeTeamId, homeTeamName);
      const awaySumRoster = extractSummaryRoster(espnAwayTeamId, awayTeamName);

      const rawHomePlayers =
        homeSumRoster && homeSumRoster.players.length > 0
          ? homeSumRoster.players
          : homeEspn.lastMatchXI && homeEspn.lastMatchXI.players.length > 0
            ? homeEspn.lastMatchXI.players
            : homeEspn.players.length > 0
              ? homeEspn.players
              : homeTsdb.players.slice(0, 11);

      const rawHomeSubs =
        homeSumRoster && homeSumRoster.substitutes.length > 0
          ? homeSumRoster.substitutes
          : homeEspn.lastMatchXI && homeEspn.lastMatchXI.substitutes.length > 0
            ? homeEspn.lastMatchXI.substitutes
            : homeEspn.substitutes.length > 0
              ? homeEspn.substitutes
              : homeTsdb.players.slice(11, 18);

      const rawAwayPlayers =
        awaySumRoster && awaySumRoster.players.length > 0
          ? awaySumRoster.players
          : awayEspn.lastMatchXI && awayEspn.lastMatchXI.players.length > 0
            ? awayEspn.lastMatchXI.players
            : awayEspn.players.length > 0
              ? awayEspn.players
              : awayTsdb.players.slice(0, 11);

      const rawAwaySubs =
        awaySumRoster && awaySumRoster.substitutes.length > 0
          ? awaySumRoster.substitutes
          : awayEspn.lastMatchXI && awayEspn.lastMatchXI.substitutes.length > 0
            ? awayEspn.lastMatchXI.substitutes
            : awayEspn.substitutes.length > 0
              ? awayEspn.substitutes
              : awayTsdb.players.slice(11, 18);

      const summaryInjuries = (summary?.injuries ?? []).flatMap((teamGroup) =>
        (teamGroup.injuries ?? []).map((inj, idx) => {
          const pName = inj.athlete?.displayName ?? 'Pemain';
          const rosterMatch = allEspnRosterPool.find((rp) =>
            namesLikelyMatch(rp.name, pName)
          );
          return {
            player: {
              id: stableNumericId(inj.athlete?.id, idx + 1),
              name: pName,
              type: inj.status ?? 'Absen',
              reason: inj.type?.description || inj.status || 'Cedera / Absen',
              flag: rosterMatch?.flag ?? null,
              nationality: rosterMatch?.nationality ?? null,
            },
            team: {
              id: stableNumericId(teamGroup.team?.id, 1),
              name: teamGroup.team?.displayName ?? '',
            },
          };
        })
      );

      const injuries =
        summaryInjuries.length > 0
          ? summaryInjuries
          : [...homeEspn.rosterInjuries, ...awayEspn.rosterInjuries];

      // Parse clicked match statistics (boxscore) & events (goals, yellow/red cards)
      let matchStatistics: ReturnType<typeof mapEspnStatsToApiStats>[] | undefined;
      const boxTeams = summary?.boxscore?.teams;
      if (boxTeams && boxTeams.length >= 2) {
        const hBox =
          boxTeams.find(
            (b) =>
              (espnHomeTeamId && b.team?.id === espnHomeTeamId) ||
              namesLikelyMatch(b.team?.displayName ?? '', homeTeamName)
          ) ?? boxTeams[0];
        const aBox = boxTeams.find((b) => b !== hBox) ?? boxTeams[1];
        const sH = mapEspnStatsToApiStats(hBox, homeTeamId);
        const sA = mapEspnStatsToApiStats(aBox, awayTeamId);
        sH.team.id = homeTeamId;
        sA.team.id = awayTeamId;
        if (sH.statistics.length > 0 || sA.statistics.length > 0) {
          matchStatistics = [sH, sA];
        }
      }

      const rawDetails = summary?.header?.competitions?.[0]?.details ?? [];
      const matchEvents =
        rawDetails.length > 0
          ? rawDetails.map((d) => {
              const minMatch = d.clock?.displayValue?.match(/\d+/);
              const elapsed = minMatch ? Number(minMatch[0]) : 1;
              const isGoal = Boolean(d.scoringPlay);
              const isCard = Boolean(d.yellowCard || d.redCard);
              const isHomeEv =
                (espnHomeTeamId && d.team?.id === espnHomeTeamId) ||
                d.team?.id === String(homeTeamId);
              const playerObj =
                d.participants?.[0]?.athlete ?? d.athletesInvolved?.[0];
              return {
                time: { elapsed },
                team: {
                  id: isHomeEv ? homeTeamId : awayTeamId,
                  name: isHomeEv ? homeTeamName : awayTeamName,
                },
                player: playerObj
                  ? {
                      id: stableNumericId(playerObj.id, 1),
                      name: playerObj.displayName || playerObj.shortName || 'Pemain',
                    }
                  : undefined,
                type: isGoal ? 'Goal' : isCard ? 'Card' : 'Other',
                detail: d.redCard
                  ? 'Red Card'
                  : d.yellowCard
                    ? 'Yellow Card'
                    : d.ownGoal
                      ? 'Own Goal'
                      : d.penaltyKick
                        ? 'Penalty'
                        : d.type?.text ?? 'Goal',
              };
            })
          : (summary?.keyEvents ?? [])
              .filter(
                (ke) =>
                  Boolean(ke.scoringPlay) ||
                  /yellow|red|goal|penalty/i.test(ke.type?.text ?? '')
              )
              .map((ke) => {
                const minMatch = ke.clock?.displayValue?.match(/\d+/);
                const elapsed = minMatch ? Number(minMatch[0]) : 1;
                const isHomeEv =
                  (espnHomeTeamId && ke.team?.id === espnHomeTeamId) ||
                  namesLikelyMatch(ke.team?.displayName ?? '', homeTeamName);
                const typeTxt = (ke.type?.text ?? '').toLowerCase();
                const isGoal = Boolean(ke.scoringPlay) || typeTxt.includes('goal');
                const isRed = typeTxt.includes('red');
                const isYellow = typeTxt.includes('yellow');
                return {
                  time: { elapsed },
                  team: {
                    id: isHomeEv ? homeTeamId : awayTeamId,
                    name: isHomeEv ? homeTeamName : awayTeamName,
                  },
                  player: ke.participants?.[0]?.athlete
                    ? {
                        id: stableNumericId(ke.participants[0].athlete.id, 1),
                        name: ke.participants[0].athlete.displayName ?? 'Pemain',
                      }
                    : undefined,
                  type: isGoal ? 'Goal' : isRed || isYellow ? 'Card' : 'Other',
                  detail: isRed
                    ? 'Red Card'
                    : isYellow
                      ? 'Yellow Card'
                      : ke.type?.text ?? 'Goal',
                };
              });

      // Parse H2H from ESPN headToHeadGames / seasonseries with logos
      const h2hEventsRaw = [
        ...(summary?.headToHeadGames?.flatMap((g) => g.events ?? []) ?? []),
        ...(summary?.seasonseries?.flatMap((s) => s.events ?? []) ?? []),
      ];
      const summaryH2hMatches = h2hEventsRaw
        .map((ev) => {
          const comps =
            ('competitions' in ev && ev.competitions?.[0]?.competitors) ||
            ('competitors' in ev ? ev.competitors : undefined);
          if (!comps || comps.length < 2) return null;
          const hComp = comps.find((c) => c.homeAway === 'home') ?? comps[0];
          const aComp = comps.find((c) => c.homeAway === 'away') ?? comps[1];
          const hScore = parseEspnScore(hComp.score);
          const aScore = parseEspnScore(aComp.score);
          if (hScore === null || aScore === null) return null;
          const isoDate = ev.date ?? new Date().toISOString();
          const hIsHome = namesLikelyMatch(hComp.team?.displayName ?? '', homeTeamName);
          return {
            fixture: {
              id: 870000000 + stableNumericId(ev.id, 700),
              timezone: 'Asia/Jakarta',
              date: isoDate,
              timestamp: Math.floor(new Date(isoDate).getTime() / 1000),
              status: { long: 'Match Finished', short: 'FT', elapsed: 90 },
            },
            league: {
              id: leagueId,
              name: ('competitionName' in ev && ev.competitionName) || leagueName || 'H2H',
              country: 'World',
            },
            teams: {
              home: {
                id: hIsHome ? homeTeamId : awayTeamId,
                name: hComp.team?.displayName ?? homeTeamName,
                logo: hComp.team?.logo,
              },
              away: {
                id: !hIsHome ? awayTeamId : homeTeamId,
                name: aComp.team?.displayName ?? awayTeamName,
                logo: aComp.team?.logo,
              },
            },
            goals: { home: hScore, away: aScore },
            score: {
              halftime: { home: null, away: null },
              fulltime: { home: hScore, away: aScore },
            },
          };
        })
        .filter((m): m is NonNullable<typeof m> => m !== null)
        .slice(0, 6);

      const resolvedH2h =
        summaryH2hMatches.length > 0
          ? summaryH2hMatches
          : homeEspn.h2hMatches.length > 0
            ? homeEspn.h2hMatches
            : awayEspn.h2hMatches;

      res.json({
        home: {
          coachName: homeTsdb.coachName || '',
          players: attachPhotos(rawHomePlayers, homeTsdb.players),
          substitutes: attachPhotos(rawHomeSubs, homeTsdb.players),
          isOfficialLineup: Boolean(homeSumRoster?.isOfficial),
          formation: homeSumRoster?.formation ?? homeEspn.lastMatchXI?.formation ?? null,
          matches: homeEspn.matches.length > 0 ? homeEspn.matches : homeTsdb.matches,
        },
        away: {
          coachName: awayTsdb.coachName || '',
          players: attachPhotos(rawAwayPlayers, awayTsdb.players),
          substitutes: attachPhotos(rawAwaySubs, awayTsdb.players),
          isOfficialLineup: Boolean(awaySumRoster?.isOfficial),
          formation: awaySumRoster?.formation ?? awayEspn.lastMatchXI?.formation ?? null,
          matches: awayEspn.matches.length > 0 ? awayEspn.matches : awayTsdb.matches,
        },
        h2hMatches: resolvedH2h,
        standings,
        injuries,
        matchStatistics,
        matchEvents,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal memuat detail tim cadangan';
      res.status(502).json({ error: message });
    }
  });

  // Backup gratis Football-Data.org (opsional untuk liga top Eropa)
  app.get('/api/football-data/matches', async (req, res) => {
    const tokenHeader = req.headers['x-auth-token'];
    const token = typeof tokenHeader === 'string' ? tokenHeader.trim() : '';
    if (!token) {
      res.status(400).json({ error: 'API Key Football-Data.org tidak tersedia.' });
      return;
    }

    const searchParams = new URLSearchParams();
    for (const key of ['dateFrom', 'dateTo', 'status', 'competitions']) {
      const val = req.query[key];
      if (typeof val === 'string' && val.trim() !== '') {
        searchParams.set(key, val.trim());
      }
    }

    try {
      const upstream = await fetch(`${FD_API_BASE}/matches?${searchParams.toString()}`, {
        method: 'GET',
        headers: {
          'X-Auth-Token': token,
        },
        signal: AbortSignal.timeout(8000),
      });
      const json = (await upstream.json()) as { message?: string; matches?: unknown[] };
      if (!upstream.ok) {
        res.status(upstream.status).json({ error: json.message || 'Football-Data.org error' });
        return;
      }
      res.json({ matches: json.matches ?? [] });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal menghubungi Football-Data.org';
      res.status(502).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output tidak ditemukan.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VIP GHRESYA server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
