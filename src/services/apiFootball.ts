import type {
  ApiEventItem,
  ApiFixtureItem,
  ApiFixtureLineup,
  ApiInjuryItem,
  ApiStandingRow,
  ApiTeamSeasonStats,
  ApiTeamSquadResponse,
  ApiTeamStatistics,
  LeagueStandingRow,
  MatchAnalysisData,
  QuotaInfo,
  TeamLast5Summary,
  TeamLineupColumn,
} from '../types/football';
import {
  buildOfficialLineupColumn,
  buildSquadFallbackLineupColumn,
  buildStandingsFallbackSummary,
  buildTeamLast5Summary,
  buildTeamSeasonStatsSummary,
  buildUnavailableEstimatedSummary,
} from '../utils/analysis';
import {
  getCachedData,
  getPermanentFtData,
  LIVE_CACHE_TTL_MS,
  SCHEDULE_CACHE_TTL_MS,
  setCachedData,
  setPermanentFtData,
  STANDINGS_CACHE_TTL_MS,
  TEAM_HISTORY_CACHE_TTL_MS,
} from '../utils/cache';
import {
  getUtcDateString,
  isFixtureFinished,
  isFixtureLive,
  isStrictlyLiveFixture,
} from '../utils/dateJakarta';

const API_KEY_STORAGE = 'vip_ghresya_api_key';
const FD_API_KEY_STORAGE = 'vip_ghresya_fd_key';
const QUOTA_STORAGE = 'vip_ghresya_api_quota';
const SQUAD_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 jam
const LINEUP_CACHE_TTL_MS = 15 * 60 * 1000; // 15 menit

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function getStoredApiKey(): string {
  try {
    return localStorage.getItem(API_KEY_STORAGE) ?? '';
  } catch {
    return '';
  }
}

export function setStoredApiKey(key: string): void {
  try {
    localStorage.setItem(API_KEY_STORAGE, key.trim());
  } catch {
    // Ignore
  }
}

export function getStoredFdApiKey(): string {
  try {
    return localStorage.getItem(FD_API_KEY_STORAGE) ?? '';
  } catch {
    return '';
  }
}

export function setStoredFdApiKey(key: string): void {
  try {
    localStorage.setItem(FD_API_KEY_STORAGE, key.trim());
  } catch {
    // Ignore
  }
}

export function getStoredQuota(): QuotaInfo | null {
  try {
    const raw = localStorage.getItem(QUOTA_STORAGE);
    return raw ? (JSON.parse(raw) as QuotaInfo) : null;
  } catch {
    return null;
  }
}

function saveQuota(quota?: { remaining: number | null; limit: number | null }): void {
  if (!quota || (quota.remaining === null && quota.limit === null)) return;
  try {
    const payload: QuotaInfo = {
      remaining: quota.remaining,
      limit: quota.limit,
      updatedAt: Date.now(),
    };
    localStorage.setItem(QUOTA_STORAGE, JSON.stringify(payload));
  } catch {
    // Ignore
  }
}

export function markQuotaExhausted(): void {
  const current = getStoredQuota();
  saveQuota({ remaining: 0, limit: current?.limit ?? 100 });
}

/**
 * Mengecek apakah kuota API-Football sudah habis (0/100) untuk hari UTC berjalan.
 * Reset kuota API-Football terjadi pada 00:00 UTC (07:00 WIB).
 */
export function isApiFootballDailyExhausted(): boolean {
  const q = getStoredQuota();
  if (!q || q.remaining === null || q.remaining > 0) return false;
  const now = new Date();
  const latestUtcMidnightMs = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
    0,
    0,
    0
  );
  return q.updatedAt >= latestUtcMidnightMs;
}

function isQuotaOrRateLimitMessage(msg: string): boolean {
  const lower = msg.toLowerCase();
  return (
    lower.includes('request limit') ||
    lower.includes('limit for the day') ||
    lower.includes('too many requests') ||
    lower.includes('rate limit') ||
    lower.includes('429') ||
    lower.includes('requests limit') ||
    lower.includes('suspended') ||
    lower.includes('do not have access')
  );
}

async function fetchProxyEndpoint<T>(
  endpoint:
    | '/api/football/fixtures'
    | '/api/football/fixtures/headtohead'
    | '/api/football/fixtures/statistics'
    | '/api/football/fixtures/lineups'
    | '/api/football/players/squads'
    | '/api/football/teams/statistics'
    | '/api/football/standings'
    | '/api/football/injuries',
  apiKey: string,
  params: Record<string, string>
): Promise<{ response: T; quota?: { remaining: number | null; limit: number | null } }> {
  const qs = new URLSearchParams(params);
  const res = await fetch(`${endpoint}?${qs.toString()}`, {
    method: 'GET',
    headers: {
      'x-apisports-key': apiKey,
    },
  });

  const payload = (await res.json()) as {
    response?: T;
    error?: string;
    quota?: { remaining: number | null; limit: number | null };
  };

  if (payload.quota) {
    saveQuota(payload.quota);
  }

  if (!res.ok) {
    const errMsg = payload.error || `Gagal memuat data (${res.status})`;
    if (res.status === 429 || isQuotaOrRateLimitMessage(errMsg)) {
      if (errMsg.toLowerCase().includes('day')) {
        markQuotaExhausted();
      }
    }
    throw new Error(errMsg);
  }

  return {
    response: (payload.response ?? []) as T,
    quota: payload.quota,
  };
}

async function fetchFallbackFixturesFromServer(params: {
  date?: string;
  live?: 'all';
}): Promise<ApiFixtureItem[]> {
  const qs = new URLSearchParams();
  if (params.date) qs.set('date', params.date);
  if (params.live) qs.set('live', params.live);

  const res = await fetch(`/api/fallback/fixtures?${qs.toString()}`);
  if (!res.ok) {
    throw new Error('Gagal memuat jadwal dari sumber cadangan.');
  }
  const payload = (await res.json()) as { response?: ApiFixtureItem[] };
  return payload.response ?? [];
}

function extractMaxAllowedDateFromError(message: string): string | null {
  const toMatch = message.match(/to\s+(\d{4}-\d{2}-\d{2})/i);
  if (toMatch?.[1]) return toMatch[1];

  const allDates = message.match(/\d{4}-\d{2}-\d{2}/g);
  if (allDates && allDates.length > 0) {
    return allDates[allDates.length - 1];
  }
  return null;
}

