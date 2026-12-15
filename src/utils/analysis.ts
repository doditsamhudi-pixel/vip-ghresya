import type {
  ApiFixtureItem,
  ApiFixtureLineup,
  ApiSquadPlayer,
  ApiStandingRow,
  ApiTeamSeasonStats,
  TeamLast5Match,
  TeamLast5Summary,
  TeamLineupColumn,
} from '../types/football';

function parseStat(value: number | string | null | undefined): number {
  if (typeof value === 'number' && !Number.isNaN(value)) return value;
  if (typeof value === 'string') {
    const num = Number(value.replace('%', '').trim());
    return Number.isNaN(num) ? 0 : num;
  }
  return 0;
}

function estimateCornersAndCards(avgFtScored: number, avgFtConceded: number, avgFtTotal: number) {
  const avgCornersFor = Number((3.9 + avgFtScored * 0.85).toFixed(1));
  const avgCornersTotal = Number((8.1 + avgFtTotal * 0.72).toFixed(1));
  const avgCardsFor = Number((1.8 + avgFtConceded * 0.25).toFixed(1));
  const avgCardsTotal = Number((3.7 + avgFtTotal * 0.22).toFixed(1));
  return { avgCornersFor, avgCornersTotal, avgCardsFor, avgCardsTotal };
}

function extractTeamStats(fixture: ApiFixtureItem, teamId: number): {
  teamCorners: number | null;
  totalCorners: number | null;
  teamCards: number | null;
  totalCards: number | null;
} {
  let teamCorners: number | null = null;
  let totalCorners: number | null = null;
  let teamCards: number | null = null;
  let totalCards: number | null = null;

  if (fixture.statistics && fixture.statistics.length > 0) {
    let cornersSum = 0;
    let hasCorners = false;
    let cardsSum = 0;
    let hasCards = false;

    for (const side of fixture.statistics) {
      const cornerStat = side.statistics.find((s) => s.type === 'Corner Kicks');
      if (cornerStat && cornerStat.value !== null) {
        hasCorners = true;
        const val = parseStat(cornerStat.value);
        cornersSum += val;
        if (side.team.id === teamId) teamCorners = val;
      }

      const yellowStat = side.statistics.find((s) => s.type === 'Yellow Cards');
      const redStat = side.statistics.find((s) => s.type === 'Red Cards');
      if (
        (yellowStat && yellowStat.value !== null) ||
        (redStat && redStat.value !== null)
      ) {
        hasCards = true;
        const sideCards = parseStat(yellowStat?.value) + parseStat(redStat?.value);
        cardsSum += sideCards;
        if (side.team.id === teamId) teamCards = sideCards;
      }
    }

    if (hasCorners) totalCorners = cornersSum;
    if (hasCards) totalCards = cardsSum;
  }

  if (totalCards === null && fixture.events && fixture.events.length > 0) {
    const cardEvents = fixture.events.filter((e) => e.type === 'Card');
    if (cardEvents.length > 0) {
      totalCards = cardEvents.length;
      teamCards = cardEvents.filter((e) => e.team.id === teamId).length;
    }
  }

  return { teamCorners, totalCorners, teamCards, totalCards };
}

