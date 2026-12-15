import type { ApiFixtureItem, MatchAnalysisData } from '../types/football';
import { buildTeamLast5Summary } from '../utils/analysis';
import { getUtcDateString } from '../utils/dateJakarta';

function makeIsoAtJakarta(dayOffset: number, hour: number, minute: number): string {
  const dateStr = getUtcDateString(dayOffset);
  const h = String(hour).padStart(2, '0');
  const m = String(minute).padStart(2, '0');
  return `${dateStr}T${h}:${m}:00+07:00`;
}

export function getPreviewFixtures(tab: 'today' | 'tomorrow' | 'live' | 'bojal'): ApiFixtureItem[] {
  const liveGames: ApiFixtureItem[] = [
    {
      fixture: {
        id: 90101,
        timezone: 'Asia/Jakarta',
        date: makeIsoAtJakarta(0, 20, 0),
        timestamp: Math.floor(Date.now() / 1000) - 4100,
        status: { long: 'Second Half', short: '2H', elapsed: 68 },
      },
      league: { id: 39, name: 'Premier League', country: 'England' },
      teams: {
        home: { id: 42, name: 'Arsenal' },
        away: { id: 49, name: 'Chelsea' },
      },
      goals: { home: 1, away: 1 },
      score: { halftime: { home: 1, away: 0 }, fulltime: { home: null, away: null } },
      events: [
        { time: { elapsed: 24 }, team: { id: 42, name: 'Arsenal' }, type: 'Goal', detail: 'Normal Goal' },
        { time: { elapsed: 51 }, team: { id: 49, name: 'Chelsea' }, type: 'Goal', detail: 'Normal Goal' },
        { time: { elapsed: 62 }, team: { id: 49, name: 'Chelsea' }, type: 'Card', detail: 'Yellow Card' },
      ],
      statistics: [
        {
          team: { id: 42, name: 'Arsenal' },
          statistics: [
            { type: 'Shots on Goal', value: 6 },
            { type: 'Total Shots', value: 14 },
            { type: 'Corner Kicks', value: 7 },
            { type: 'Fouls', value: 9 },
            { type: 'Ball Possession', value: '64%' },
            { type: 'Dangerous Attacks', value: 58 },
            { type: 'Yellow Cards', value: 1 },
            { type: 'Red Cards', value: 0 },
          ],
        },
        {
          team: { id: 49, name: 'Chelsea' },
          statistics: [
            { type: 'Shots on Goal', value: 3 },
            { type: 'Total Shots', value: 8 },
            { type: 'Corner Kicks', value: 4 },
            { type: 'Fouls', value: 11 },
            { type: 'Ball Possession', value: '36%' },
            { type: 'Dangerous Attacks', value: 35 },
            { type: 'Yellow Cards', value: 2 },
            { type: 'Red Cards', value: 0 },
          ],
        },
      ],
    },
    {
      fixture: {
        id: 90102,
        timezone: 'Asia/Jakarta',
        date: makeIsoAtJakarta(0, 20, 15),
        timestamp: Math.floor(Date.now() / 1000) - 3100,
        status: { long: 'Second Half', short: '2H', elapsed: 54 },
      },
      league: { id: 135, name: 'Serie A', country: 'Italy' },
      teams: {
        home: { id: 505, name: 'Inter' },
        away: { id: 489, name: 'AC Milan' },
      },
      goals: { home: 2, away: 1 },
      score: { halftime: { home: 1, away: 1 }, fulltime: { home: null, away: null } },
      events: [
        { time: { elapsed: 19 }, team: { id: 505, name: 'Inter' }, type: 'Goal', detail: 'Normal Goal' },
        { time: { elapsed: 38 }, team: { id: 489, name: 'AC Milan' }, type: 'Goal', detail: 'Normal Goal' },
        { time: { elapsed: 49 }, team: { id: 505, name: 'Inter' }, type: 'Goal', detail: 'Normal Goal' },
      ],
      statistics: [
        {
          team: { id: 505, name: 'Inter' },
          statistics: [
            { type: 'Shots on Goal', value: 4 },
            { type: 'Total Shots', value: 10 },
            { type: 'Corner Kicks', value: 5 },
            { type: 'Fouls', value: 10 },
            { type: 'Ball Possession', value: '52%' },
            { type: 'Yellow Cards', value: 2 },
            { type: 'Red Cards', value: 0 },
          ],
        },
        {
          team: { id: 489, name: 'AC Milan' },
          statistics: [
            { type: 'Shots on Goal', value: 3 },
            { type: 'Total Shots', value: 7 },
            { type: 'Corner Kicks', value: 3 },
            { type: 'Fouls', value: 9 },
            { type: 'Ball Possession', value: '48%' },
            { type: 'Yellow Cards', value: 1 },
            { type: 'Red Cards', value: 0 },
          ],
        },
      ],
    },
    {
      fixture: {
        id: 90103,
        timezone: 'Asia/Jakarta',
        date: makeIsoAtJakarta(0, 20, 30),
        timestamp: Math.floor(Date.now() / 1000) - 1900,
        status: { long: 'First Half', short: '1H', elapsed: 31 },
      },
      league: { id: 78, name: 'Bundesliga', country: 'Germany' },
      teams: {
        home: { id: 157, name: 'Bayern Munich' },
        away: { id: 165, name: 'Borussia Dortmund' },
      },
      goals: { home: 0, away: 0 },
      score: { halftime: { home: null, away: null }, fulltime: { home: null, away: null } },
      statistics: [
        {
          team: { id: 157, name: 'Bayern Munich' },
          statistics: [
            { type: 'Shots on Goal', value: 3 },
            { type: 'Total Shots', value: 8 },
            { type: 'Corner Kicks', value: 5 },
            { type: 'Fouls', value: 5 },
            { type: 'Ball Possession', value: '62%' },
            { type: 'Yellow Cards', value: 0 },
            { type: 'Red Cards', value: 0 },
          ],
        },
        {
          team: { id: 165, name: 'Borussia Dortmund' },
          statistics: [
            { type: 'Shots on Goal', value: 1 },
            { type: 'Total Shots', value: 3 },
            { type: 'Corner Kicks', value: 1 },
            { type: 'Fouls', value: 6 },
            { type: 'Ball Possession', value: '38%' },
            { type: 'Yellow Cards', value: 1 },
            { type: 'Red Cards', value: 0 },
          ],
        },
      ],
    },
    {
      fixture: {
        id: 90104,
        timezone: 'Asia/Jakarta',
        date: makeIsoAtJakarta(0, 19, 15),
        timestamp: Math.floor(Date.now() / 1000) - 5100,
        status: { long: 'Second Half', short: '2H', elapsed: 84 },
      },
      league: { id: 61, name: 'Ligue 1', country: 'France' },
      teams: {
        home: { id: 85, name: 'Paris Saint Germain' },
        away: { id: 81, name: 'Marseille' },
      },
      goals: { home: 2, away: 2 },
      score: { halftime: { home: 1, away: 1 }, fulltime: { home: null, away: null } },
      statistics: [
        {
          team: { id: 85, name: 'Paris Saint Germain' },
          statistics: [
            { type: 'Shots on Goal', value: 6 },
            { type: 'Total Shots', value: 13 },
            { type: 'Corner Kicks', value: 6 },
            { type: 'Fouls', value: 8 },
            { type: 'Ball Possession', value: '59%' },
            { type: 'Yellow Cards', value: 1 },
            { type: 'Red Cards', value: 0 },
          ],
        },
        {
          team: { id: 81, name: 'Marseille' },
          statistics: [
            { type: 'Shots on Goal', value: 4 },
            { type: 'Total Shots', value: 9 },
            { type: 'Corner Kicks', value: 4 },
            { type: 'Fouls', value: 11 },
            { type: 'Ball Possession', value: '41%' },
            { type: 'Yellow Cards', value: 2 },
            { type: 'Red Cards', value: 0 },
          ],
        },
      ],
    },
  ];

  const todaySchedule: ApiFixtureItem[] = [
    {
      fixture: {
        id: 90299,
        timezone: 'Asia/Jakarta',
        date: makeIsoAtJakarta(0, 19, 0),
        timestamp: Math.floor(Date.now() / 1000) + 3600,
        status: { long: 'Not Started', short: 'NS', elapsed: null },
      },
      league: { id: 274, name: 'Liga 1', country: 'Indonesia' },
      teams: {
        home: { id: 2101, name: 'Persib Bandung' },
        away: { id: 2102, name: 'Persija Jakarta' },
      },
      goals: { home: null, away: null },
      score: { halftime: { home: null, away: null }, fulltime: { home: null, away: null } },
    },
    ...liveGames,
    {
      fixture: {
        id: 90201,
        timezone: 'Asia/Jakarta',
        date: makeIsoAtJakarta(0, 22, 30),
        timestamp: Math.floor(Date.now() / 1000) + 7200,
        status: { long: 'Not Started', short: 'NS', elapsed: null },
      },
      league: { id: 140, name: 'La Liga', country: 'Spain' },
      teams: {
        home: { id: 541, name: 'Real Madrid' },
        away: { id: 529, name: 'Barcelona' },
      },
      goals: { home: null, away: null },
      score: { halftime: { home: null, away: null }, fulltime: { home: null, away: null } },
    },
  ];

  const tomorrowSchedule: ApiFixtureItem[] = [
    {
      fixture: {
        id: 90301,
        timezone: 'Asia/Jakarta',
        date: makeIsoAtJakarta(1, 19, 30),
        timestamp: Math.floor(Date.now() / 1000) + 86400,
        status: { long: 'Not Started', short: 'NS', elapsed: null },
      },
      league: { id: 39, name: 'Premier League', country: 'England' },
      teams: {
        home: { id: 40, name: 'Liverpool' },
        away: { id: 50, name: 'Manchester City' },
      },
      goals: { home: null, away: null },
      score: { halftime: { home: null, away: null }, fulltime: { home: null, away: null } },
    },
    {
      fixture: {
        id: 90302,
        timezone: 'Asia/Jakarta',
        date: makeIsoAtJakarta(1, 21, 0),
        timestamp: Math.floor(Date.now() / 1000) + 91800,
        status: { long: 'Not Started', short: 'NS', elapsed: null },
      },
      league: { id: 274, name: 'Liga 1', country: 'Indonesia' },
      teams: {
        home: { id: 2101, name: 'Persib Bandung' },
        away: { id: 2102, name: 'Persija Jakarta' },
      },
      goals: { home: null, away: null },
      score: { halftime: { home: null, away: null }, fulltime: { home: null, away: null } },
    },
  ];

  if (tab === 'tomorrow') return tomorrowSchedule;
  if (tab === 'live' || tab === 'bojal') return liveGames;
  return todaySchedule;
}