export interface FetchListResult {
  fixtures: ApiFixtureItem[];
  fromCache: boolean;
  expiresInMs: number;
  resolvedDate?: string;
  adjustedDateNotice?: string;
  isBackupMode?: boolean;
}

export async function fetchScheduleByDate(
  apiKey: string,
  dateStr: string,
  forceRefresh = false
): Promise<FetchListResult> {
  const cacheKey = `schedule_${dateStr}`;
  const backupCacheKey = `backup_schedule_${dateStr}`;

  const shouldUseBackupOnly = !apiKey || isApiFootballDailyExhausted();

  if (!forceRefresh) {
    if (!shouldUseBackupOnly) {
      const cached = getCachedData<ApiFixtureItem[]>(cacheKey);
      if (cached) {
        return {
          fixtures: cached.data,
          fromCache: true,
          expiresInMs: cached.expiresInMs,
          resolvedDate: dateStr,
          isBackupMode: false,
        };
      }
    }
    const cachedBackup = getCachedData<ApiFixtureItem[]>(backupCacheKey);
    if (cachedBackup && shouldUseBackupOnly) {
      return {
        fixtures: cachedBackup.data,
        fromCache: true,
        expiresInMs: cachedBackup.expiresInMs,
        resolvedDate: dateStr,
        isBackupMode: true,
      };
    }
  }

  if (shouldUseBackupOnly) {
    const backupFixtures = await fetchFallbackFixturesFromServer({ date: dateStr });
    setCachedData(backupCacheKey, backupFixtures, SCHEDULE_CACHE_TTL_MS);
    return {
      fixtures: backupFixtures,
      fromCache: false,
      expiresInMs: SCHEDULE_CACHE_TTL_MS,
      resolvedDate: dateStr,
      isBackupMode: true,
    };
  }

  try {
    const { response } = await fetchProxyEndpoint<ApiFixtureItem[]>(
      '/api/football/fixtures',
      apiKey,
      {
        date: dateStr,
        timezone: 'Asia/Jakarta',
      }
    );

    setCachedData(cacheKey, response, SCHEDULE_CACHE_TTL_MS);
    return {
      fixtures: response,
      fromCache: false,
      expiresInMs: SCHEDULE_CACHE_TTL_MS,
      resolvedDate: dateStr,
      isBackupMode: false,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    const isDateLimitErr =
      msg.toLowerCase().includes('do not have access to this date') ||
      msg.toLowerCase().includes('try from');

    if (isDateLimitErr) {
      const fallbackDate = extractMaxAllowedDateFromError(msg) ?? getUtcDateString(1);
      if (fallbackDate !== dateStr) {
        const fallbackCacheKey = `schedule_${fallbackDate}`;
        const cachedFallback = !forceRefresh
          ? getCachedData<ApiFixtureItem[]>(fallbackCacheKey)
          : null;

        if (cachedFallback) {
          return {
            fixtures: cachedFallback.data,
            fromCache: true,
            expiresInMs: cachedFallback.expiresInMs,
            resolvedDate: fallbackDate,
            adjustedDateNotice: `Disesuaikan ke batas UTC (${fallbackDate})`,
            isBackupMode: false,
          };
        }

        try {
          const { response } = await fetchProxyEndpoint<ApiFixtureItem[]>(
            '/api/football/fixtures',
            apiKey,
            {
              date: fallbackDate,
              timezone: 'Asia/Jakarta',
            }
          );

          setCachedData(fallbackCacheKey, response, SCHEDULE_CACHE_TTL_MS);
          return {
            fixtures: response,
            fromCache: false,
            expiresInMs: SCHEDULE_CACHE_TTL_MS,
            resolvedDate: fallbackDate,
            adjustedDateNotice: `Disesuaikan ke batas UTC (${fallbackDate})`,
            isBackupMode: false,
          };
        } catch {
          // Lanjut ke multi-source backup ESPN
        }
      }
    }

    // Fallback otomatis tanpa memunculkan error merah jika limit tercapai atau API-Football gagal
    if (isQuotaOrRateLimitMessage(msg)) {
      markQuotaExhausted();
    }
    const backupFixtures = await fetchFallbackFixturesFromServer({ date: dateStr });
    setCachedData(backupCacheKey, backupFixtures, SCHEDULE_CACHE_TTL_MS);
    return {
      fixtures: backupFixtures,
      fromCache: false,
      expiresInMs: SCHEDULE_CACHE_TTL_MS,
      resolvedDate: dateStr,
      isBackupMode: true,
    };
  }
}

export async function fetchLiveFixtures(
  apiKey: string,
  forceRefresh = false
): Promise<FetchListResult> {
  const cacheKey = 'live_all';
  const backupCacheKey = 'backup_live_all';
  const shouldUseBackupOnly = !apiKey || isApiFootballDailyExhausted();

  if (!forceRefresh) {
    if (!shouldUseBackupOnly) {
      const cached = getCachedData<ApiFixtureItem[]>(cacheKey);
      if (cached) {
        return {
          fixtures: cached.data.filter(isStrictlyLiveFixture),
          fromCache: true,
          expiresInMs: cached.expiresInMs,
          isBackupMode: false,
        };
      }
    }
    const cachedBackup = getCachedData<ApiFixtureItem[]>(backupCacheKey);
    if (cachedBackup && shouldUseBackupOnly) {
      return {
        fixtures: cachedBackup.data.filter(isStrictlyLiveFixture),
        fromCache: true,
        expiresInMs: cachedBackup.expiresInMs,
        isBackupMode: true,
      };
    }
  }

  if (shouldUseBackupOnly) {
    const raw = await fetchFallbackFixturesFromServer({ live: 'all' });
    const strictLive = raw.filter(isStrictlyLiveFixture);
    setCachedData(backupCacheKey, strictLive, LIVE_CACHE_TTL_MS);
    return {
      fixtures: strictLive,
      fromCache: false,
      expiresInMs: LIVE_CACHE_TTL_MS,
      isBackupMode: true,
    };
  }

  try {
    const { response } = await fetchProxyEndpoint<ApiFixtureItem[]>(
      '/api/football/fixtures',
      apiKey,
      {
        live: 'all',
        timezone: 'Asia/Jakarta',
      }
    );

    const strictLive = response.filter(isStrictlyLiveFixture);
    setCachedData(cacheKey, strictLive, LIVE_CACHE_TTL_MS);
    return {
      fixtures: strictLive,
      fromCache: false,
      expiresInMs: LIVE_CACHE_TTL_MS,
      isBackupMode: false,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (isQuotaOrRateLimitMessage(msg)) {
      markQuotaExhausted();
    }
    const raw = await fetchFallbackFixturesFromServer({ live: 'all' });
    const strictLive = raw.filter(isStrictlyLiveFixture);
    setCachedData(backupCacheKey, strictLive, LIVE_CACHE_TTL_MS);
    return {
      fixtures: strictLive,
      fromCache: false,
      expiresInMs: LIVE_CACHE_TTL_MS,
      isBackupMode: true,
    };
  }
}

export async function fetchSingleFixtureStatistics(
  apiKey: string,
  fixtureId: number,
  isLive: boolean
): Promise<ApiTeamStatistics[]> {
  if (!isLive) {
    const perm = getPermanentFtData<ApiTeamStatistics[]>(`stats_${fixtureId}`);
    if (perm) return perm;
  } else {
    const liveCached = getCachedData<ApiTeamStatistics[]>(`live_stats_${fixtureId}`);
    if (liveCached) return liveCached.data;
  }

  if (!apiKey || isApiFootballDailyExhausted()) return [];

  const { response } = await fetchProxyEndpoint<ApiTeamStatistics[]>(
    '/api/football/fixtures/statistics',
    apiKey,
    { fixture: String(fixtureId) }
  );

  if (!isLive) {
    setPermanentFtData(`stats_${fixtureId}`, response);
  } else {
    setCachedData(`live_stats_${fixtureId}`, response, LIVE_CACHE_TTL_MS);
  }

  return response;
}

export async function enrichFixturesStatisticsSequentially(
  apiKey: string,
  fixtures: ApiFixtureItem[],
  maxToFetch: number,
  delayMs = 300
): Promise<ApiFixtureItem[]> {
  if (!apiKey || isApiFootballDailyExhausted()) return fixtures;

  const enrichedMap = new Map<number, ApiTeamStatistics[]>();
  let fetchedCount = 0;

  for (const item of fixtures) {
    if (item.fallbackMeta || (item.statistics && item.statistics.length > 0)) {
      continue;
    }

    const cached = getCachedData<ApiTeamStatistics[]>(`live_stats_${item.fixture.id}`);
    if (cached) {
      enrichedMap.set(item.fixture.id, cached.data);
      continue;
    }

    if (fetchedCount >= maxToFetch) {
      continue;
    }

    if (fetchedCount > 0) {
      await sleep(delayMs);
    }

    try {
      const stats = await fetchSingleFixtureStatistics(apiKey, item.fixture.id, true);
      enrichedMap.set(item.fixture.id, stats);
      fetchedCount++;
    } catch {
      fetchedCount++;
      break;
    }
  }

  return fixtures.map((item) => {
    const stats = enrichedMap.get(item.fixture.id);
    return stats && stats.length > 0 ? { ...item, statistics: stats } : item;
  });
}

/**
 * BOJAL Radar: Sinkronisasi ketat dengan tab Live (hanya pertandingan sedang berjalan).
 * Jika sumber cadangan ESPN aktif, statistik live sudah tersedia langsung dari scoreboard.
 */
export async function fetchBojalFixtures(
  apiKey: string,
  forceRefresh = false
): Promise<FetchListResult> {
  const liveRes = await fetchLiveFixtures(apiKey, forceRefresh);
  const allLive = liveRes.fixtures.filter(isStrictlyLiveFixture);

  if (allLive.length === 0) {
    return {
      fixtures: [],
      fromCache: liveRes.fromCache,
      expiresInMs: liveRes.expiresInMs,
      isBackupMode: liveRes.isBackupMode,
    };
  }

  if (liveRes.isBackupMode || !apiKey || isApiFootballDailyExhausted()) {
    return {
      fixtures: allLive,
      fromCache: liveRes.fromCache,
      expiresInMs: liveRes.expiresInMs,
      isBackupMode: liveRes.isBackupMode,
    };
  }

  const enrichTargets = [...allLive]
    .filter((f) => (f.fixture.status.elapsed ?? 1) < 78 && (!f.statistics || f.statistics.length === 0))
    .sort((a, b) => {
      const aEvents = a.events?.length ?? 0;
      const bEvents = b.events?.length ?? 0;
      return bEvents - aEvents || (b.fixture.status.elapsed ?? 0) - (a.fixture.status.elapsed ?? 0);
    });

  const enrichedTargets = await enrichFixturesStatisticsSequentially(
    apiKey,
    enrichTargets,
    5,
    300
  );

  const enrichedById = new Map<number, ApiFixtureItem>();
  for (const item of enrichedTargets) {
    enrichedById.set(item.fixture.id, item);
  }

  const synchronizedList = allLive.map((item) => enrichedById.get(item.fixture.id) ?? item);

  return {
    fixtures: synchronizedList,
    fromCache: liveRes.fromCache,
    expiresInMs: liveRes.expiresInMs,
    isBackupMode: liveRes.isBackupMode,
  };
}

async function fetchTeamRecentFtMatches(
  apiKey: string,
  teamId: number,
  season?: number
): Promise<ApiFixtureItem[]> {
  const cacheKey = `team_ft_12h_${teamId}`;
  const cached = getCachedData<ApiFixtureItem[]>(cacheKey);
  if (cached && cached.data.length > 0) {
    return cached.data;
  }

  if (!apiKey || isApiFootballDailyExhausted() || teamId >= 100000) {
    // Tetap coba jika ID valid API-Football (< 800000000) dan kuota tersedia
  }
  if (!apiKey || isApiFootballDailyExhausted()) {
    return [];
  }

  const fromDate = getUtcDateString(-180);
  const toDate = getUtcDateString(0);

  try {
    const params: Record<string, string> = {
      team: String(teamId),
      status: 'FT',
      from: fromDate,
      to: toDate,
      timezone: 'Asia/Jakarta',
    };
    if (season) {
      params.season = String(season);
    }

    const { response } = await fetchProxyEndpoint<ApiFixtureItem[]>(
      '/api/football/fixtures',
      apiKey,
      params
    );

    const top5 = response
      .filter((f) => isFixtureFinished(f.fixture.status.short))
      .sort((a, b) => b.fixture.timestamp - a.fixture.timestamp)
      .slice(0, 5);

    if (top5.length > 0) {
      for (const m of top5) {
        setPermanentFtData(`fixture_${m.fixture.id}`, m);
      }
      setCachedData(cacheKey, top5, TEAM_HISTORY_CACHE_TTL_MS);
    }
    return top5;
  } catch {
    return [];
  }
}

interface FallbackPlayerItem {
  id: number;
  name: string;
  number: number | null;
  pos: string;
  flag?: string | null;
  nationality?: string | null;
  photo?: string | null;
  fallbackPhoto?: string | null;
}

interface FallbackMatchDetailsResponse {
  home: {
    coachName: string;
    players: FallbackPlayerItem[];
    substitutes?: FallbackPlayerItem[];
    isOfficialLineup: boolean;
    formation: string | null;
    matches: ApiFixtureItem[];
  };
  away: {
    coachName: string;
    players: FallbackPlayerItem[];
    substitutes?: FallbackPlayerItem[];
    isOfficialLineup: boolean;
    formation: string | null;
    matches: ApiFixtureItem[];
  };
  h2hMatches?: ApiFixtureItem[];
  standings?: LeagueStandingRow[];
  injuries: ApiInjuryItem[];
  matchStatistics?: ApiTeamStatistics[];
  matchEvents?: ApiEventItem[];
}

async function fetchFallbackMatchDetails(
  fixture: ApiFixtureItem
): Promise<FallbackMatchDetailsResponse | null> {
  const cacheKey = `fallback_details_${fixture.fixture.id}_${fixture.teams.home.name}_${fixture.teams.away.name}`;
  const cached = getCachedData<FallbackMatchDetailsResponse>(cacheKey);
  if (cached) return cached.data;

  try {
    const qs = new URLSearchParams({
      homeTeamName: fixture.teams.home.name,
      awayTeamName: fixture.teams.away.name,
      leagueName: fixture.league.name,
      leagueId: String(fixture.league.id),
      homeTeamId: String(fixture.teams.home.id),
      awayTeamId: String(fixture.teams.away.id),
      espnLeagueSlug: fixture.fallbackMeta?.espnLeagueSlug ?? '',
      espnEventId: fixture.fallbackMeta?.espnEventId ?? '',
      espnHomeTeamId: fixture.fallbackMeta?.espnHomeTeamId ?? '',
      espnAwayTeamId: fixture.fallbackMeta?.espnAwayTeamId ?? '',
    });

    const res = await fetch(`/api/fallback/match-details?${qs.toString()}`);
    if (!res.ok) return null;
    const json = (await res.json()) as FallbackMatchDetailsResponse;
    setCachedData(cacheKey, json, TEAM_HISTORY_CACHE_TTL_MS);
    return json;
  } catch {
    return null;
  }
}

function collectCachedScheduleMatchesForTeam(teamId: number): ApiFixtureItem[] {
  const map = new Map<number, ApiFixtureItem>();
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const storageKey = localStorage.key(i);
      if (!storageKey) continue;

      if (storageKey.startsWith('vip_ghresya_cache_v1_schedule_')) {
        const suffix = storageKey.replace('vip_ghresya_cache_v1_schedule_', '');
        const cached = getCachedData<ApiFixtureItem[]>(`schedule_${suffix}`);
        if (!cached) continue;
        for (const f of cached.data) {
          if (
            isFixtureFinished(f.fixture.status.short) &&
            (f.teams.home.id === teamId || f.teams.away.id === teamId)
          ) {
            map.set(f.fixture.id, f);
          }
        }
      } else if (storageKey.startsWith('vip_ghresya_perm_ft_v1_fixture_')) {
        const suffix = storageKey.replace('vip_ghresya_perm_ft_v1_', '');
        const perm = getPermanentFtData<ApiFixtureItem>(suffix);
        if (
          perm &&
          isFixtureFinished(perm.fixture.status.short) &&
          (perm.teams.home.id === teamId || perm.teams.away.id === teamId)
        ) {
          map.set(perm.fixture.id, perm);
        }
      }
    }
  } catch {
    // Ignore
  }
  return Array.from(map.values())
    .sort((a, b) => b.fixture.timestamp - a.fixture.timestamp)
    .slice(0, 5);
}