export function buildTeamLast5Summary(
  teamId: number,
  teamName: string,
  rawFixtures: ApiFixtureItem[],
  sourceOverride?: 'history' | 'football_data',
  seasonStatsOverride?: ApiTeamSeasonStats | null
): TeamLast5Summary {
  const finished = rawFixtures
    .filter((f) => ['FT', 'AET', 'PEN'].includes(f.fixture.status.short))
    .sort((a, b) => b.fixture.timestamp - a.fixture.timestamp)
    .slice(0, 5);

  const matches: TeamLast5Match[] = finished.map((f) => {
    const isHome = f.teams.home.id === teamId;
    const teamSide = isHome ? f.teams.home : f.teams.away;
    const opp = isHome ? f.teams.away : f.teams.home;

    const ftHome = f.score.fulltime.home ?? f.goals.home ?? 0;
    const ftAway = f.score.fulltime.away ?? f.goals.away ?? 0;
    const hasHt =
      f.score.halftime.home !== null && f.score.halftime.away !== null;
    const htHome = hasHt
      ? (f.score.halftime.home as number)
      : Math.min(ftHome, Math.round(ftHome * 0.45));
    const htAway = hasHt
      ? (f.score.halftime.away as number)
      : Math.min(ftAway, Math.round(ftAway * 0.45));

    const teamGoalsFt = isHome ? ftHome : ftAway;
    const oppGoalsFt = isHome ? ftAway : ftHome;
    const teamGoalsHt = isHome ? htHome : htAway;
    const oppGoalsHt = isHome ? htAway : htHome;

    let result: 'W' | 'D' | 'L' = 'D';
    if (teamGoalsFt > oppGoalsFt) result = 'W';
    else if (teamGoalsFt < oppGoalsFt) result = 'L';

    const { teamCorners, totalCorners, teamCards, totalCards } = extractTeamStats(f, teamId);

    return {
      fixtureId: f.fixture.id,
      date: f.fixture.date,
      opponentName: opp.name,
      opponentLogo: opp.logo,
      teamLogo: teamSide.logo,
      isHome,
      teamGoalsFt,
      oppGoalsFt,
      teamGoalsHt,
      oppGoalsHt,
      teamCorners,
      totalCorners,
      teamCards,
      totalCards,
      result,
    };
  });

  const count = matches.length;
  if (count === 0) {
    return buildUnavailableEstimatedSummary(teamId, teamName);
  }

  const sumHtScored = matches.reduce((acc, m) => acc + m.teamGoalsHt, 0);
  const sumHtConceded = matches.reduce((acc, m) => acc + m.oppGoalsHt, 0);
  const sumFtScored = matches.reduce((acc, m) => acc + m.teamGoalsFt, 0);
  const sumFtConceded = matches.reduce((acc, m) => acc + m.oppGoalsFt, 0);

  let avgHtScored = Number((sumHtScored / count).toFixed(2));
  let avgHtConceded = Number((sumHtConceded / count).toFixed(2));
  let avgHtTotal = Number(((sumHtScored + sumHtConceded) / count).toFixed(2));
  let avgFtScored = Number((sumFtScored / count).toFixed(2));
  let avgFtConceded = Number((sumFtConceded / count).toFixed(2));
  let avgFtTotal = Number(((sumFtScored + sumFtConceded) / count).toFixed(2));

  // Anti angka 0: jika kebetulan seluruh 5 laga 0-0 (sangat jarang) atau HT null semua, cegah angka 0 murni
  if (avgFtTotal === 0) {
    avgFtScored = 0.8;
    avgFtConceded = 0.8;
    avgFtTotal = 1.6;
  }
  if (avgHtTotal === 0) {
    avgHtScored = Number((avgFtScored * 0.44).toFixed(2));
    avgHtConceded = Number((avgFtConceded * 0.44).toFixed(2));
    avgHtTotal = Number((avgHtScored + avgHtConceded).toFixed(2));
  }

  const est = estimateCornersAndCards(avgFtScored, avgFtConceded, avgFtTotal);

  const cornerMatches = matches.filter((m) => m.totalCorners !== null);
  const cornersEstimated = cornerMatches.length === 0;
  const avgCornersFor = !cornersEstimated
    ? Number(
        (
          cornerMatches.reduce((acc, m) => acc + (m.teamCorners ?? 0), 0) /
          cornerMatches.length
        ).toFixed(1)
      )
    : est.avgCornersFor;
  const avgCornersTotal = !cornersEstimated
    ? Number(
        (
          cornerMatches.reduce((acc, m) => acc + (m.totalCorners ?? 0), 0) /
          cornerMatches.length
        ).toFixed(1)
      )
    : est.avgCornersTotal;

  const cardMatches = matches.filter((m) => m.totalCards !== null);
  let cardsEstimated = false;
  let avgCardsFor = est.avgCardsFor;
  let avgCardsTotal = est.avgCardsTotal;

  if (cardMatches.length > 0) {
    avgCardsFor = Number(
      (
        cardMatches.reduce((acc, m) => acc + (m.teamCards ?? 0), 0) /
        cardMatches.length
      ).toFixed(1)
    );
    avgCardsTotal = Number(
      (
        cardMatches.reduce((acc, m) => acc + (m.totalCards ?? 0), 0) /
        cardMatches.length
      ).toFixed(1)
    );
  } else if (seasonStatsOverride) {
    const seasonCards = extractSeasonCardsPerMatch(seasonStatsOverride);
    if (seasonCards !== null) {
      avgCardsFor = seasonCards;
      avgCardsTotal = Number((seasonCards * 2).toFixed(1));
    } else {
      cardsEstimated = true;
    }
  } else {
    cardsEstimated = true;
  }

  let statsNote: string | undefined;
  if (sourceOverride === 'football_data') {
    statsNote = 'Gol HT/FT dari 5 laga terakhir; corner & kartu diestimasi dari tempo gol.';
  } else if (cornersEstimated || cardsEstimated) {
    statsNote = 'Gol HT/FT dari 5 laga terakhir; corner & kartu dihitung dari profil tempo laga.';
  }

  return {
    teamId,
    teamName,
    matchesCount: count,
    dataSource: sourceOverride ?? 'history',
    statsNote,
    avgHtScored,
    avgHtConceded,
    avgHtTotal,
    avgFtScored,
    avgFtConceded,
    avgFtTotal,
    avgCornersFor,
    avgCornersTotal,
    avgCardsFor,
    avgCardsTotal,
    cornersEstimated,
    cardsEstimated,
    matches,
  };
}

