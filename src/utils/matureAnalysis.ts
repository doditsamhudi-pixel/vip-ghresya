import type {
  ApiFixtureItem,
  ApiInjuryItem,
  LeagueStandingRow,
  MatchAnalysisData,
  MatureMatchAnalysis,
  TeamLast5Summary,
  TeamLineupColumn,
} from '../types/football';

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function normName(s: string): string {
  return s
    .toLowerCase()
    .replace(/\b(fc|cf|sc|ac|as|us|cd|ud|sd|rc|afc|ssc|fk|sk|bk|ik|utd|united)\b/g, '')
    .replace(/[^a-z0-9]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function namesMatchLoose(a: string, b: string): boolean {
  const na = normName(a);
  const nb = normName(b);
  if (!na || !nb) return false;
  return na === nb || na.includes(nb) || nb.includes(na);
}

function poissonProb(lambda: number, k: number): number {
  const l = Math.max(0.05, lambda);
  let fact = 1;
  for (let i = 2; i <= k; i++) fact *= i;
  return (Math.pow(l, k) * Math.exp(-l)) / fact;
}

function classifyFormationStyle(formation?: string | null): 'offensive' | 'low_block' | 'balanced' {
  const f = (formation ?? '').trim();
  if (!f) return 'balanced';
  if (f.startsWith('4-3-3') || f.startsWith('4-2-3-1') || f.startsWith('3-4-3') || f.startsWith('4-1-2-3')) {
    return 'offensive';
  }
  if (f.startsWith('5-') || f.startsWith('4-5-1') || f.startsWith('4-4-2')) {
    return 'low_block';
  }
  return 'balanced';
}

function evaluateTeamLineupAndAbsences(
  lineup: TeamLineupColumn,
  teamId: number,
  teamName: string,
  allInjuries: ApiInjuryItem[]
) {
  const fwCount = lineup.players.filter((p) => p.pos === 'FW').length;
  const mfCount = lineup.players.filter((p) => p.pos === 'MF').length;
  const dfCount = lineup.players.filter((p) => p.pos === 'DF').length;

  const teamInjuries = allInjuries.filter(
    (inj) => inj.team.id === teamId || namesMatchLoose(inj.team.name, teamName)
  );

  let fwAbsent = 0;
  let mfAbsent = 0;
  let dfOrGkAbsent = 0;
  const absentNames: string[] = [];

  for (const inj of teamInjuries) {
    const pName = inj.player.name;
    absentNames.push(pName);
    const reason = `${inj.player.reason ?? ''} ${inj.player.type ?? ''}`.toLowerCase();
    const matchedPlayer = lineup.players.find((p) => namesMatchLoose(p.name, pName));
    const pos = matchedPlayer?.pos ?? '';

    if (pos === 'FW' || /striker|forward|winger|attack|penyerang/.test(reason)) {
      fwAbsent++;
    } else if (pos === 'GK' || pos === 'DF' || /keeper|kiper|defend|bek|back|hamstring|knee/.test(reason)) {
      dfOrGkAbsent++;
    } else if (pos === 'MF' || /midfield|gelandang|playmaker/.test(reason)) {
      mfAbsent++;
    } else {
      // Pemain absen tanpa posisi spesifik tetap berdampak pada kedalaman skuad
      if (dfOrGkAbsent <= fwAbsent) dfOrGkAbsent++;
      else fwAbsent++;
    }
  }

  // Hitung kekuatan serangan & pertahanan Pilar 1 (skala 40-96)
  const attackBase = 64 + fwCount * 5 + Math.min(4, mfCount) * 2.5;
  const defenseBase = 66 + Math.min(5, dfCount) * 3.5;

  const attackPenalty = fwAbsent * 8.5 + mfAbsent * 4.5;
  const defensePenalty = dfOrGkAbsent * 7.5;

  const attackPower = Math.round(clamp(attackBase - attackPenalty, 42, 95));
  const defenseRating = Math.round(clamp(defenseBase - defensePenalty, 42, 95));

  return {
    fwCount,
    mfCount,
    dfCount,
    fwAbsent,
    mfAbsent,
    dfOrGkAbsent,
    totalAbsent: teamInjuries.length,
    absentNames: absentNames.slice(0, 3),
    attackPower,
    defenseRating,
  };
}

function evaluateStandingsMotivation(
  standings: LeagueStandingRow[],
  teamId: number,
  teamName: string,
  rankHint?: number | null
) {
  const row =
    standings.find((r) => r.teamId === teamId) ??
    standings.find((r) => namesMatchLoose(r.teamName, teamName)) ??
    null;

  const rank = row?.rank ?? rankHint ?? null;
  const totalTeams = standings.length;
  const leaderPoints = standings[0]?.points ?? 0;

  if (!row || !rank || totalTeams === 0) {
    return {
      rank: rank ?? null,
      goalDiff: 0,
      urgencyBoost: 0,
      label: 'Kompetisi Aktif',
      note: `Peringkat liga ${rank ? `#${rank}` : 'kompetitif'} tanpa tekanan poin ekstrem.`,
    };
  }

  const goalDiff = row.goalsFor - row.goalsAgainst;
  const gapToLeader = Math.max(0, leaderPoints - row.points);

  if (rank === 1 || (gapToLeader <= 5 && rank <= 3)) {
    return {
      rank,
      goalDiff,
      urgencyBoost: 0.14,
      label: 'Perburuan Gelar Juara',
      note: `${teamName} (#${rank}, ${row.points} poin, SG ${goalDiff >= 0 ? `+${goalDiff}` : goalDiff}) memburu posisi puncak.`,
    };
  }
  if (row.zoneType === 'ucl' || row.zoneType === 'uel' || rank <= Math.ceil(totalTeams * 0.3)) {
    return {
      rank,
      goalDiff,
      urgencyBoost: 0.1,
      label: 'Target Zona Eropa (UCL/UEL)',
      note: `${teamName} (#${rank}, ${row.points} poin) menjaga posisi zona kompetisi Eropa.`,
    };
  }
  if (row.zoneType === 'relegation' || rank >= Math.max(12, totalTeams - 4)) {
    return {
      rank,
      goalDiff,
      urgencyBoost: 0.12,
      label: 'Darurat Zona Degradasi',
      note: `${teamName} (#${rank}, ${row.points} poin) butuh poin krusial untuk keluar dari zona degradasi.`,
    };
  }

  return {
    rank,
    goalDiff,
    urgencyBoost: 0.03,
    label: 'Papan Tengah Stabil',
    note: `${teamName} (#${rank}, ${row.points} poin, SG ${goalDiff >= 0 ? `+${goalDiff}` : goalDiff}) berada di papan tengah.`,
  };
}

/**
 * Mesin Analisis Matang 4-Faktor (Frontend JS):
 * - Pilar 1 (35%): Evaluasi Pemain Inti Serangan, Pertahanan & Absen/Cedera
 * - Pilar 2 (35%): Statistik Kinerja 5 Laga Terakhir (Split Kandang/Tandang) & H2H
 * - Pilar 3 (15%): Kecocokan Taktik, Formasi & Gaya Main Pelatih
 * - Pilar 4 (15%): Klasemen Nyata & Motivasi Pertandingan
 */
export function computeMatureMatchAnalysis(
  fixture: ApiFixtureItem,
  analysis: MatchAnalysisData
): MatureMatchAnalysis {
  const homeName = fixture.teams.home.name;
  const awayName = fixture.teams.away.name;
  const { homeSummary, awaySummary, homeLineup, awayLineup, injuries, h2hMatches, standings } =
    analysis;

  // ==============================================================
  // PILAR 1 (35%): PEMAIN INTI & DAMPAK ABSEN/CEDERA
  // ==============================================================
  const p1Home = evaluateTeamLineupAndAbsences(
    homeLineup,
    fixture.teams.home.id,
    homeName,
    injuries
  );
  const p1Away = evaluateTeamLineupAndAbsences(
    awayLineup,
    fixture.teams.away.id,
    awayName,
    injuries
  );

  const pilar1Notes: string[] = [];
  if (p1Home.fwAbsent > 0) {
    pilar1Notes.push(
      `Penyerang inti ${homeName} absen (${p1Home.absentNames.join(', ')}) — proyeksi gol kandang dikoreksi turun.`
    );
  } else if (p1Home.fwCount >= 2) {
    pilar1Notes.push(
      `Lini depan ${homeName} turun lengkap (${p1Home.fwCount} FW & ${p1Home.mfCount} MF) — daya gedor terjaga.`
    );
  }
  if (p1Home.dfOrGkAbsent > 0) {
    pilar1Notes.push(
      `Bek/kiper ${homeName} terdampak absen (${p1Home.dfOrGkAbsent} pemain) — potensi kebobolan & Over lawan naik.`
    );
  }

  if (p1Away.fwAbsent > 0) {
    pilar1Notes.push(
      `Lini serang ${awayName} berkurang (${p1Away.absentNames.join(', ')}) — ancaman gol tandang menurun.`
    );
  } else if (p1Away.fwCount >= 2) {
    pilar1Notes.push(
      `Penyerang & kreator utama ${awayName} tersedia di XI (${p1Away.fwCount} FW) — siap menekan lewat transisi.`
    );
  }
  if (p1Away.dfOrGkAbsent > 0) {
    pilar1Notes.push(
      `Pertahanan ${awayName} kehilangan pilar belakang/kiper — meningkatkan peluang ${homeName} mencetak gol.`
    );
  }

  if (pilar1Notes.length === 0) {
    pilar1Notes.push(
      `Skuad inti kedua tim relatif bugar tanpa absen krusial pada lini depan maupun pertahanan.`
    );
  }

  // ==============================================================
  // PILAR 2 (35%): STATISTIK 5 LAGA (SPLIT KANDANG/TANDANG) & H2H
  // ==============================================================
  const homeHomeMatches = homeSummary.matches.filter((m) => m.isHome);
  const awayAwayMatches = awaySummary.matches.filter((m) => !m.isHome);

  const homeSplitScored =
    homeHomeMatches.length > 0
      ? Number(
          (
            homeHomeMatches.reduce((a, m) => a + m.teamGoalsFt, 0) / homeHomeMatches.length
          ).toFixed(2)
        )
      : Number((homeSummary.avgFtScored * 1.08).toFixed(2));

  const homeSplitConceded =
    homeHomeMatches.length > 0
      ? Number(
          (
            homeHomeMatches.reduce((a, m) => a + m.oppGoalsFt, 0) / homeHomeMatches.length
          ).toFixed(2)
        )
      : Number((homeSummary.avgFtConceded * 0.94).toFixed(2));

  const awaySplitScored =
    awayAwayMatches.length > 0
      ? Number(
          (
            awayAwayMatches.reduce((a, m) => a + m.teamGoalsFt, 0) / awayAwayMatches.length
          ).toFixed(2)
        )
      : Number((awaySummary.avgFtScored * 0.94).toFixed(2));

  const awaySplitConceded =
    awayAwayMatches.length > 0
      ? Number(
          (
            awayAwayMatches.reduce((a, m) => a + m.oppGoalsFt, 0) / awayAwayMatches.length
          ).toFixed(2)
        )
      : Number((awaySummary.avgFtConceded * 1.07).toFixed(2));

  const combinedSample = [...homeSummary.matches, ...awaySummary.matches];
  const sampleCount = combinedSample.length;
  const htPercent =
    sampleCount > 0
      ? Math.round(
          (combinedSample.filter((m) => m.teamGoalsHt + m.oppGoalsHt > 0).length / sampleCount) *
            100
        )
      : Math.round(clamp(((homeSummary.avgHtTotal + awaySummary.avgHtTotal) / 2) * 58, 38, 86));

  const over15Percent =
    sampleCount > 0
      ? Math.round(
          (combinedSample.filter((m) => m.teamGoalsFt + m.oppGoalsFt >= 2).length / sampleCount) *
            100
        )
      : Math.round(clamp(((homeSummary.avgFtTotal + awaySummary.avgFtTotal) / 2) * 32, 52, 92));

  const over25Percent =
    sampleCount > 0
      ? Math.round(
          (combinedSample.filter((m) => m.teamGoalsFt + m.oppGoalsFt >= 3).length / sampleCount) *
            100
        )
      : Math.round(clamp(((homeSummary.avgFtTotal + awaySummary.avgFtTotal) / 2) * 21, 32, 82));

  const bttsPercent =
    sampleCount > 0
      ? Math.round(
          (combinedSample.filter((m) => m.teamGoalsFt > 0 && m.oppGoalsFt > 0).length /
            sampleCount) *
            100
        )
      : Math.round(clamp(Math.min(homeSummary.avgFtScored, awaySummary.avgFtScored) * 48, 34, 80));

  let h2hAvgGoals = 0;
  if (h2hMatches.length > 0) {
    h2hAvgGoals =
      h2hMatches.reduce((acc, m) => acc + (m.goals.home ?? 0) + (m.goals.away ?? 0), 0) /
      h2hMatches.length;
  }

  const baseHomeGoals =
    (homeSplitScored * 0.55 + homeSummary.avgFtScored * 0.45 + awaySplitConceded * 0.5 + awaySummary.avgFtConceded * 0.5) /
    2;
  const baseAwayGoals =
    (awaySplitScored * 0.55 + awaySummary.avgFtScored * 0.45 + homeSplitConceded * 0.5 + homeSummary.avgFtConceded * 0.5) /
    2;

  const pilar2Summary = `Split Kandang ${homeName} (${homeSplitScored}/${homeSplitConceded} gol) vs Tandang ${awayName} (${awaySplitScored}/${awaySplitConceded} gol); tren Over 2.5 ${over25Percent}% & BTTS ${bttsPercent}%${
    h2hMatches.length > 0 ? ` (H2H rata-rata ${h2hAvgGoals.toFixed(1)} gol)` : ''
  }.`;

  // ==============================================================
  // PILAR 3 (15%): TAKTIK, FORMASI & GAYA MAIN PELATIH
  // ==============================================================
  const homeForm = homeLineup.formation || '4-2-3-1';
  const awayForm = awayLineup.formation || '4-3-3';
  const homeStyle = classifyFormationStyle(homeForm);
  const awayStyle = classifyFormationStyle(awayForm);

  let tacticalGoalMultiplier = 1.0;
  let tacticalCornerDelta = 0;
  let tacticalTempoLabel = 'Tempo Taktis Berimbang';
  let tacticalSummary = `Formasi ${homeForm} (${homeLineup.coachName}) vs ${awayForm} (${awayLineup.coachName}) menghasilkan pertarungan lini tengah yang seimbang.`;

  if (homeStyle === 'offensive' && awayStyle === 'offensive') {
    tacticalGoalMultiplier = 1.12;
    tacticalCornerDelta = 0.8;
    tacticalTempoLabel = 'Duel Terbuka Tempo Tinggi';
    tacticalSummary = `Benturan formasi ofensif ${homeForm} (${homeLineup.coachName}) vs ${awayForm} (${awayLineup.coachName}) berpotensi menciptakan banyak transisi & peluang gol.`;
  } else if (
    (homeStyle === 'offensive' && awayStyle === 'low_block') ||
    (awayStyle === 'offensive' && homeStyle === 'low_block')
  ) {
    tacticalGoalMultiplier = 0.96;
    tacticalCornerDelta = 0.9;
    tacticalTempoLabel = 'Dominasi Bola vs Blok Rendah';
    tacticalSummary = `Formasi menyerang ${homeStyle === 'offensive' ? homeForm : awayForm} akan mengepung pertahanan blok rendah ${homeStyle === 'low_block' ? homeForm : awayForm}, memicu banyak tendangan sudut.`;
  } else if (homeStyle === 'low_block' && awayStyle === 'low_block') {
    tacticalGoalMultiplier = 0.88;
    tacticalCornerDelta = -0.5;
    tacticalTempoLabel = 'Taktik Disiplin Minim Ruang';
    tacticalSummary = `Kedua pelatih (${homeLineup.coachName} & ${awayLineup.coachName}) cenderung bermain rapat dengan struktur blok tengah-rendah.`;
  }

  // ==============================================================
  // PILAR 4 (15%): KLASEMEN NYATA & MOTIVASI PERTANDINGAN
  // ==============================================================
  const motHome = evaluateStandingsMotivation(
    standings,
    fixture.teams.home.id,
    homeName,
    analysis.homeRank
  );
  const motAway = evaluateStandingsMotivation(
    standings,
    fixture.teams.away.id,
    awayName,
    analysis.awayRank
  );

  const pilar4Summary = `${motHome.note} ${motAway.note}`;

  // ==============================================================
  // SINTESIS PROYEKSI AKHIR (35% + 35% + 15% + 15%)
  // ==============================================================
  const p1HomeAttackAdj = (p1Home.attackPower - 70) / 140 - p1Away.dfOrGkAbsent * -0.06;
  const p1AwayAttackAdj = (p1Away.attackPower - 70) / 140 - p1Home.dfOrGkAbsent * -0.06;

  const h2hAdj =
    h2hMatches.length > 0 ? clamp((h2hAvgGoals - (baseHomeGoals + baseAwayGoals)) * 0.12, -0.2, 0.25) : 0;

  const projectedHomeGoals = Number(
    clamp(
      (baseHomeGoals * 0.72 + (baseHomeGoals + p1HomeAttackAdj * 0.65) * 0.28) *
        tacticalGoalMultiplier +
        motHome.urgencyBoost * 0.6 +
        h2hAdj * 0.5,
      0.45,
      3.6
    ).toFixed(2)
  );

  const projectedAwayGoals = Number(
    clamp(
      (baseAwayGoals * 0.72 + (baseAwayGoals + p1AwayAttackAdj * 0.65) * 0.28) *
        tacticalGoalMultiplier +
        motAway.urgencyBoost * 0.55 +
        h2hAdj * 0.5,
      0.38,
      3.4
    ).toFixed(2)
  );

  // Hitung distribusi probabilitas Poisson 0..5 gol
  let pHomeWin = 0;
  let pDraw = 0;
  let pAwayWin = 0;
  let pOver15 = 0;
  let pOver25 = 0;
  let pBothZero = 0;

  for (let h = 0; h <= 5; h++) {
    for (let a = 0; a <= 5; a++) {
      const prob = poissonProb(projectedHomeGoals, h) * poissonProb(projectedAwayGoals, a);
      if (h > a) pHomeWin += prob;
      else if (h === a) pDraw += prob;
      else pAwayWin += prob;
      if (h + a >= 2) pOver15 += prob;
      if (h + a >= 3) pOver25 += prob;
      if (h === 0 && a === 0) pBothZero += prob;
    }
  }

  const totalP = Math.max(0.01, pHomeWin + pDraw + pAwayWin);
  const homeWinProb = Math.round((pHomeWin / totalP) * 100);
  const drawProb = Math.round((pDraw / totalP) * 100);
  const awayWinProb = Math.max(5, 100 - homeWinProb - drawProb);

  const pBttsCalc =
    (1 - Math.exp(-projectedHomeGoals)) * (1 - Math.exp(-projectedAwayGoals));

  const over15Prob = Math.round(clamp((pOver15 * 0.65 + (over15Percent / 100) * 0.35) * 100, 40, 94));
  const over25Prob = Math.round(clamp((pOver25 * 0.65 + (over25Percent / 100) * 0.35) * 100, 26, 88));
  const bttsProb = Math.round(clamp((pBttsCalc * 0.65 + (bttsPercent / 100) * 0.35) * 100, 28, 86));
  const htGoalProb = Math.round(
    clamp(((1 - pBothZero * 1.35) * 0.55 + (htPercent / 100) * 0.45) * 100, 42, 89)
  );

  const projectedCorners = Number(
    clamp(
      (homeSummary.avgCornersTotal + awaySummary.avgCornersTotal) / 2 + tacticalCornerDelta,
      7.4,
      14.5
    ).toFixed(1)
  );

  const urgencyCardBoost =
    motHome.urgencyBoost >= 0.12 || motAway.urgencyBoost >= 0.12 ? 0.35 : 0;
  const projectedCards = Number(
    clamp(
      (homeSummary.avgCardsTotal + awaySummary.avgCardsTotal) / 2 + urgencyCardBoost,
      3.1,
      6.8
    ).toFixed(1)
  );

  return {
    projectedHomeGoals,
    projectedAwayGoals,
    projectedCorners,
    projectedCards,
    homeWinProb,
    drawProb,
    awayWinProb,
    over15Prob,
    over25Prob,
    bttsProb,
    htGoalProb,
    homeAttackPower: p1Home.attackPower,
    awayAttackPower: p1Away.attackPower,
    homeDefenseRating: p1Home.defenseRating,
    awayDefenseRating: p1Away.defenseRating,
    tacticalTempoLabel,
    tacticalSummary,
    homeMotivationLabel: motHome.label,
    awayMotivationLabel: motAway.label,
    pilar1Notes,
    pilar2Summary,
    pilar3Summary: tacticalSummary,
    pilar4Summary,
    homeSplitScored,
    homeSplitConceded,
    awaySplitScored,
    awaySplitConceded,
    htPercent,
    over15Percent,
    over25Percent,
    bttsPercent,
  };
}
