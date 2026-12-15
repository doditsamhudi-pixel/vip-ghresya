import type { ApiFixtureItem, BojalAssessment, BojalBetTier } from '../types/football';

function parseStatNumber(value: number | string | null | undefined): number {
  if (typeof value === 'number' && !Number.isNaN(value)) return value;
  if (typeof value === 'string') {
    const cleaned = value.replace('%', '').trim();
    const parsed = Number(cleaned);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

function getStatValue(fixture: ApiFixtureItem, statNames: string[]): number | null {
  if (!fixture.statistics || fixture.statistics.length === 0) return null;
  let foundAny = false;
  let sum = 0;

  for (const teamStats of fixture.statistics) {
    for (const item of teamStats.statistics) {
      if (statNames.includes(item.type)) {
        foundAny = true;
        sum += parseStatNumber(item.value);
      }
    }
  }
  return foundAny ? sum : null;
}

function getPerTeamStat(
  fixture: ApiFixtureItem,
  statName: string
): { home: number | null; away: number | null } {
  if (!fixture.statistics || fixture.statistics.length < 2) {
    return { home: null, away: null };
  }
  const homeId = fixture.teams.home.id;
  const homeSide =
    fixture.statistics.find((s) => s.team.id === homeId) ?? fixture.statistics[0];
  const awaySide =
    fixture.statistics.find((s) => s.team.id !== homeSide.team.id) ??
    fixture.statistics[1];

  const hItem = homeSide.statistics.find((s) => s.type === statName);
  const aItem = awaySide.statistics.find((s) => s.type === statName);

  return {
    home: hItem && hItem.value !== null ? parseStatNumber(hItem.value) : null,
    away: aItem && aItem.value !== null ? parseStatNumber(aItem.value) : null,
  };
}

export function evaluateBojal(fixture: ApiFixtureItem): BojalAssessment {
  const elapsed = Math.max(1, fixture.fixture.status.elapsed ?? 1);
  const shortStatus = fixture.fixture.status.short;
  const homeGoals = fixture.goals.home ?? 0;
  const awayGoals = fixture.goals.away ?? 0;
  const totalGoals = homeGoals + awayGoals;
  const goalDiff = Math.abs(homeGoals - awayGoals);

  const shotsOnTarget = getStatValue(fixture, ['Shots on Goal']);
  const totalShots = getStatValue(fixture, ['Total Shots']);
  const corners = getStatValue(fixture, ['Corner Kicks']);
  const fouls = getStatValue(fixture, ['Fouls']);
  const dangerousAttacks = getStatValue(fixture, ['Dangerous Attacks']);
  const yellowCards = getStatValue(fixture, ['Yellow Cards']);
  const redCards = getStatValue(fixture, ['Red Cards']);

  const possessionPair = getPerTeamStat(fixture, 'Ball Possession');
  const sotPair = getPerTeamStat(fixture, 'Shots on Goal');
  const cornerPair = getPerTeamStat(fixture, 'Corner Kicks');

  const events = fixture.events ?? [];
  const eventCards = events.filter((e) => e.type === 'Card').length;
  const eventYellows = events.filter(
    (e) => e.type === 'Card' && e.detail.toLowerCase().includes('yellow')
  ).length;

  const hasDetailedStats =
    shotsOnTarget !== null ||
    totalShots !== null ||
    corners !== null ||
    fouls !== null ||
    dangerousAttacks !== null;

  const sotVal = shotsOnTarget ?? 0;
  const shotsVal = totalShots ?? 0;
  const cornersVal = corners ?? 0;
  const foulsVal = fouls ?? 0;
  const cardsVal =
    yellowCards !== null || redCards !== null ? (yellowCards ?? 0) + (redCards ?? 0) : eventCards;
  const yellowsVal = yellowCards ?? eventYellows;

  // Hitung skor intensitas serangan (0 - 99)
  let score = 0;
  if (hasDetailedStats) {
    const sotPerMin = sotVal / elapsed;
    const shotsPerMin = shotsVal / elapsed;
    const cornersPerMin = cornersVal / elapsed;

    score += Math.min(36, sotPerMin * 240);
    score += Math.min(25, shotsPerMin * 85);
    score += Math.min(18, cornersPerMin * 120);

    if (dangerousAttacks !== null) {
      score += Math.min(12, (dangerousAttacks / elapsed) * 10);
    } else {
      score += Math.min(10, sotVal * 1.2 + cornersVal * 0.7);
    }

    if (goalDiff <= 1 && ((elapsed >= 18 && elapsed <= 42) || (elapsed >= 50 && elapsed < 78))) {
      score += 10;
    }
  } else {
    const eventGoals = events.filter((e) => e.type === 'Goal').length;
    const tempoBase = (eventGoals * 15 + eventCards * 5) / Math.max(0.4, elapsed / 45);
    score = Math.min(54, Math.round(18 + tempoBase + (goalDiff <= 1 ? 8 : 0)));
  }

  const intensityScore = Math.max(5, Math.min(99, Math.round(score)));

  // ATURAN KETAT: Kunci Otomatis Menit >= 85' (Auto-Lock) — Dilarang sinyal baru & tombol rekomendasi ditutup
  const isAutoLocked85 =
    elapsed >= 85 || ['ET', 'BT', 'P'].includes(shortStatus);

  if (isAutoLocked85) {
    return {
      tier: 'NONE',
      tierLabel: "TERKUNCI (85'+) - Sinyal Ditutup",
      isLatePhaseClosed: true,
      intensityScore,
      level: 'RENDAH',
      signalLabel: "TERKUNCI (85'+) - Sinyal Ditutup",
      recommendation: null,
      reason: `Menit ${elapsed}' (≥ 85'): radar BOJAL dikunci otomatis menjelang peluit akhir.`,
      totalShotsOnTarget: sotVal,
      totalShots: shotsVal,
      totalCorners: cornersVal,
      totalFouls: foulsVal,
      totalDangerousAttacks: dangerousAttacks,
      totalCards: cardsVal,
      hasDetailedStats,
    };
  }

  // Fase akhir 78'-84': hanya izinkan sinyal corner/kartu bertekanan ekstrem, tahan Over Gol baru
  const isLatePhaseWindow = elapsed >= 78 && elapsed < 85;

  // Akhir Babak 1 (Menit 41'-45' atau HT) -> Dilarang Over Gol & BIG BET
  const isEndOfFirstHalfWindow =
    shortStatus === 'HT' || (shortStatus === '1H' && elapsed >= 41 && elapsed <= 45);

  const hasVeryHighAttackForSpecial =
    hasDetailedStats &&
    shotsVal >= 18 &&
    (sotVal >= 8 || (dangerousAttacks ?? 0) >= 80);

  if (isLatePhaseWindow) {
    const canSpecialCorner = hasVeryHighAttackForSpecial && cornersVal >= 8 && cornersVal <= 12;
    const canSpecialCard =
      hasVeryHighAttackForSpecial && cardsVal >= 4 && foulsVal >= 20;

    if (canSpecialCorner || canSpecialCard) {
      const cappedCornerLine = cornersVal < 8 ? '8.5' : cornersVal < 9 ? '9.5' : '10.5';
      const specialRec = canSpecialCorner
        ? `Corner Over ${cappedCornerLine}`
        : `Kartu Kuning Over ${(yellowsVal + 1.5).toFixed(1)}`;
      return {
        tier: 'MID_BET',
        tierLabel: 'MID BET · CORNER/KARTU FASE AKHIR',
        isLatePhaseClosed: false,
        intensityScore,
        level: 'TINGGI',
        signalLabel: canSpecialCorner ? 'Tekanan Corner Akhir' : 'Laga Keras Akhir',
        recommendation: specialRec,
        reason: `Menit ${elapsed}': tembakan (${shotsVal}) & tekanan tinggi memicu peluang ${canSpecialCorner ? 'corner' : 'kartu'} sebelum kunci 85'.`,
        totalShotsOnTarget: sotVal,
        totalShots: shotsVal,
        totalCorners: cornersVal,
        totalFouls: foulsVal,
        totalDangerousAttacks: dangerousAttacks,
        totalCards: cardsVal,
        hasDetailedStats,
      };
    }

    return {
      tier: 'NONE',
      tierLabel: null,
      isLatePhaseClosed: false,
      intensityScore,
      level: 'RENDAH',
      signalLabel: 'Menjelang Kunci 85\' • Sinyal Gol Ditahan',
      recommendation: null,
      reason: `Menit ${elapsed}' (78'–84'): radar menahan sinyal gol baru sebelum auto-lock 85'.`,
      totalShotsOnTarget: sotVal,
      totalShots: shotsVal,
      totalCorners: cornersVal,
      totalFouls: foulsVal,
      totalDangerousAttacks: dangerousAttacks,
      totalCards: cardsVal,
      hasDetailedStats,
    };
  }

  if (isEndOfFirstHalfWindow) {
    const hasHigh1HPressure =
      hasDetailedStats &&
      shotsVal >= 11 &&
      (sotVal >= 5 || (dangerousAttacks ?? 0) >= 52);
    const canSpecial1HCorner = hasHigh1HPressure && cornersVal >= 6;
    const canSpecial1HCard = hasHigh1HPressure && cardsVal >= 3 && foulsVal >= 14;

    if (canSpecial1HCorner || canSpecial1HCard) {
      const capped1HCorner = cornersVal < 7 ? '8.5' : cornersVal < 9 ? '9.5' : '10.5';
      return {
        tier: 'MID_BET',
        tierLabel: 'MID BET · CORNER/KARTU',
        isLatePhaseClosed: false,
        intensityScore,
        level: 'SEDANG',
        signalLabel: canSpecial1HCorner ? 'Tempo Corner Tinggi 1H' : 'Tempo Keras 1H',
        recommendation: canSpecial1HCorner
          ? `Corner Over ${capped1HCorner}`
          : `Kartu Kuning Over ${(yellowsVal + 1.5).toFixed(1)}`,
        reason: `${shotsVal} tembakan & intensitas tinggi menjelang jeda memicu peluang ${canSpecial1HCorner ? 'corner' : 'kartu'}.`,
        totalShotsOnTarget: sotVal,
        totalShots: shotsVal,
        totalCorners: cornersVal,
        totalFouls: foulsVal,
        totalDangerousAttacks: dangerousAttacks,
        totalCards: cardsVal,
        hasDetailedStats,
      };
    }

    return {
      tier: 'NONE',
      tierLabel: null,
      isLatePhaseClosed: false,
      intensityScore,
      level: 'RENDAH',
      signalLabel:
        shortStatus === 'HT'
          ? 'Jeda Babak 1 • Menunggu Babak 2'
          : 'Akhir Babak 1 (41\'–45\') • Sinyal Gol Ditahan',
      recommendation: null,
      reason:
        shortStatus === 'HT'
          ? 'Istirahat paruh waktu: radar memantau awal babak ke-2.'
          : `Menit ${elapsed}' (akhir babak 1): sinyal gol ditahan hingga babak ke-2 dimulai.`,
      totalShotsOnTarget: sotVal,
      totalShots: shotsVal,
      totalCorners: cornersVal,
      totalFouls: foulsVal,
      totalDangerousAttacks: dangerousAttacks,
      totalCards: cardsVal,
      hasDetailedStats,
    };
  }

  let tier: BojalBetTier = 'NONE';
  let tierLabel: string | null = null;
  let recommendation: string | null = null;
  let signalLabel = 'Tempo Terkendali';
  let reason = hasDetailedStats
    ? `${sotVal} tepat sasaran · ${shotsVal} tembakan · ${cornersVal} corner (${elapsed}')`
    : 'Menunggu statistik tembakan live untuk membaca intensitas serangan';

  // 1. Cek Dominasi Satu Tim (Possession >= 63% & Shots on Target >= 5)
  const homeDominant =
    (possessionPair.home ?? 0) >= 63 && (sotPair.home ?? 0) >= 5;
  const awayDominant =
    (possessionPair.away ?? 0) >= 63 && (sotPair.away ?? 0) >= 5;

  // 2. Cek Tempo Corner Tinggi (Corner >= 7 sebelum 65' atau >= 4 sebelum 35')
  const isHighCornerTempo =
    hasDetailedStats &&
    ((cornersVal >= 7 && elapsed < 65) || (cornersVal >= 4 && elapsed < 35));

  // 3. Cek Tempo Keras (Fouls >= 18 atau Kartu >= 3 sebelum menit 60')
  const isRoughCardTempo =
    hasDetailedStats &&
    elapsed < 60 &&
    (foulsVal >= 18 || cardsVal >= 3);

  // 4. Cek Tempo Gol Terbuka (Menit 15'–75')
  const isOpenGoalWindow = elapsed >= 15 && elapsed <= 75;
  // Aturan khusus Over Gol HT: HANYA boleh muncul di menit 18'–38'
  const isHtGoalWindow =
    shortStatus === '1H' && elapsed >= 18 && elapsed <= 38 && totalGoals === 0;

  const isHighGoalAttack =
    hasDetailedStats &&
    isOpenGoalWindow &&
    ((sotVal >= 8 && goalDiff <= 1) ||
      (shotsVal >= 15 && goalDiff <= 1) ||
      sotVal >= 10 ||
      (isHtGoalWindow && (shotsVal >= 9 || sotVal >= 4)));

  const isMidGoalAttack =
    hasDetailedStats &&
    isOpenGoalWindow &&
    !isHighGoalAttack &&
    ((sotVal >= 5 && sotVal <= 7) ||
      (shotsVal >= 10 && shotsVal <= 14) ||
      (isHtGoalWindow && (shotsVal >= 6 || sotVal >= 3)));

  // Penentuan Tier BIG BET / MID BET + Pasaran 1xBet Spesifik
  if (
    isHighGoalAttack ||
    (homeDominant && sotVal >= 7) ||
    (awayDominant && sotVal >= 7) ||
    (isHighCornerTempo && cornersVal >= 9)
  ) {
    tier = 'BIG_BET';
    tierLabel = 'BIG BET · PELUANG TERBESAR';
    signalLabel = 'Intensitas Serangan Sangat Tinggi';

    if (isHtGoalWindow && (shotsVal >= 8 || sotVal >= 4)) {
      recommendation = 'Over 0.5 Gol HT';
      reason = `Skor 0-0 menit ${elapsed}' (18'–38') dengan serangan deras: ${shotsVal} tembakan (${sotVal} tepat sasaran).`;
    } else if (homeDominant) {
      recommendation = `Total Individu ${fixture.teams.home.name} Over ${(homeGoals + 0.5).toFixed(1)}`;
      reason = `${fixture.teams.home.name} mendominasi ${possessionPair.home}% penguasaan & ${sotPair.home} tembakan tepat sasaran.`;
    } else if (awayDominant) {
      recommendation = `Total Individu ${fixture.teams.away.name} Over ${(awayGoals + 0.5).toFixed(1)}`;
      reason = `${fixture.teams.away.name} mendominasi ${possessionPair.away}% penguasaan & ${sotPair.away} tembakan tepat sasaran.`;
    } else if (isHighCornerTempo && cornersVal >= 7 && cornersVal <= 9) {
      const line = cornersVal === 7 ? '9.5' : '10.5';
      recommendation = `Corner Over ${line}`;
      reason = `Tempo corner tinggi: ${cornersVal} corner tercipta sebelum menit ${elapsed}'.`;
    } else {
      recommendation = `Total Gol Over ${(totalGoals + 0.5).toFixed(1)} FT`;
      reason = `${sotVal} Shots on Target & ${shotsVal} Total Shots dengan selisih ${goalDiff} gol di menit ${elapsed}'.`;
    }
  } else if (
    isMidGoalAttack ||
    homeDominant ||
    awayDominant ||
    isHighCornerTempo ||
    isRoughCardTempo
  ) {
    tier = 'MID_BET';
    tierLabel = 'MID BET · PELUANG BESAR';

    if (isHtGoalWindow && (shotsVal >= 6 || sotVal >= 3)) {
      signalLabel = 'Tempo Gol HT Terbuka';
      recommendation = 'Over 0.5 Gol HT';
      reason = `Menit ${elapsed}' skor 0-0 dengan ${shotsVal} tembakan & ${sotVal} tepat sasaran.`;
    } else if (homeDominant) {
      signalLabel = 'Dominasi Tuan Rumah';
      recommendation = `${fixture.teams.home.name} Cetak Gol Berikutnya`;
      reason = `${fixture.teams.home.name} menguasai ${possessionPair.home}% bola dengan ${sotPair.home} tembakan tepat.`;
    } else if (awayDominant) {
      signalLabel = 'Dominasi Tim Tamu';
      recommendation = `${fixture.teams.away.name} Cetak Gol Berikutnya`;
      reason = `${fixture.teams.away.name} menguasai ${possessionPair.away}% bola dengan ${sotPair.away} tembakan tepat.`;
    } else if (isHighCornerTempo) {
      signalLabel = 'Tempo Corner Tinggi';
      const hCorner = cornerPair.home ?? 0;
      const aCorner = cornerPair.away ?? 0;
      if (hCorner >= aCorner + 3 && hCorner <= 7) {
        recommendation = `Total Individu Corner ${fixture.teams.home.name} Over ${(hCorner + 1.5).toFixed(1)}`;
      } else if (aCorner >= hCorner + 3 && aCorner <= 7) {
        recommendation = `Total Individu Corner ${fixture.teams.away.name} Over ${(aCorner + 1.5).toFixed(1)}`;
      } else {
        const normalLine = cornersVal <= 6 ? '8.5' : cornersVal <= 8 ? '9.5' : '10.5';
        recommendation = `Corner Over ${normalLine}`;
      }
      reason = `${cornersVal} corner sudah tercipta pada menit ${elapsed}' (tempo serangan sayap aktif).`;
    } else if (isRoughCardTempo) {
      signalLabel = 'Tempo Keras · Potensi Kartu';
      recommendation = `Kartu Kuning Over ${(yellowsVal + 1.5).toFixed(1)}`;
      reason = `Laga keras sebelum menit 60': ${foulsVal} pelanggaran & ${cardsVal} kartu tercatat.`;
    } else {
      signalLabel = 'Tempo Gol Terbuka';
      recommendation = `Total Gol Over ${(totalGoals + 0.5).toFixed(1)} FT`;
      reason = `${sotVal} tepat sasaran & ${shotsVal} total tembakan hingga menit ${elapsed}'.`;
    }
  }

  let level: 'TINGGI' | 'SEDANG' | 'RENDAH' = 'RENDAH';
  if (tier === 'BIG_BET' || intensityScore >= 70) {
    level = 'TINGGI';
  } else if (tier === 'MID_BET' || intensityScore >= 46) {
    level = 'SEDANG';
  }

  return {
    tier,
    tierLabel,
    isLatePhaseClosed: false,
    intensityScore,
    level,
    signalLabel,
    recommendation,
    reason,
    totalShotsOnTarget: sotVal,
    totalShots: shotsVal,
    totalCorners: cornersVal,
    totalFouls: foulsVal,
    totalDangerousAttacks: dangerousAttacks,
    totalCards: cardsVal,
    hasDetailedStats,
  };
}
