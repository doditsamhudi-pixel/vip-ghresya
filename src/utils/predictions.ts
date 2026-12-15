import type {
  ApiFixtureItem,
  BojalAssessment,
  DynamicMarketOption,
  DynamicPredictionSet,
  MatureMatchAnalysis,
  TeamLast5Summary,
} from '../types/football';

/**
 * Menghasilkan Rekomendasi Utama Dinamis & Alternatif Pasaran Standar 1xBet
 * berbasis Analisis Matang 4-Faktor (Lineup/Absen 35%, 5 Laga/H2H 35%, Taktik 15%, Klasemen 15%).
 */
export function buildDynamic1xBetPredictions(
  fixture: ApiFixtureItem,
  home: TeamLast5Summary,
  away: TeamLast5Summary,
  bojal?: BojalAssessment | null,
  mature?: MatureMatchAnalysis | null
): DynamicPredictionSet {
  const homeName = fixture.teams.home.name;
  const awayName = fixture.teams.away.name;

  const avgHt = Number(((home.avgHtTotal + away.avgHtTotal) / 2).toFixed(2));
  const expectedHomeGoals =
    mature?.projectedHomeGoals ??
    Number(((home.avgFtScored + away.avgFtConceded) / 2).toFixed(2));
  const expectedAwayGoals =
    mature?.projectedAwayGoals ??
    Number(((away.avgFtScored + home.avgFtConceded) / 2).toFixed(2));
  const avgFt = Number((expectedHomeGoals + expectedAwayGoals).toFixed(2));
  const avgCorners =
    mature?.projectedCorners ??
    Number(((home.avgCornersTotal + away.avgCornersTotal) / 2).toFixed(1));
  const avgCards =
    mature?.projectedCards ??
    Number(((home.avgCardsTotal + away.avgCardsTotal) / 2).toFixed(1));

  const goalEdge = Number((expectedHomeGoals - expectedAwayGoals).toFixed(2));
  const bttsProb = mature?.bttsProb ?? Math.round(Math.min(expectedHomeGoals, expectedAwayGoals) * 48);
  const over25Prob = mature?.over25Prob ?? Math.round(avgFt * 23);
  const htGoalProb = mature?.htGoalProb ?? Math.round(avgHt * 55);

  const candidates: (DynamicMarketOption & { score: number })[] = [];

  // 0. Jika laga sedang LIVE dengan sinyal BOJAL BIG_BET / MID_BET, utamakan pasaran live
  if (bojal && bojal.recommendation && (bojal.tier === 'BIG_BET' || bojal.tier === 'MID_BET')) {
    candidates.push({
      market: bojal.recommendation,
      category:
        bojal.tier === 'BIG_BET'
          ? 'Live BOJAL · Peluang Terbesar'
          : 'Live BOJAL · Peluang Besar',
      reason: bojal.reason,
      confidence: 'Tinggi',
      score: 99,
    });
  }

  // 1. BTTS & Over 2.5
  if (bttsProb >= 58 && avgFt >= 2.65) {
    candidates.push({
      market: 'BTTS Ya & Over 2.5',
      category: 'BTTS + Total Gol',
      reason: `Probabilitas BTTS ${bttsProb}% & Over 2.5 ${over25Prob}% (proyeksi ${expectedHomeGoals} vs ${expectedAwayGoals} gol).`,
      confidence: bttsProb >= 64 ? 'Tinggi' : 'Menengah',
      score: Math.round(74 + (bttsProb - 55) * 0.8),
    });
  } else if (bttsProb >= 55 && Math.abs(goalEdge) <= 0.45) {
    candidates.push({
      market: 'Kedua Tim Cetak Gol (BTTS Ya)',
      category: 'BTTS',
      reason: `Kekuatan serang berimbang (${expectedHomeGoals} vs ${expectedAwayGoals} gol) dengan peluang BTTS ${bttsProb}%.`,
      confidence: 'Menengah',
      score: 70,
    });
  }

  // 2. Total Individu Tim (Over / Under mempertimbangkan absen pemain kunci)
  if (expectedHomeGoals >= 1.55) {
    candidates.push({
      market: `Total Individu ${homeName} Over 1.5`,
      category: 'Total Individu Tim',
      reason: `Daya serang ${homeName} (${mature?.homeAttackPower ?? 75}/100) berpeluang mencetak ${expectedHomeGoals} gol atas ${awayName}.`,
      confidence: expectedHomeGoals >= 1.75 ? 'Tinggi' : 'Menengah',
      score: Math.round(74 + (expectedHomeGoals - 1.5) * 24),
    });
  } else if (expectedHomeGoals <= 0.9) {
    candidates.push({
      market: `Total Individu ${homeName} Under 1.5`,
      category: 'Total Individu Tim',
      reason: `Lini serang ${homeName} terbatasi (${expectedHomeGoals} proyeksi gol) menghadapi pertahanan ${awayName}.`,
      confidence: 'Menengah',
      score: 68,
    });
  }

  if (expectedAwayGoals >= 1.48) {
    candidates.push({
      market: `Total Individu ${awayName} Over 1.5`,
      category: 'Total Individu Tim',
      reason: `Proyeksi gol tandang ${awayName} mencapai ${expectedAwayGoals} gol (split tandang ${mature?.awaySplitScored ?? away.avgFtScored}).`,
      confidence: expectedAwayGoals >= 1.68 ? 'Tinggi' : 'Menengah',
      score: Math.round(73 + (expectedAwayGoals - 1.42) * 24),
    });
  } else if (expectedAwayGoals <= 0.82) {
    candidates.push({
      market: `Total Individu ${awayName} Under 1.5`,
      category: 'Total Individu Tim',
      reason: `Pertahanan ${homeName} solid di kandang (kebobolan ${mature?.homeSplitConceded ?? home.avgFtConceded}/laga).`,
      confidence: 'Menengah',
      score: 67,
    });
  }

  // 3. Handicap Asia
  if (goalEdge >= 0.9) {
    const line = goalEdge >= 1.25 ? '-1' : '-0.75';
    candidates.push({
      market: `Handicap Asia ${homeName} ${line}`,
      category: 'Handicap Asia',
      reason: `Keunggulan 4-faktor +${goalEdge} proyeksi gol (${mature?.homeWinProb ?? 62}% peluang menang ${homeName}).`,
      confidence: 'Tinggi',
      score: Math.round(77 + (goalEdge - 0.85) * 18),
    });
  } else if (goalEdge >= 0.42) {
    candidates.push({
      market: `Handicap Asia ${homeName} -0.5`,
      category: 'Handicap Asia',
      reason: `${homeName} unggul proyeksi (${expectedHomeGoals} vs ${expectedAwayGoals}) dengan motivasi ${mature?.homeMotivationLabel ?? 'positif'}.`,
      confidence: goalEdge >= 0.62 ? 'Tinggi' : 'Menengah',
      score: Math.round(72 + (goalEdge - 0.4) * 18),
    });
  } else if (goalEdge <= -0.82) {
    const line = goalEdge <= -1.2 ? '-1' : '-0.5';
    candidates.push({
      market: `Handicap Asia ${awayName} ${line}`,
      category: 'Handicap Asia',
      reason: `${awayName} unggul +${Math.abs(goalEdge)} proyeksi gol (${mature?.awayWinProb ?? 58}% peluang menang).`,
      confidence: 'Tinggi',
      score: Math.round(76 + (Math.abs(goalEdge) - 0.78) * 18),
    });
  } else if (goalEdge <= -0.35) {
    candidates.push({
      market: `Handicap Asia ${awayName} -0.25`,
      category: 'Handicap Asia',
      reason: `Performa & taktik ${awayName} lebih solid (${expectedAwayGoals} vs ${expectedHomeGoals} proyeksi gol).`,
      confidence: 'Menengah',
      score: 69,
    });
  } else {
    candidates.push({
      market: goalEdge >= 0 ? `Handicap Asia ${homeName} 0 (DNB)` : `Handicap Asia ${awayName} +0.5`,
      category: 'Handicap Asia',
      reason: `Kekuatan kedua tim berimbang (${mature?.homeWinProb ?? 38}% vs ${mature?.awayWinProb ?? 34}%).`,
      confidence: 'Menengah',
      score: 63,
    });
  }

  // 4. Pasaran Babak 1 (HT)
  if (htGoalProb >= 66 || avgHt >= 1.15) {
    candidates.push({
      market: avgHt >= 1.45 ? '1H Over 1.0' : '1H Over 0.5',
      category: 'Pasaran Babak 1',
      reason: `Peluang gol babak pertama ${htGoalProb}% dengan rata-rata ${avgHt} gol HT.`,
      confidence: htGoalProb >= 72 ? 'Tinggi' : 'Menengah',
      score: Math.round(72 + Math.max(0, htGoalProb - 64) * 0.4),
    });
  } else if (avgHt <= 0.72) {
    candidates.push({
      market: '1H Under 1.0',
      category: 'Pasaran Babak 1',
      reason: `Tempo babak 1 cenderung ketat (rata-rata ${avgHt} gol HT).`,
      confidence: 'Menengah',
      score: 64,
    });
  }

  // 5. Total Gol FT
  if (over25Prob >= 60 || avgFt >= 2.8) {
    candidates.push({
      market: 'Total Gol Over 2.5',
      category: 'Total Gol FT',
      reason: `Probabilitas Over 2.5 mencapai ${over25Prob}% dengan proyeksi ${avgFt} total gol FT.`,
      confidence: over25Prob >= 65 ? 'Tinggi' : 'Menengah',
      score: Math.round(75 + Math.min(14, (avgFt - 2.7) * 15)),
    });
  } else if (avgFt <= 2.15) {
    candidates.push({
      market: 'Total Gol Under 2.5',
      category: 'Total Gol FT',
      reason: `Kecocokan taktik blok rapat memproyeksikan hanya ${avgFt} gol FT.`,
      confidence: avgFt <= 1.9 ? 'Tinggi' : 'Menengah',
      score: Math.round(72 + (2.15 - avgFt) * 18),
    });
  }

  // 6. Corner & Kartu (hanya angka bursa normal: Over 8.5, 9.5, atau 10.5)
  if (avgCorners >= 9.0) {
    const cornerLine = avgCorners >= 10.8 ? '10.5' : avgCorners >= 9.7 ? '9.5' : '8.5';
    candidates.push({
      market: `Corner Over ${cornerLine}`,
      category: 'Pasaran Corner',
      reason: `Proyeksi ${avgCorners} corner (${mature?.tacticalTempoLabel ?? 'intensitas sayap aktif'}).`,
      confidence: avgCorners >= 10.6 ? 'Tinggi' : 'Menengah',
      score: Math.round(70 + Math.min(12, (avgCorners - 9.0) * 5)),
    });
  } else if (avgCorners <= 8.2) {
    candidates.push({
      market: 'Corner Under 9.5',
      category: 'Pasaran Corner',
      reason: `Proyeksi corner rendah (${avgCorners} corner/laga).`,
      confidence: 'Menengah',
      score: 63,
    });
  }

  if (avgCards >= 4.4) {
    candidates.push({
      market: 'Kartu Over 4.5',
      category: 'Pasaran Kartu',
      reason: `Tensi & urgensi laga tinggi memproyeksikan ${avgCards} kartu per pertandingan.`,
      confidence: avgCards >= 5.0 ? 'Tinggi' : 'Menengah',
      score: Math.round(69 + (avgCards - 4.3) * 8),
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  const unique: DynamicMarketOption[] = [];
  const seen = new Set<string>();
  for (const c of candidates) {
    if (!seen.has(c.market)) {
      seen.add(c.market);
      unique.push({
        market: c.market,
        category: c.category,
        reason: c.reason,
        confidence: c.confidence,
      });
    }
  }

  const fallbackPool: DynamicMarketOption[] = [
    {
      market: `Handicap Asia ${homeName} -0.25`,
      category: 'Handicap Asia',
      reason: `Keunggulan kandang ${homeName} dengan proyeksi ${expectedHomeGoals} gol.`,
      confidence: 'Menengah',
    },
    {
      market: '1H Over 0.5',
      category: 'Pasaran Babak 1',
      reason: `Peluang gol tercipta sejak babak pertama (rata-rata ${avgHt} gol HT).`,
      confidence: 'Menengah',
    },
    {
      market: 'Corner Over 9.5',
      category: 'Pasaran Corner',
      reason: `Proyeksi gabungan ${avgCorners} corner per laga.`,
      confidence: 'Menengah',
    },
    {
      market: 'BTTS Ya & Over 2.5',
      category: 'BTTS + Total Gol',
      reason: `Potensi laga terbuka dengan proyeksi ${avgFt} gol FT.`,
      confidence: 'Menengah',
    },
  ];
  const fallbackPrimary =
    fallbackPool[fixture.fixture.id % fallbackPool.length] ?? fallbackPool[0];

  const primary = unique[0] ?? fallbackPrimary;
  const alternatives = unique.slice(1, 5);

  return { primary, alternatives };
}

export function getQuickDynamicPickLabel(
  fixture: ApiFixtureItem,
  bojal?: BojalAssessment | null
): string {
  if (bojal?.recommendation && !bojal.isLatePhaseClosed) {
    return bojal.recommendation;
  }
  const home = fixture.teams.home.name;
  const away = fixture.teams.away.name;
  const variants = [
    `Total Individu ${home} Over 1.0`,
    'BTTS Ya & Over 2.5',
    `Handicap Asia ${home} -0.5`,
    '1H Over 0.5',
    'Corner Over 9.5',
    `Handicap Asia ${away} +0.5`,
  ];
  return variants[fixture.fixture.id % variants.length];
}
