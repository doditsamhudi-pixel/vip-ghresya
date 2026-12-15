export type TabMenu = 'today' | 'tomorrow' | 'live' | 'bojal';

export interface QuotaInfo {
  remaining: number | null;
  limit: number | null;
  updatedAt: number;
}

export interface ApiStatisticItem {
  type: string;
  value: number | string | null;
}

export interface ApiTeamStatistics {
  team: {
    id: number;
    name: string;
    logo?: string;
  };
  statistics: ApiStatisticItem[];
}

export interface ApiEventItem {
  time: {
    elapsed: number;
    extra?: number | null;
  };
  team: {
    id: number;
    name: string;
    logo?: string;
  };
  player?: {
    id?: number | null;
    name?: string | null;
  };
  type: string;
  detail: string;
}

export interface ApiFixtureItem {
  fixture: {
    id: number;
    referee?: string | null;
    timezone: string;
    date: string;
    timestamp: number;
    status: {
      long: string;
      short: string;
      elapsed: number | null;
      extra?: number | null;
    };
  };
  league: {
    id: number;
    name: string;
    country: string;
    logo?: string;
    flag?: string | null;
    season?: number;
    round?: string;
  };
  teams: {
    home: {
      id: number;
      name: string;
      logo?: string;
      winner?: boolean | null;
    };
    away: {
      id: number;
      name: string;
      logo?: string;
      winner?: boolean | null;
    };
  };
  goals: {
    home: number | null;
    away: number | null;
  };
  score: {
    halftime: {
      home: number | null;
      away: number | null;
    };
    fulltime: {
      home: number | null;
      away: number | null;
    };
  };
  events?: ApiEventItem[];
  statistics?: ApiTeamStatistics[];
  fallbackMeta?: {
    source: 'espn' | 'thesportsdb' | 'openligadb';
    espnLeagueSlug?: string;
    espnEventId?: string;
    espnHomeTeamId?: string;
    espnAwayTeamId?: string;
  };
}

export interface ApiInjuryItem {
  player: {
    id: number;
    name: string;
    photo?: string;
    type?: string;
    reason?: string;
    flag?: string | null;
    nationality?: string | null;
  };
  team: {
    id: number;
    name: string;
    logo?: string;
  };
  fixture?: {
    id: number;
  };
}

export interface ApiLineupPlayerEntry {
  player: {
    id: number;
    name: string;
    number: number | null;
    pos: string | null;
  };
}

export interface ApiFixtureLineup {
  team: {
    id: number;
    name: string;
    logo?: string;
  };
  coach?: {
    id?: number | null;
    name?: string | null;
    photo?: string | null;
  };
  formation?: string | null;
  startXI?: ApiLineupPlayerEntry[];
  substitutes?: ApiLineupPlayerEntry[];
}

export interface ApiSquadPlayer {
  id: number;
  name: string;
  age?: number | null;
  number: number | null;
  position: string | null;
  photo?: string | null;
}

export interface ApiTeamSquadResponse {
  team: {
    id: number;
    name: string;
    logo?: string;
  };
  players: ApiSquadPlayer[];
}

export interface LineupPlayerItem {
  id: number;
  name: string;
  number: number | null;
  pos: string;
  flag?: string | null;
  nationality?: string | null;
  photo?: string | null;
  fallbackPhoto?: string | null;
}

export interface TeamLineupColumn {
  teamId: number;
  teamName: string;
  isOfficial: boolean;
  formation?: string | null;
  coachName: string;
  players: LineupPlayerItem[];
  substitutes?: LineupPlayerItem[];
}

export interface LeagueStandingRow {
  rank: number;
  teamId: number;
  teamName: string;
  teamLogo?: string;
  played: number;
  win: number;
  draw: number;
  lose: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
  zoneLabel?: string;
  zoneType: 'ucl' | 'uel' | 'relegation' | 'none';
}

export interface ApiStandingRow {
  rank: number;
  team: {
    id: number;
    name: string;
  };
  points: number;
  all: {
    played: number;
    win: number;
    draw: number;
    lose: number;
    goals: {
      for: number;
      against: number;
    };
  };
}

export interface ApiTeamSeasonStats {
  fixtures?: {
    played?: { total?: number | null };
  };
  goals?: {
    for?: {
      average?: { total?: string | null };
      minute?: Record<string, { total?: number | null }>;
    };
    against?: {
      average?: { total?: string | null };
      minute?: Record<string, { total?: number | null }>;
    };
  };
  cards?: {
    yellow?: Record<string, { total?: number | null }>;
    red?: Record<string, { total?: number | null }>;
  };
}

export interface TeamLast5Match {
  fixtureId: number;
  date: string;
  opponentName: string;
  opponentLogo?: string;
  teamLogo?: string;
  isHome: boolean;
  teamGoalsFt: number;
  oppGoalsFt: number;
  teamGoalsHt: number;
  oppGoalsHt: number;
  teamCorners: number | null;
  totalCorners: number | null;
  teamCards: number | null;
  totalCards: number | null;
  result: 'W' | 'D' | 'L';
}

