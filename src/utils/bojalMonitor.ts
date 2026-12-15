import type {
  ApiFixtureItem,
  BojalActiveSignal,
  BojalAssessment,
  BojalMarketKind,
  BojalSignalHistoryItem,
} from '../types/football';
import { getUtcDateString, isFixtureFinished } from './dateJakarta';

const ACTIVE_SIGNALS_KEY = 'vip_ghresya_bojal_active_v1';
const HISTORY_SIGNALS_KEY = 'vip_ghresya_bojal_history_v1';
const DAILY_STATS_KEY = 'vip_ghresya_bojal_daily_v1';

export const BOJAL_HISTORY_TTL_MS = 15 * 60 * 1000; // Auto-delete tepat 15 menit setelah selesai

export interface BojalDailyStats {
  date: string;
  win: number;
  lose: number;
}

function parseStatNumber(value: number | string | null | undefined): number {
  if (typeof value === 'number' && !Number.isNaN(value)) return value;
  if (typeof value === 'string') {
    const n = Number(value.replace('%', '').trim());
    return Number.isNaN(n) ? 0 : n;
  }
  return 0;
}

function getSumStat(fixture: ApiFixtureItem, types: string[]): number {
  let sum = 0;
  for (const side of fixture.statistics ?? []) {
    for (const st of side.statistics) {
      if (types.includes(st.type)) {
        sum += parseStatNumber(st.value);
      }
    }
  }
  return sum;
}

function getTeamStat(fixture: ApiFixtureItem, type: string): { home: number; away: number } {
  const stats = fixture.statistics ?? [];
  if (stats.length < 2) return { home: 0, away: 0 };
  const hSide = stats.find((s) => s.team.id === fixture.teams.home.id) ?? stats[0];
  const aSide = stats.find((s) => s.team.id !== hSide.team.id) ?? stats[1];
  const hVal = hSide.statistics.find((s) => s.type === type)?.value;
  const aVal = aSide.statistics.find((s) => s.type === type)?.value;
  return { home: parseStatNumber(hVal), away: parseStatNumber(aVal) };
}