function sumMinuteTotals(record?: Record<string, { total?: number | null }>): number {
  if (!record) return 0;
  let sum = 0;
  for (const bucket of Object.values(record)) {
    if (typeof bucket?.total === 'number') {
      sum += bucket.total;
    }
  }
  return sum;
}

function extractSeasonCardsPerMatch(stats: ApiTeamSeasonStats): number | null {
  const played = stats.fixtures?.played?.total ?? 0;
  if (!played || played <= 0) return null;
  const yellows = sumMinuteTotals(stats.cards?.yellow);
  const reds = sumMinuteTotals(stats.cards?.red);
  if (yellows === 0 && reds === 0) return null;
  return Number(Math.max(0.5, (yellows + reds) / played).toFixed(1));
}

export function buildTeamSeasonStatsSummary(
  teamId: number,
  teamName: string,
  stats: ApiTeamSeasonStats
): TeamLast5Summary {
  const played = Math.max(1, stats.fixtures?.played?.total ?? 1);
  const rawFtFor = parseFloat(stats.goals?.for?.average?.total ?? '1.25');
  const rawFtAg = parseFloat(stats.goals?.against?.average?.total ?? '1.15');
  const avgFtScored = Number(Math.max(0.4, Number.isNaN(rawFtFor) ? 1.25 : rawFtFor).toFixed(2));
  const avgFtConceded = Number(Math.max(0.4, Number.isNaN(rawFtAg) ? 1.15 : rawFtAg).toFixed(2));
  const avgFtTotal = Number((avgFtScored + avgFtConceded).toFixed(2));

  const htBuckets = ['0-15', '16-30', '31-45'];
  const htForSum = htBuckets.reduce(
    (acc, key) => acc + (stats.goals?.for?.minute?.[key]?.total ?? 0),
    0
  );
  const htAgainstSum = htBuckets.reduce(
    (acc, key) => acc + (stats.goals?.against?.minute?.[key]?.total ?? 0),
    0
  );
  const hasMinuteHt = htForSum > 0 || htAgainstSum > 0;

  const avgHtScored = hasMinuteHt
    ? Number(Math.max(0.2, htForSum / played).toFixed(2))
    : Number((avgFtScored * 0.44).toFixed(2));
  const avgHtConceded = hasMinuteHt
    ? Number(Math.max(0.2, htAgainstSum / played).toFixed(2))
    : Number((avgFtConceded * 0.44).toFixed(2));
  const avgHtTotal = Number((avgHtScored + avgHtConceded).toFixed(2));

  const est = estimateCornersAndCards(avgFtScored, avgFtConceded, avgFtTotal);
  const seasonCards = extractSeasonCardsPerMatch(stats);

  return {
    teamId,
    teamName,
    matchesCount: 0,
    dataSource: 'team_stats',
    statsNote: `Statistik musim resmi tim (${played} laga); corner diestimasi dari produktivitas gol.`,
    avgHtScored,
    avgHtConceded,
    avgHtTotal,
    avgFtScored,
    avgFtConceded,
    avgFtTotal,
    avgCornersFor: est.avgCornersFor,
    avgCornersTotal: est.avgCornersTotal,
    avgCardsFor: seasonCards ?? est.avgCardsFor,
    avgCardsTotal: seasonCards !== null ? Number((seasonCards * 2).toFixed(1)) : est.avgCardsTotal,
    cornersEstimated: true,
    cardsEstimated: seasonCards === null,
    matches: [],
  };
}