export interface TeamLast5Summary {
  teamId: number;
  teamName: string;
  matchesCount: number;
  dataSource: 'history' | 'team_stats' | 'standings' | 'football_data' | 'estimated';
  statsNote?: string;
  avgHtScored: number;
  avgHtConceded: number;
  avgHtTotal: number;
  avgFtScored: number;
  avgFtConceded: number;
  avgFtTotal: number;
  avgCornersFor: number;
  avgCornersTotal: number;
  avgCardsFor: number;
  avgCardsTotal: number;
  cornersEstimated?: boolean;
  cardsEstimated?: boolean;
  standingsInfo?: {
    rank: number;
    played: number;
    points: number;
  };
  matches: TeamLast5Match[];
}

export interface MatchAnalysisData {
  fixtureId: number;
  homeSummary: TeamLast5Summary;
  awaySummary: TeamLast5Summary;
  homeLineup: TeamLineupColumn;
  awayLineup: TeamLineupColumn;
  injuries: ApiInjuryItem[];
  h2hMatches: ApiFixtureItem[];
  standings: LeagueStandingRow[];
  homeRank?: number | null;
  awayRank?: number | null;
  liveFixture?: ApiFixtureItem;
  matchStatistics?: ApiTeamStatistics[];
  matchEvents?: ApiEventItem[];
  fetchedAt: number;
}

export interface DynamicMarketOption {
  market: string;
  category: string;
  reason: string;
  confidence: 'Tinggi' | 'Menengah';
}

export interface DynamicPredictionSet {
  primary: DynamicMarketOption;
  alternatives: DynamicMarketOption[];
}

export interface MatureMatchAnalysis {
  projectedHomeGoals: number;
  projectedAwayGoals: number;
  projectedCorners: number;
  projectedCards: number;
  homeWinProb: number;
  drawProb: number;
  awayWinProb: number;
  over15Prob: number;
  over25Prob: number;
  bttsProb: number;
  htGoalProb: number;
  homeAttackPower: number;
  awayAttackPower: number;
  homeDefenseRating: number;
  awayDefenseRating: number;
  tacticalTempoLabel: string;
  tacticalSummary: string;
  homeMotivationLabel: string;
  awayMotivationLabel: string;
  pilar1Notes: string[];
  pilar2Summary: string;
  pilar3Summary: string;
  pilar4Summary: string;
  homeSplitScored: number;
  homeSplitConceded: number;
  awaySplitScored: number;
  awaySplitConceded: number;
  htPercent: number;
  over15Percent: number;
  over25Percent: number;
  bttsPercent: number;
}

export type BojalBetTier = 'BIG_BET' | 'MID_BET' | 'NONE';

export interface BojalAssessment {
  tier: BojalBetTier;
  tierLabel: string | null;
  isLatePhaseClosed: boolean;
  intensityScore: number;
  level: 'TINGGI' | 'SEDANG' | 'RENDAH';
  signalLabel: string;
  recommendation: string | null;
  reason: string;
  totalShotsOnTarget: number;
  totalShots: number;
  totalCorners: number;
  totalFouls: number;
  totalDangerousAttacks: number | null;
  totalCards: number;
  hasDetailedStats: boolean;
}

export interface BillPickItem {
  fixtureId: number;
  homeTeam: string;
  awayTeam: string;
  leagueName: string;
  kickoffLabel: string;
  isLive: boolean;
  scoreLabel?: string;
  pickLabel: string;
  addedAt: number;
}

export type BojalMarketKind =
  | 'ht_goals'
  | 'total_goals_ft'
  | 'home_goals'
  | 'away_goals'
  | 'next_goal_home'
  | 'next_goal_away'
  | 'total_corners'
  | 'home_corners'
  | 'away_corners'
  | 'total_cards';

export interface BojalActiveSignal {
  id: string;
  fixtureId: number;
  homeTeam: string;
  awayTeam: string;
  leagueName: string;
  market: string;
  tier: 'BIG_BET' | 'MID_BET';
  marketKind: BojalMarketKind;
  targetLine: number;
  signalMinute: number;
  initialHomeGoals: number;
  initialAwayGoals: number;
  initialCorners: number;
  initialCards: number;
  createdAt: number;
  espnLeagueSlug?: string;
  espnEventId?: string;
}

export interface BojalSignalHistoryItem {
  id: string;
  fixtureId: number;
  homeTeam: string;
  awayTeam: string;
  leagueName: string;
  market: string;
  tier: 'BIG_BET' | 'MID_BET';
  outcome: 'WIN' | 'LOSE';
  finalScore: string;
  signalMinute: number;
  resolvedMinute: number | string;
  failReason?: string;
  resolvedAt: number;
}