interface FootballDataMatch {
  id: number;
  utcDate: string;
  competition?: { id: number; name: string };
  homeTeam: { id: number; name: string; shortName?: string };
  awayTeam: { id: number; name: string; shortName?: string };
  score: {
    fullTime?: { home: number | null; away: number | null };
    halfTime?: { home: number | null; away: number | null };
  };
}

function normalizeTeamName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(fc|cf|sc|ac|as|afc|ss|us|cd|ud|rc|rcd|vfl|vfb|tsv|fsv|bsc|fk|sk|bk)\b/g, '')
    .replace(/[^a-z0-9]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function teamNamesMatch(a: string, b: string): boolean {
  const na = normalizeTeamName(a);
  const nb = normalizeTeamName(b);
  if (!na || !nb) return false;
  return na === nb || na.includes(nb) || nb.includes(na);
}

async function fetchFootballDataBackupMatches(
  fdApiKey: string,
  teamId: number,
  teamName: string
): Promise<ApiFixtureItem[]> {
  if (!fdApiKey) return [];

  const cacheKey = 'fd_top_europe_90d';
  let allMatches = getCachedData<FootballDataMatch[]>(cacheKey)?.data ?? null;

  if (!allMatches) {
    const dateFrom = getUtcDateString(-90);
    const dateTo = getUtcDateString(0);
    const qs = new URLSearchParams({
      dateFrom,
      dateTo,
      status: 'FINISHED',
      competitions: 'PL,PD,BL1,SA,FL1,CL,DED,PPL,ELC',
    });

    try {
      const res = await fetch(`/api/football-data/matches?${qs.toString()}`, {
        headers: { 'x-auth-token': fdApiKey },
      });
      if (res.ok) {
        const json = (await res.json()) as { matches?: FootballDataMatch[] };
        allMatches = json.matches ?? [];
      }
    } catch {
      allMatches = null;
    }

    if (!allMatches) {
      try {
        const directUrl = `https://api.football-data.org/v4/matches?${qs.toString()}`;
        const proxyUrl = `https://corsproxy.io/?${encodeURIComponent(directUrl)}`;
        const res = await fetch(proxyUrl, {
          headers: { 'X-Auth-Token': fdApiKey },
        });
        if (res.ok) {
          const json = (await res.json()) as { matches?: FootballDataMatch[] };
          allMatches = json.matches ?? [];
        }
      } catch {
        allMatches = [];
      }
    }

    if (allMatches && allMatches.length > 0) {
      setCachedData(cacheKey, allMatches, SCHEDULE_CACHE_TTL_MS);
    }
  }

  if (!allMatches || allMatches.length === 0) return [];

  const matched = allMatches
    .filter(
      (m) =>
        teamNamesMatch(m.homeTeam.name, teamName) ||
        teamNamesMatch(m.homeTeam.shortName ?? '', teamName) ||
        teamNamesMatch(m.awayTeam.name, teamName) ||
        teamNamesMatch(m.awayTeam.shortName ?? '', teamName)
    )
    .sort((a, b) => new Date(b.utcDate).getTime() - new Date(a.utcDate).getTime())
    .slice(0, 5);

  return matched.map((m) => {
    const isHome =
      teamNamesMatch(m.homeTeam.name, teamName) ||
      teamNamesMatch(m.homeTeam.shortName ?? '', teamName);
    const ftH = m.score.fullTime?.home ?? 0;
    const ftA = m.score.fullTime?.away ?? 0;
    const htH = m.score.halfTime?.home ?? null;
    const htA = m.score.halfTime?.away ?? null;
    const ts = Math.floor(new Date(m.utcDate).getTime() / 1000);

    return {
      fixture: {
        id: 700000000 + m.id,
        timezone: 'Asia/Jakarta',
        date: m.utcDate,
        timestamp: ts,
        status: { long: 'Match Finished', short: 'FT', elapsed: 90 },
      },
      league: {
        id: m.competition?.id ?? 0,
        name: m.competition?.name ?? 'Europe',
        country: 'Europe',
      },
      teams: {
        home: { id: isHome ? teamId : 8000000 + m.homeTeam.id, name: m.homeTeam.name },
        away: { id: !isHome ? teamId : 8000000 + m.awayTeam.id, name: m.awayTeam.name },
      },
      goals: { home: ftH, away: ftA },
      score: {
        halftime: { home: htH, away: htA },
        fulltime: { home: ftH, away: ftA },
      },
    };
  });
}

async function fetchTeamSeasonStats(
  apiKey: string,
  leagueId: number,
  season: number,
  teamId: number
): Promise<ApiTeamSeasonStats | null> {
  const cacheKey = `team_season_stats_${leagueId}_${season}_${teamId}`;
  const cached = getCachedData<ApiTeamSeasonStats>(cacheKey);
  if (cached) return cached.data;

  if (!apiKey || isApiFootballDailyExhausted()) return null;

  try {
    const { response } = await fetchProxyEndpoint<ApiTeamSeasonStats>(
      '/api/football/teams/statistics',
      apiKey,
      {
        league: String(leagueId),
        season: String(season),
        team: String(teamId),
      }
    );
    if (response && !Array.isArray(response)) {
      setCachedData(cacheKey, response, STANDINGS_CACHE_TTL_MS);
      return response;
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchStandingRowFallback(
  apiKey: string,
  leagueId: number,
  season: number,
  teamId: number
): Promise<ApiStandingRow | null> {
  const rows = await fetchRawStandingsRows(apiKey, leagueId, season);
  return rows.find((r) => r.team.id === teamId) ?? null;
}

async function fetchRawStandingsRows(
  apiKey: string,
  leagueId: number,
  season: number
): Promise<ApiStandingRow[]> {
  const cacheKey = `standings_${leagueId}_${season}`;
  const cached = getCachedData<ApiStandingRow[]>(cacheKey)?.data ?? null;
  if (cached) return cached;

  if (!apiKey || isApiFootballDailyExhausted()) return [];
  try {
    const { response } = await fetchProxyEndpoint<
      { league?: { standings?: ApiStandingRow[][] } }[]
    >('/api/football/standings', apiKey, {
      league: String(leagueId),
      season: String(season),
    });

    const flattened: ApiStandingRow[] = [];
    for (const item of response) {
      const groups = item.league?.standings ?? [];
      for (const group of groups) {
        for (const row of group) {
          flattened.push(row);
        }
      }
    }
    if (flattened.length > 0) {
      setCachedData(cacheKey, flattened, STANDINGS_CACHE_TTL_MS);
    }
    return flattened;
  } catch {
    return [];
  }
}

function mapApiStandingRowsToTable(rows: ApiStandingRow[]): LeagueStandingRow[] {
  const total = rows.length;
  return rows.map((r) => {
    let zoneType: LeagueStandingRow['zoneType'] = 'none';
    let zoneLabel: string | undefined;
    if (r.rank <= 4) {
      zoneType = 'ucl';
      zoneLabel = 'Liga Champions';
    } else if (r.rank === 5 || r.rank === 6) {
      zoneType = 'uel';
      zoneLabel = 'Liga Europa';
    } else if (total >= 16 && r.rank >= total - 2) {
      zoneType = 'relegation';
      zoneLabel = 'Zona Degradasi';
    }
    return {
      rank: r.rank,
      teamId: r.team.id,
      teamName: r.team.name,
      played: r.all.played,
      win: r.all.win,
      draw: r.all.draw,
      lose: r.all.lose,
      goalsFor: r.all.goals.for,
      goalsAgainst: r.all.goals.against,
      points: r.points,
      zoneType,
      zoneLabel,
    };
  });
}

async function fetchFixtureH2hMatches(
  apiKey: string,
  homeId: number,
  awayId: number
): Promise<ApiFixtureItem[]> {
  const pairKey = [homeId, awayId].sort((a, b) => a - b).join('_');
  const cacheKey = `h2h_12h_${pairKey}`;
  const cached = getCachedData<ApiFixtureItem[]>(cacheKey);
  if (cached) return cached.data;

  if (!apiKey || isApiFootballDailyExhausted()) return [];

  try {
    const { response } = await fetchProxyEndpoint<ApiFixtureItem[]>(
      '/api/football/fixtures/headtohead',
      apiKey,
      {
        h2h: `${homeId}-${awayId}`,
        status: 'FT',
        timezone: 'Asia/Jakarta',
      }
    );
    const sorted = response
      .filter((f) => isFixtureFinished(f.fixture.status.short))
      .sort((a, b) => b.fixture.timestamp - a.fixture.timestamp)
      .slice(0, 5);

    if (sorted.length > 0) {
      setCachedData(cacheKey, sorted, TEAM_HISTORY_CACHE_TTL_MS);
    }
    return sorted;
  } catch {
    return [];
  }
}

async function fetchFixtureInjuries(
  apiKey: string,
  fixtureId: number
): Promise<ApiInjuryItem[]> {
  const cacheKey = `injuries_${fixtureId}`;
  const cached = getCachedData<ApiInjuryItem[]>(cacheKey);
  if (cached) return cached.data;

  if (!apiKey || isApiFootballDailyExhausted()) return [];

  try {
    const { response } = await fetchProxyEndpoint<ApiInjuryItem[]>(
      '/api/football/injuries',
      apiKey,
      { fixture: String(fixtureId) }
    );
    setCachedData(cacheKey, response, SCHEDULE_CACHE_TTL_MS);
    return response;
  } catch {
    return [];
  }
}

async function fetchFixtureLineupsOrSquads(
  apiKey: string,
  fixture: ApiFixtureItem
): Promise<{ homeLineup: TeamLineupColumn; awayLineup: TeamLineupColumn }> {
  const homeId = fixture.teams.home.id;
  const awayId = fixture.teams.away.id;
  const homeName = fixture.teams.home.name;
  const awayName = fixture.teams.away.name;

  if (!apiKey || isApiFootballDailyExhausted() || fixture.fallbackMeta) {
    return {
      homeLineup: buildSquadFallbackLineupColumn(homeId, homeName, []),
      awayLineup: buildSquadFallbackLineupColumn(awayId, awayName, []),
    };
  }

  const lineupCacheKey = `lineups_${fixture.fixture.id}`;
  let officialLineups = getCachedData<ApiFixtureLineup[]>(lineupCacheKey)?.data ?? null;

  if (!officialLineups) {
    try {
      const { response } = await fetchProxyEndpoint<ApiFixtureLineup[]>(
        '/api/football/fixtures/lineups',
        apiKey,
        { fixture: String(fixture.fixture.id) }
      );
      officialLineups = response;
      setCachedData(lineupCacheKey, officialLineups, LINEUP_CACHE_TTL_MS);
    } catch {
      officialLineups = [];
    }
  }

  const officialHome = officialLineups.find((l) => l.team.id === homeId);
  const officialAway = officialLineups.find((l) => l.team.id === awayId);

  const fetchTeamSquad = async (teamId: number, teamName: string): Promise<TeamLineupColumn> => {
    const squadCacheKey = `squad_${teamId}`;
    let squadResp = getCachedData<ApiTeamSquadResponse[]>(squadCacheKey)?.data ?? null;

    if (!squadResp) {
      await sleep(200);
      try {
        const { response } = await fetchProxyEndpoint<ApiTeamSquadResponse[]>(
          '/api/football/players/squads',
          apiKey,
          { team: String(teamId) }
        );
        squadResp = response;
        if (squadResp.length > 0) {
          setCachedData(squadCacheKey, squadResp, SQUAD_CACHE_TTL_MS);
        }
      } catch {
        squadResp = [];
      }
    }

    const players = squadResp[0]?.players ?? [];
    return buildSquadFallbackLineupColumn(teamId, teamName, players);
  };

  const homeLineup =
    officialHome && officialHome.startXI && officialHome.startXI.length > 0
      ? buildOfficialLineupColumn(officialHome)
      : await fetchTeamSquad(homeId, homeName);

  const awayLineup =
    officialAway && officialAway.startXI && officialAway.startXI.length > 0
      ? buildOfficialLineupColumn(officialAway)
      : await fetchTeamSquad(awayId, awayName);

  return { homeLineup, awayLineup };
}

/**
 * On-demand Analisis saat pertandingan diklik!
 * Smart Cache 12 jam untuk riwayat 5 laga tim & otomatis fallback ke ESPN/TheSportsDB jika kuota habis atau lineup belum tersedia.
 */
export async function fetchMatchAnalysisOnDemand(
  apiKey: string,
  fixture: ApiFixtureItem
): Promise<MatchAnalysisData> {
  const isLive = isFixtureLive(fixture.fixture.status.short);
  const analysisCacheKey = `analysis_${fixture.fixture.id}`;

  const cached = getCachedData<MatchAnalysisData>(analysisCacheKey);
  if (cached) {
    return cached.data;
  }

  const homeId = fixture.teams.home.id;
  const awayId = fixture.teams.away.id;
  const fdApiKey = getStoredFdApiKey();
  const currentSeason =
    fixture.league.season ?? new Date(fixture.fixture.date).getUTCFullYear();
  const canUseApiFootball = Boolean(apiKey) && !isApiFootballDailyExhausted() && !fixture.fallbackMeta;

  // 1. Jika live, pastikan statistik tunggal tersedia
  let liveFixture: ApiFixtureItem | undefined = isLive ? fixture : undefined;
  if (canUseApiFootball && isLive && (!fixture.statistics || fixture.statistics.length === 0)) {
    try {
      const liveStats = await fetchSingleFixtureStatistics(apiKey, fixture.fixture.id, true);
      if (liveStats.length > 0) {
        liveFixture = { ...fixture, statistics: liveStats };
      }
    } catch {
      // Lanjutkan
    }
  }

  // 2. Ambil Lineup Resmi (atau Skuad Aktif) & Daftar Cedera dari API-Football (jika tersedia)
  let [{ homeLineup, awayLineup }, injuries] = canUseApiFootball
    ? await Promise.all([
        fetchFixtureLineupsOrSquads(apiKey, fixture),
        fetchFixtureInjuries(apiKey, fixture.fixture.id),
      ])
    : [
        {
          homeLineup: buildSquadFallbackLineupColumn(homeId, fixture.teams.home.name, []),
          awayLineup: buildSquadFallbackLineupColumn(awayId, fixture.teams.away.name, []),
        },
        [] as ApiInjuryItem[],
      ];

  // 3. Ambil 5 laga terakhir Home & Away dari API-Football (cache 12 jam) -> cache lokal -> Football-Data.org
  let homeMatches = canUseApiFootball
    ? await fetchTeamRecentFtMatches(apiKey, homeId, fixture.league.season)
    : [];
  let homeSource: 'history' | 'football_data' = 'history';
  if (homeMatches.length === 0) {
    homeMatches = collectCachedScheduleMatchesForTeam(homeId);
  }
  if (homeMatches.length === 0 && fdApiKey) {
    const fdHome = await fetchFootballDataBackupMatches(
      fdApiKey,
      homeId,
      fixture.teams.home.name
    );
    if (fdHome.length > 0) {
      homeMatches = fdHome;
      homeSource = 'football_data';
    }
  }

  if (canUseApiFootball) await sleep(180);

  let awayMatches = canUseApiFootball
    ? await fetchTeamRecentFtMatches(apiKey, awayId, fixture.league.season)
    : [];
  let awaySource: 'history' | 'football_data' = 'history';
  if (awayMatches.length === 0) {
    awayMatches = collectCachedScheduleMatchesForTeam(awayId);
  }
  if (awayMatches.length === 0 && fdApiKey) {
    const fdAway = await fetchFootballDataBackupMatches(
      fdApiKey,
      awayId,
      fixture.teams.away.name
    );
    if (fdAway.length > 0) {
      awayMatches = fdAway;
      awaySource = 'football_data';
    }
  }

  // 3b. Ambil H2H & Klasemen API-Football jika kuota tersedia
  const [apiH2h, apiRawStandings] = canUseApiFootball
    ? await Promise.all([
        fetchFixtureH2hMatches(apiKey, homeId, awayId),
        fetchRawStandingsRows(apiKey, fixture.league.id, currentSeason),
      ])
    : [[] as ApiFixtureItem[], []];

  let h2hMatches: ApiFixtureItem[] = apiH2h;
  let standings: LeagueStandingRow[] =
    apiRawStandings.length > 0 ? mapApiStandingRowsToTable(apiRawStandings) : [];

  let matchStatistics: ApiTeamStatistics[] | undefined = fixture.statistics;
  let matchEvents: ApiEventItem[] | undefined = fixture.events;
  const isFinishedMatch = isFixtureFinished(fixture.fixture.status.short);

  if (
    canUseApiFootball &&
    (isFinishedMatch || isLive) &&
    (!matchStatistics || matchStatistics.length === 0)
  ) {
    try {
      const s = await fetchSingleFixtureStatistics(apiKey, fixture.fixture.id, isLive);
      if (s.length > 0) matchStatistics = s;
    } catch {
      // Lanjutkan
    }
  }

  // 4. Selalu lengkapi Lineup/Cadangan/Pelatih/5 Laga/H2H/Klasemen/Cedera/Statistik FT dari Multi-Source ESPN & TheSportsDB
  const waitingCoach = 'Pelatih Utama (Menunggu Rilis Resmi)';
  const needsFallbackDetails =
    homeMatches.length === 0 ||
    awayMatches.length === 0 ||
    homeLineup.players.length === 0 ||
    awayLineup.players.length === 0 ||
    !(homeLineup.substitutes && homeLineup.substitutes.length > 0) ||
    !(awayLineup.substitutes && awayLineup.substitutes.length > 0) ||
    homeLineup.coachName === waitingCoach ||
    awayLineup.coachName === waitingCoach ||
    standings.length === 0 ||
    h2hMatches.length === 0 ||
    ((isFinishedMatch || isLive) && (!matchStatistics || matchStatistics.length === 0));

  if (needsFallbackDetails) {
    const espnDetails = await fetchFallbackMatchDetails(fixture);
    if (espnDetails) {
      if (homeMatches.length === 0 && espnDetails.home.matches.length > 0) {
        homeMatches = espnDetails.home.matches;
        setCachedData(`team_ft_12h_${homeId}`, homeMatches, TEAM_HISTORY_CACHE_TTL_MS);
      }
      if (awayMatches.length === 0 && espnDetails.away.matches.length > 0) {
        awayMatches = espnDetails.away.matches;
        setCachedData(`team_ft_12h_${awayId}`, awayMatches, TEAM_HISTORY_CACHE_TTL_MS);
      }
      if (h2hMatches.length === 0 && espnDetails.h2hMatches && espnDetails.h2hMatches.length > 0) {
        h2hMatches = espnDetails.h2hMatches;
      }
      if (standings.length === 0 && espnDetails.standings && espnDetails.standings.length > 0) {
        standings = espnDetails.standings;
      }
      if (
        (!matchStatistics || matchStatistics.length === 0) &&
        espnDetails.matchStatistics &&
        espnDetails.matchStatistics.length > 0
      ) {
        matchStatistics = espnDetails.matchStatistics;
      }
      if (
        (!matchEvents || matchEvents.length === 0) &&
        espnDetails.matchEvents &&
        espnDetails.matchEvents.length > 0
      ) {
        matchEvents = espnDetails.matchEvents;
      }

      if (homeLineup.players.length === 0 && espnDetails.home.players.length > 0) {
        homeLineup = {
          teamId: homeId,
          teamName: fixture.teams.home.name,
          isOfficial: espnDetails.home.isOfficialLineup,
          formation: espnDetails.home.formation,
          coachName: espnDetails.home.coachName || waitingCoach,
          players: espnDetails.home.players,
          substitutes: espnDetails.home.substitutes ?? [],
        };
      } else {
        if (espnDetails.home.coachName && homeLineup.coachName === waitingCoach) {
          homeLineup = { ...homeLineup, coachName: espnDetails.home.coachName };
        }
        if (!homeLineup.formation && espnDetails.home.formation) {
          homeLineup = { ...homeLineup, formation: espnDetails.home.formation };
        }
        if (
          (!homeLineup.substitutes || homeLineup.substitutes.length === 0) &&
          espnDetails.home.substitutes &&
          espnDetails.home.substitutes.length > 0
        ) {
          homeLineup = { ...homeLineup, substitutes: espnDetails.home.substitutes };
        }
        if (espnDetails.home.players.length > 0) {
          homeLineup = {
            ...homeLineup,
            players: homeLineup.players.map((p) => {
              const m = espnDetails.home.players.find((ep) => teamNamesMatch(ep.name, p.name));
              return m
                ? {
                    ...p,
                    flag: p.flag ?? m.flag,
                    nationality: p.nationality ?? m.nationality,
                    photo: p.photo ?? m.photo,
                    fallbackPhoto: p.fallbackPhoto ?? m.fallbackPhoto,
                  }
                : p;
            }),
          };
        }
      }

      if (awayLineup.players.length === 0 && espnDetails.away.players.length > 0) {
        awayLineup = {
          teamId: awayId,
          teamName: fixture.teams.away.name,
          isOfficial: espnDetails.away.isOfficialLineup,
          formation: espnDetails.away.formation,
          coachName: espnDetails.away.coachName || waitingCoach,
          players: espnDetails.away.players,
          substitutes: espnDetails.away.substitutes ?? [],
        };
      } else {
        if (espnDetails.away.coachName && awayLineup.coachName === waitingCoach) {
          awayLineup = { ...awayLineup, coachName: espnDetails.away.coachName };
        }
        if (!awayLineup.formation && espnDetails.away.formation) {
          awayLineup = { ...awayLineup, formation: espnDetails.away.formation };
        }
        if (
          (!awayLineup.substitutes || awayLineup.substitutes.length === 0) &&
          espnDetails.away.substitutes &&
          espnDetails.away.substitutes.length > 0
        ) {
          awayLineup = { ...awayLineup, substitutes: espnDetails.away.substitutes };
        }
        if (espnDetails.away.players.length > 0) {
          awayLineup = {
            ...awayLineup,
            players: awayLineup.players.map((p) => {
              const m = espnDetails.away.players.find((ep) => teamNamesMatch(ep.name, p.name));
              return m
                ? {
                    ...p,
                    flag: p.flag ?? m.flag,
                    nationality: p.nationality ?? m.nationality,
                    photo: p.photo ?? m.photo,
                    fallbackPhoto: p.fallbackPhoto ?? m.fallbackPhoto,
                  }
                : p;
            }),
          };
        }
      }

      if (injuries.length === 0 && espnDetails.injuries.length > 0) {
        injuries = espnDetails.injuries;
      }
    }
  }

  // 5. Statistik corner & kartu bertahap (hanya jika API-Football aktif)
  const statsMap = new Map<number, ApiTeamStatistics[]>();
  if (canUseApiFootball) {
    const priorityMatches = [
      ...homeMatches.slice(0, 2),
      ...awayMatches.slice(0, 2),
    ].filter((m) => m.fixture.id < 700000000);

    let uncachedStatCalls = 0;
    for (const m of priorityMatches) {
      if (statsMap.has(m.fixture.id)) continue;
      const perm = getPermanentFtData<ApiTeamStatistics[]>(`stats_${m.fixture.id}`);
      if (perm) {
        statsMap.set(m.fixture.id, perm);
        continue;
      }
      if (uncachedStatCalls >= 3) continue;

      await sleep(280);
      try {
        const stats = await fetchSingleFixtureStatistics(apiKey, m.fixture.id, false);
        statsMap.set(m.fixture.id, stats);
        uncachedStatCalls++;
      } catch {
        uncachedStatCalls++;
        break;
      }
    }
  }

  const attachStats = (list: ApiFixtureItem[]) =>
    list.map((m) => {
      const stats = statsMap.get(m.fixture.id);
      return stats && stats.length > 0 ? { ...m, statistics: stats } : m;
    });

  // 6. Resolusi summary tim (Riwayat 5 Laga -> Standings -> Team Stats -> Profil Dasar)
  const resolveSummary = async (
    teamId: number,
    teamName: string,
    matches: ApiFixtureItem[],
    source: 'history' | 'football_data'
  ): Promise<TeamLast5Summary> => {
    if (matches.length > 0) {
      return buildTeamLast5Summary(teamId, teamName, attachStats(matches), source);
    }

    if (canUseApiFootball) {
      const standingRow = await fetchStandingRowFallback(
        apiKey,
        fixture.league.id,
        currentSeason,
        teamId
      );
      if (standingRow) {
        return buildStandingsFallbackSummary(teamId, teamName, standingRow);
      }

      const seasonStats = await fetchTeamSeasonStats(
        apiKey,
        fixture.league.id,
        currentSeason,
        teamId
      );
      if (seasonStats) {
        return buildTeamSeasonStatsSummary(teamId, teamName, seasonStats);
      }
    }

    return buildUnavailableEstimatedSummary(teamId, teamName);
  };

  const homeSummary = await resolveSummary(
    homeId,
    fixture.teams.home.name,
    homeMatches,
    homeSource
  );
  const awaySummary = await resolveSummary(
    awayId,
    fixture.teams.away.name,
    awayMatches,
    awaySource
  );

  const findRank = (teamId: number, teamName: string): number | null => {
    const byId = standings.find((r) => r.teamId === teamId);
    if (byId) return byId.rank;
    const byName = standings.find((r) => teamNamesMatch(r.teamName, teamName));
    return byName ? byName.rank : null;
  };

  const analysis: MatchAnalysisData = {
    fixtureId: fixture.fixture.id,
    homeSummary,
    awaySummary,
    homeLineup,
    awayLineup,
    injuries,
    h2hMatches,
    standings,
    homeRank: findRank(homeId, fixture.teams.home.name),
    awayRank: findRank(awayId, fixture.teams.away.name),
    liveFixture,
    matchStatistics,
    matchEvents,
    fetchedAt: Date.now(),
  };

  setCachedData(
    analysisCacheKey,
    analysis,
    isLive ? LIVE_CACHE_TTL_MS : TEAM_HISTORY_CACHE_TTL_MS
  );
  return analysis;
}