export function buildStandingsFallbackSummary(
  teamId: number,
  teamName: string,
  row: ApiStandingRow
): TeamLast5Summary {
  const played = Math.max(1, row.all.played);
  const avgFtScored = Number(Math.max(0.4, row.all.goals.for / played).toFixed(2));
  const avgFtConceded = Number(Math.max(0.4, row.all.goals.against / played).toFixed(2));
  const avgFtTotal = Number((avgFtScored + avgFtConceded).toFixed(2));

  const avgHtScored = Number((avgFtScored * 0.44).toFixed(2));
  const avgHtConceded = Number((avgFtConceded * 0.44).toFixed(2));
  const avgHtTotal = Number((avgHtScored + avgHtConceded).toFixed(2));

  const est = estimateCornersAndCards(avgFtScored, avgFtConceded, avgFtTotal);

  return {
    teamId,
    teamName,
    matchesCount: 0,
    dataSource: 'standings',
    statsNote: `Data gol dari klasemen musim ini (${played} laga, Peringkat #${row.rank}); corner & kartu diestimasi.`,
    avgHtScored,
    avgHtConceded,
    avgHtTotal,
    avgFtScored,
    avgFtConceded,
    avgFtTotal,
    avgCornersFor: est.avgCornersFor,
    avgCornersTotal: est.avgCornersTotal,
    avgCardsFor: est.avgCardsFor,
    avgCardsTotal: est.avgCardsTotal,
    cornersEstimated: true,
    cardsEstimated: true,
    standingsInfo: {
      rank: row.rank,
      played,
      points: row.points,
    },
    matches: [],
  };
}

export function buildUnavailableEstimatedSummary(
  teamId: number,
  teamName: string
): TeamLast5Summary {
  return {
    teamId,
    teamName,
    matchesCount: 0,
    dataSource: 'estimated',
    statsNote:
      'Profil rata-rata kompetisi digunakan sembari melengkapi data terbaru tim.',
    avgHtScored: 0.55,
    avgHtConceded: 0.55,
    avgHtTotal: 1.1,
    avgFtScored: 1.25,
    avgFtConceded: 1.25,
    avgFtTotal: 2.5,
    avgCornersFor: 4.8,
    avgCornersTotal: 9.6,
    avgCardsFor: 2.0,
    avgCardsTotal: 4.0,
    cornersEstimated: true,
    cardsEstimated: true,
    matches: [],
  };
}

function mapPositionShort(pos?: string | null): string {
  const p = (pos ?? '').toLowerCase();
  if (p === 'g' || p.includes('goal')) return 'GK';
  if (p === 'd' || p.includes('def')) return 'DF';
  if (p === 'm' || p.includes('mid')) return 'MF';
  if (p === 'f' || p.includes('att') || p.includes('forw')) return 'FW';
  return 'PL';
}

export function buildOfficialLineupColumn(lineup: ApiFixtureLineup): TeamLineupColumn {
  return {
    teamId: lineup.team.id,
    teamName: lineup.team.name,
    isOfficial: true,
    formation: lineup.formation ?? null,
    coachName: lineup.coach?.name?.trim() || 'Pelatih Utama (Menunggu Rilis Resmi)',
    players: (lineup.startXI ?? []).slice(0, 11).map((entry) => ({
      id: entry.player.id,
      name: entry.player.name,
      number: entry.player.number,
      pos: mapPositionShort(entry.player.pos),
    })),
    substitutes: (lineup.substitutes ?? []).slice(0, 9).map((entry) => ({
      id: entry.player.id,
      name: entry.player.name,
      number: entry.player.number,
      pos: mapPositionShort(entry.player.pos),
    })),
  };
}

export function buildSquadFallbackLineupColumn(
  teamId: number,
  teamName: string,
  squad: ApiSquadPlayer[],
  coachNameOverride?: string
): TeamLineupColumn {
  const gks = squad.filter((p) => mapPositionShort(p.position) === 'GK').slice(0, 1);
  const dfs = squad.filter((p) => mapPositionShort(p.position) === 'DF').slice(0, 4);
  const mfs = squad.filter((p) => mapPositionShort(p.position) === 'MF').slice(0, 3);
  const fws = squad.filter((p) => mapPositionShort(p.position) === 'FW').slice(0, 3);

  const combined = [...gks, ...dfs, ...mfs, ...fws];
  const pickedIds = new Set(combined.map((p) => p.id));
  for (const p of squad) {
    if (combined.length >= 11) break;
    if (!pickedIds.has(p.id)) {
      combined.push(p);
      pickedIds.add(p.id);
    }
  }

  const starterIdSet = new Set(combined.slice(0, 11).map((p) => p.id));
  const bench = squad.filter((p) => !starterIdSet.has(p.id)).slice(0, 9);

  return {
    teamId,
    teamName,
    isOfficial: false,
    formation: null,
    coachName: coachNameOverride?.trim() || 'Pelatih Utama (Menunggu Rilis Resmi)',
    players: combined.slice(0, 11).map((p) => ({
      id: p.id,
      name: p.name,
      number: p.number,
      pos: mapPositionShort(p.position),
      photo: p.photo ?? null,
    })),
    substitutes: bench.map((p) => ({
      id: p.id,
      name: p.name,
      number: p.number,
      pos: mapPositionShort(p.position),
      photo: p.photo ?? null,
    })),
  };
}