export function loadActiveBojalSignals(): BojalActiveSignal[] {
  try {
    const raw = localStorage.getItem(ACTIVE_SIGNALS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as BojalActiveSignal[];
    // Bersihkan sinyal menggantung > 4 jam
    const cutoff = Date.now() - 4 * 60 * 60 * 1000;
    return parsed.filter((item) => item.createdAt >= cutoff);
  } catch {
    return [];
  }
}

export function saveActiveBojalSignals(signals: BojalActiveSignal[]): void {
  try {
    localStorage.setItem(ACTIVE_SIGNALS_KEY, JSON.stringify(signals));
  } catch {
    // Ignore
  }
}

export function pruneExpiredBojalHistory(
  list?: BojalSignalHistoryItem[],
  now = Date.now()
): BojalSignalHistoryItem[] {
  let source = list;
  if (!source) {
    try {
      const raw = localStorage.getItem(HISTORY_SIGNALS_KEY);
      source = raw ? (JSON.parse(raw) as BojalSignalHistoryItem[]) : [];
    } catch {
      source = [];
    }
  }
  const kept = source.filter((item) => now - item.resolvedAt < BOJAL_HISTORY_TTL_MS);
  try {
    localStorage.setItem(HISTORY_SIGNALS_KEY, JSON.stringify(kept));
  } catch {
    // Ignore
  }
  return kept;
}

export function loadDailyBojalStats(): BojalDailyStats {
  const today = getUtcDateString(0);
  try {
    const raw = localStorage.getItem(DAILY_STATS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as BojalDailyStats;
      if (parsed.date === today) return parsed;
    }
  } catch {
    // Ignore
  }
  return { date: today, win: 0, lose: 0 };
}

function saveDailyBojalStats(stats: BojalDailyStats): void {
  try {
    localStorage.setItem(DAILY_STATS_KEY, JSON.stringify(stats));
  } catch {
    // Ignore
  }
}

function parseMarketTarget(
  market: string,
  homeName: string,
  awayName: string
): { kind: BojalMarketKind; targetLine: number } {
  const lower = market.toLowerCase();
  const numMatch = market.match(/(\d+(?:\.\d+)?)/);
  const line = numMatch ? Number(numMatch[1]) : 0.5;

  if (lower.includes('gol ht') || lower.includes('1h')) {
    return { kind: 'ht_goals', targetLine: line };
  }
  if (lower.includes('cetak gol berikutnya')) {
    if (lower.includes(awayName.toLowerCase())) {
      return { kind: 'next_goal_away', targetLine: 1 };
    }
    return { kind: 'next_goal_home', targetLine: 1 };
  }
  if (lower.includes('individu corner')) {
    if (lower.includes(awayName.toLowerCase())) {
      return { kind: 'away_corners', targetLine: line };
    }
    return { kind: 'home_corners', targetLine: line };
  }
  if (lower.includes('corner')) {
    return { kind: 'total_corners', targetLine: line };
  }
  if (lower.includes('kartu')) {
    return { kind: 'total_cards', targetLine: line };
  }
  if (lower.includes('total individu')) {
    if (lower.includes(awayName.toLowerCase())) {
      return { kind: 'away_goals', targetLine: line };
    }
    return { kind: 'home_goals', targetLine: line };
  }
  return { kind: 'total_goals_ft', targetLine: line };
}

export function createActiveSignalFromAssessment(
  fixture: ApiFixtureItem,
  assessment: BojalAssessment
): BojalActiveSignal | null {
  const elapsed = fixture.fixture.status.elapsed ?? 1;
  if (
    assessment.isLatePhaseClosed ||
    elapsed >= 85 ||
    !assessment.recommendation ||
    (assessment.tier !== 'BIG_BET' && assessment.tier !== 'MID_BET')
  ) {
    return null;
  }

  const { kind, targetLine } = parseMarketTarget(
    assessment.recommendation,
    fixture.teams.home.name,
    fixture.teams.away.name
  );

  return {
    id: `${fixture.fixture.id}_${assessment.tier}_${kind}`,
    fixtureId: fixture.fixture.id,
    homeTeam: fixture.teams.home.name,
    awayTeam: fixture.teams.away.name,
    leagueName: fixture.league.name,
    market: assessment.recommendation,
    tier: assessment.tier,
    marketKind: kind,
    targetLine,
    signalMinute: elapsed,
    initialHomeGoals: fixture.goals.home ?? 0,
    initialAwayGoals: fixture.goals.away ?? 0,
    initialCorners: assessment.totalCorners,
    initialCards: assessment.totalCards,
    createdAt: Date.now(),
    espnLeagueSlug: fixture.fallbackMeta?.espnLeagueSlug,
    espnEventId: fixture.fallbackMeta?.espnEventId,
  };
}

export function generateBojalFailReason(
  signal: BojalActiveSignal,
  fixture: ApiFixtureItem
): string {
  const sot = getSumStat(fixture, ['Shots on Goal']);
  const shots = getSumStat(fixture, ['Total Shots']);
  const corners = getSumStat(fixture, ['Corner Kicks']);
  const fouls = getSumStat(fixture, ['Fouls']);
  const reds =
    getSumStat(fixture, ['Red Cards']) +
    (fixture.events ?? []).filter(
      (e) => e.type === 'Card' && e.detail.toLowerCase().includes('red')
    ).length;

  if (reds > 0) {
    return 'Gagal: Kartu merah mengubah tempo pertandingan sehingga tim bermain bertahan total.';
  }

  if (
    signal.marketKind === 'total_corners' ||
    signal.marketKind === 'home_corners' ||
    signal.marketKind === 'away_corners'
  ) {
    return `Gagal: Produksi corner tertahan di ${corners} corner karena intensitas serangan sayap turun di fase akhir.`;
  }

  if (signal.marketKind === 'total_cards') {
    return `Gagal: Wasit meredam tensi permainan (${fouls} pelanggaran) tanpa tambahan kartu di akhir laga.`;
  }

  if (sot >= 10) {
    return `Gagal: ${sot} tembakan tepat sasaran tercipta namun kiper lawan melakukan banyak penyelamatan krusial.`;
  }

  if (shots > 0 && sot <= 5) {
    return `Gagal: Tembakan tepat sasaran berhenti di babak 2 (hanya ${sot} SOT dari ${shots} tembakan).`;
  }

  return 'Gagal: Pertahanan lawan menutup ruang di sepertiga akhir hingga peluit akhir berbunyi.';
}

export function evaluateSignalAgainstFixture(
  signal: BojalActiveSignal,
  fixture: ApiFixtureItem
): { status: 'WIN' | 'LOSE' | 'PENDING'; failReason?: string } {
  const short = fixture.fixture.status.short;
  const elapsed = fixture.fixture.status.elapsed ?? 1;
  const finished = isFixtureFinished(short);
  const homeGoals = fixture.goals.home ?? 0;
  const awayGoals = fixture.goals.away ?? 0;
  const totalGoals = homeGoals + awayGoals;
  const htHome = fixture.score.halftime.home;
  const htAway = fixture.score.halftime.away;
  const cornerPair = getTeamStat(fixture, 'Corner Kicks');
  const totalCorners = cornerPair.home + cornerPair.away;
  const totalCards =
    getSumStat(fixture, ['Yellow Cards', 'Red Cards']) ||
    (fixture.events ?? []).filter((e) => e.type === 'Card').length;

  switch (signal.marketKind) {
    case 'ht_goals': {
      const htTotal =
        htHome !== null && htAway !== null ? htHome + htAway : short === '1H' ? totalGoals : 0;
      if (htTotal > signal.targetLine) return { status: 'WIN' };
      if (short === 'HT' || short === '2H' || finished || elapsed > 45) {
        return {
          status: 'LOSE',
          failReason: generateBojalFailReason(signal, fixture),
        };
      }
      return { status: 'PENDING' };
    }
    case 'total_goals_ft': {
      if (totalGoals > signal.targetLine) return { status: 'WIN' };
      break;
    }
    case 'home_goals': {
      if (homeGoals > signal.targetLine) return { status: 'WIN' };
      break;
    }
    case 'away_goals': {
      if (awayGoals > signal.targetLine) return { status: 'WIN' };
      break;
    }
    case 'next_goal_home': {
      if (homeGoals > signal.initialHomeGoals) return { status: 'WIN' };
      break;
    }
    case 'next_goal_away': {
      if (awayGoals > signal.initialAwayGoals) return { status: 'WIN' };
      break;
    }
    case 'total_corners': {
      if (totalCorners > signal.targetLine) return { status: 'WIN' };
      break;
    }
    case 'home_corners': {
      if (cornerPair.home > signal.targetLine) return { status: 'WIN' };
      break;
    }
    case 'away_corners': {
      if (cornerPair.away > signal.targetLine) return { status: 'WIN' };
      break;
    }
    case 'total_cards': {
      if (totalCards > signal.targetLine) return { status: 'WIN' };
      break;
    }
  }

  if (finished) {
    return {
      status: 'LOSE',
      failReason: generateBojalFailReason(signal, fixture),
    };
  }
  return { status: 'PENDING' };
}

export function reconcileBojalSignalsWithFixtures(
  currentActive: BojalActiveSignal[],
  currentHistory: BojalSignalHistoryItem[],
  fixtures: ApiFixtureItem[]
): {
  activeSignals: BojalActiveSignal[];
  historyItems: BojalSignalHistoryItem[];
  newlyWon: BojalSignalHistoryItem[];
  newlyLost: BojalSignalHistoryItem[];
  dailyStats: BojalDailyStats;
} {
  const now = Date.now();
  const prunedHistory = pruneExpiredBojalHistory(currentHistory, now);
  const existingHistoryIds = new Set(prunedHistory.map((h) => h.id));
  const fixtureMap = new Map<number, ApiFixtureItem>();
  for (const f of fixtures) {
    fixtureMap.set(f.fixture.id, f);
  }

  const remainingActive: BojalActiveSignal[] = [];
  const newlyWon: BojalSignalHistoryItem[] = [];
  const newlyLost: BojalSignalHistoryItem[] = [];
  const daily = loadDailyBojalStats();

  for (const sig of currentActive) {
    if (existingHistoryIds.has(sig.id)) continue;
    const latest = fixtureMap.get(sig.fixtureId);
    if (!latest) {
      remainingActive.push(sig);
      continue;
    }

    const verdict = evaluateSignalAgainstFixture(sig, latest);
    if (verdict.status === 'PENDING') {
      remainingActive.push(sig);
      continue;
    }

    const hGoals = latest.goals.home ?? 0;
    const aGoals = latest.goals.away ?? 0;
    const resolvedItem: BojalSignalHistoryItem = {
      id: sig.id,
      fixtureId: sig.fixtureId,
      homeTeam: sig.homeTeam,
      awayTeam: sig.awayTeam,
      leagueName: sig.leagueName,
      market: sig.market,
      tier: sig.tier,
      outcome: verdict.status,
      finalScore: `${hGoals}-${aGoals}`,
      signalMinute: sig.signalMinute,
      resolvedMinute: isFixtureFinished(latest.fixture.status.short)
        ? latest.fixture.status.short
        : `${latest.fixture.status.elapsed ?? sig.signalMinute}'`,
      failReason: verdict.failReason,
      resolvedAt: now,
    };

    if (verdict.status === 'WIN') {
      newlyWon.push(resolvedItem);
      daily.win += 1;
    } else {
      newlyLost.push(resolvedItem);
      daily.lose += 1;
    }
  }

  const nextHistory = [...newlyWon, ...newlyLost, ...prunedHistory];
  saveActiveBojalSignals(remainingActive);
  pruneExpiredBojalHistory(nextHistory, now);
  if (newlyWon.length > 0 || newlyLost.length > 0) {
    saveDailyBojalStats(daily);
  }

  return {
    activeSignals: remainingActive,
    historyItems: nextHistory,
    newlyWon,
    newlyLost,
    dailyStats: daily,
  };
}