export function getPreviewAnalysis(fixture: ApiFixtureItem): MatchAnalysisData {
  const makeHistory = (teamId: number, teamName: string, oppBase: string[]): ApiFixtureItem[] =>
    oppBase.map((opp, idx) => {
      const isHome = idx % 2 === 0;
      const gFor = ((idx + teamId) % 3) + 1;
      const gOpp = (idx + 1) % 2;
      const htFor = Math.min(gFor, 1);
      const htOpp = idx === 1 ? 1 : 0;
      const homeId = isHome ? teamId : 9900 + idx;
      const awayId = isHome ? 9900 + idx : teamId;

      return {
        fixture: {
          id: 80000 + teamId + idx,
          timezone: 'Asia/Jakarta',
          date: makeIsoAtJakarta(-(idx + 3) * 4, 21, 0),
          timestamp: Math.floor(Date.now() / 1000) - (idx + 1) * 345600,
          status: { long: 'Match Finished', short: 'FT', elapsed: 90 },
        },
        league: fixture.league,
        teams: {
          home: { id: homeId, name: isHome ? teamName : opp },
          away: { id: awayId, name: isHome ? opp : teamName },
        },
        goals: { home: isHome ? gFor : gOpp, away: isHome ? gOpp : gFor },
        score: {
          halftime: { home: isHome ? htFor : htOpp, away: isHome ? htOpp : htFor },
          fulltime: { home: isHome ? gFor : gOpp, away: isHome ? gOpp : gFor },
        },
        statistics: [
          {
            team: { id: homeId, name: isHome ? teamName : opp },
            statistics: [
              { type: 'Corner Kicks', value: 5 + (idx % 3) },
              { type: 'Yellow Cards', value: 2 },
              { type: 'Red Cards', value: 0 },
            ],
          },
          {
            team: { id: awayId, name: isHome ? opp : teamName },
            statistics: [
              { type: 'Corner Kicks', value: 3 + ((idx + 1) % 3) },
              { type: 'Yellow Cards', value: 2 + (idx % 2) },
              { type: 'Red Cards', value: idx === 4 ? 1 : 0 },
            ],
          },
        ],
      };
    });

  const homeHistory = makeHistory(fixture.teams.home.id, fixture.teams.home.name, [
    'Tottenham',
    'Newcastle',
    'Aston Villa',
    'Brighton',
    'West Ham',
  ]);
  const awayHistory = makeHistory(fixture.teams.away.id, fixture.teams.away.name, [
    'Fulham',
    'Brentford',
    'Wolves',
    'Everton',
    'Crystal Palace',
  ]);

  const sampleSquad = (teamId: number, teamName: string, isHome: boolean) => ({
    teamId,
    teamName,
    isOfficial: true,
    formation: isHome ? '4-3-3' : '4-2-3-1',
    coachName: isHome ? 'Mikel Arteta' : 'Enzo Maresca',
    players: [
      { id: 1, name: isHome ? 'D. Raya' : 'R. Sanchez', number: 1, pos: 'GK', nationality: 'Spain' },
      { id: 2, name: isHome ? 'B. White' : 'M. Gusto', number: 4, pos: 'DF', nationality: isHome ? 'England' : 'France' },
      { id: 3, name: isHome ? 'W. Saliba' : 'W. Fofana', number: 2, pos: 'DF', nationality: 'France' },
      { id: 4, name: isHome ? 'Gabriel' : 'L. Colwill', number: 6, pos: 'DF', nationality: isHome ? 'Brazil' : 'England' },
      { id: 5, name: isHome ? 'J. Timber' : 'M. Cucurella', number: 12, pos: 'DF', nationality: isHome ? 'Netherlands' : 'Spain' },
      { id: 6, name: isHome ? 'T. Partey' : 'M. Caicedo', number: 5, pos: 'MF', nationality: isHome ? 'Ghana' : 'Ecuador' },
      { id: 7, name: isHome ? 'D. Rice' : 'E. Fernandez', number: 41, pos: 'MF', nationality: isHome ? 'England' : 'Argentina' },
      { id: 8, name: isHome ? 'M. Odegaard' : 'C. Palmer', number: 8, pos: 'MF', nationality: isHome ? 'Norway' : 'England' },
      { id: 9, name: isHome ? 'B. Saka' : 'N. Madueke', number: 7, pos: 'FW', nationality: 'England' },
      { id: 10, name: isHome ? 'K. Havertz' : 'N. Jackson', number: 29, pos: 'FW', nationality: isHome ? 'Germany' : 'Senegal' },
      { id: 11, name: isHome ? 'G. Martinelli' : 'P. Neto', number: 11, pos: 'FW', nationality: isHome ? 'Brazil' : 'Portugal' },
    ],
    substitutes: [
      { id: 12, name: isHome ? 'Neto' : 'F. Jorgensen', number: 32, pos: 'GK', nationality: isHome ? 'Brazil' : 'Denmark' },
      { id: 13, name: isHome ? 'J. Kiwior' : 'B. Badiashile', number: 15, pos: 'DF', nationality: isHome ? 'Poland' : 'France' },
      { id: 14, name: isHome ? 'Jorginho' : 'R. Lavia', number: 20, pos: 'MF', nationality: isHome ? 'Italy' : 'Belgium' },
      { id: 15, name: isHome ? 'L. Trossard' : 'C. Nkunku', number: 19, pos: 'FW', nationality: isHome ? 'Belgium' : 'France' },
      { id: 16, name: isHome ? 'G. Jesus' : 'J. Felix', number: 9, pos: 'FW', nationality: isHome ? 'Brazil' : 'Portugal' },
    ],
  });

  const h2hMatches = makeHistory(fixture.teams.home.id, fixture.teams.home.name, [
    fixture.teams.away.name,
    fixture.teams.away.name,
    fixture.teams.away.name,
  ]).slice(0, 3);

  const standings = [
    { rank: 1, teamId: 40, teamName: 'Liverpool', played: 15, win: 11, draw: 3, lose: 1, goalsFor: 31, goalsAgainst: 13, points: 36, zoneType: 'ucl' as const, zoneLabel: 'Liga Champions' },
    { rank: 2, teamId: fixture.teams.home.id, teamName: fixture.teams.home.name, played: 15, win: 10, draw: 3, lose: 2, goalsFor: 29, goalsAgainst: 14, points: 33, zoneType: 'ucl' as const, zoneLabel: 'Liga Champions' },
    { rank: 3, teamId: fixture.teams.away.id, teamName: fixture.teams.away.name, played: 15, win: 9, draw: 4, lose: 2, goalsFor: 32, goalsAgainst: 17, points: 31, zoneType: 'ucl' as const, zoneLabel: 'Liga Champions' },
    { rank: 4, teamId: 50, teamName: 'Manchester City', played: 15, win: 8, draw: 3, lose: 4, goalsFor: 27, goalsAgainst: 20, points: 27, zoneType: 'ucl' as const, zoneLabel: 'Liga Champions' },
    { rank: 5, teamId: 66, teamName: 'Aston Villa', played: 15, win: 7, draw: 4, lose: 4, goalsFor: 23, goalsAgainst: 21, points: 25, zoneType: 'uel' as const, zoneLabel: 'Liga Europa' },
    { rank: 18, teamId: 39, teamName: 'Wolves', played: 15, win: 2, draw: 3, lose: 10, goalsFor: 18, goalsAgainst: 36, points: 9, zoneType: 'relegation' as const, zoneLabel: 'Degradasi' },
  ];

  return {
    fixtureId: fixture.fixture.id,
    homeSummary: buildTeamLast5Summary(
      fixture.teams.home.id,
      fixture.teams.home.name,
      homeHistory
    ),
    awaySummary: buildTeamLast5Summary(
      fixture.teams.away.id,
      fixture.teams.away.name,
      awayHistory
    ),
    homeLineup: sampleSquad(fixture.teams.home.id, fixture.teams.home.name, true),
    awayLineup: sampleSquad(fixture.teams.away.id, fixture.teams.away.name, false),
    liveFixture: fixture.statistics ? fixture : undefined,
    h2hMatches,
    standings,
    homeRank: 2,
    awayRank: 3,
    injuries: [
      {
        player: { id: 911, name: 'R. James', type: 'Cedera', reason: 'Cedera Hamstring', nationality: 'England' },
        team: { id: fixture.teams.away.id, name: fixture.teams.away.name },
      },
      {
        player: { id: 912, name: 'T. Tomiyasu', type: 'Cedera', reason: 'Cedera Lutut', nationality: 'Japan' },
        team: { id: fixture.teams.home.id, name: fixture.teams.home.name },
      },
    ],
    fetchedAt: Date.now(),
  };
}
