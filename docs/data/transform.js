// Trims ESPN responses (up to several MB) down to what the interface shows.
const num = (v) => (v === undefined || v === null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));

const team = (t = {}) => ({
  id: t.id,
  abbr: t.abbreviation,
  name: t.displayName,
  short: t.shortDisplayName || t.name || t.displayName,
  color: t.color,
  alt: t.alternateColor,
});

const status = (s = {}, timeValid = true) => ({
  state: s.type?.state, // pre | in | post
  name: s.type?.name,
  detail: s.type?.shortDetail,
  period: s.period ?? null,
  clock: s.displayClock ?? null,
  timeValid,
});

const playerRef = (a = {}) => ({
  id: a.id,
  name: a.displayName,
  short: a.shortName || a.displayName,
  pos: a.position?.abbreviation,
  jersey: a.jersey,
});

const recordOf = (records, ...types) => records?.find((r) => types.includes(r.type) || types.includes(r.name))?.summary;

const injury = (i) => ({
  player: playerRef(i.athlete),
  status: i.status,
  part: i.details?.type,
  side: i.details?.side,
  returnDate: i.details?.returnDate,
  date: i.date,
  comment: i.shortComment,
});

export function scoreboard(j) {
  return {
    date: j.day?.date,
    season: j.leagues?.[0]?.season?.displayName,
    games: (j.events || []).map((e) => {
      const c = e.competitions[0];
      const side = (homeAway) => {
        const t = c.competitors.find((x) => x.homeAway === homeAway);
        return {
          ...team(t.team),
          score: num(t.score),
          winner: !!t.winner,
          record: recordOf(t.records, 'total', 'overall'),
          leaders: (t.leaders || []).filter((l) => /^(points|rebounds|assists)/.test(l.name)).map((l) => ({
            stat: l.name.replace('PerGame', ''),
            value: l.leaders?.[0]?.displayValue,
            player: playerRef(l.leaders?.[0]?.athlete),
          })),
        };
      };
      return {
        id: e.id,
        date: e.date,
        seasonType: e.season?.type,
        note: c.notes?.[0]?.headline,
        venue: c.venue?.fullName,
        status: status(e.status, c.timeValid !== false),
        home: side('home'),
        away: side('away'),
      };
    }),
  };
}

export function standings(j) {
  const rows = [];
  for (const conf of j.children || []) {
    const divisions = conf.children || [{ name: '', standings: conf.standings }];
    for (const div of divisions) {
      for (const e of div.standings?.entries || []) {
        const by = Object.fromEntries(e.stats.map((s) => [s.type, s]));
        const d = (k) => by[k]?.displayValue ?? null;
        const v = (k) => by[k]?.value ?? null;
        rows.push({
          team: team(e.team),
          conf: conf.abbreviation,
          div: div.name,
          seed: v('playoffseed'),
          w: v('wins'),
          l: v('losses'),
          pct: v('winpercent'),
          home: d('home'),
          road: d('road'),
          vsConf: d('vsconf'),
          vsDiv: d('vsdiv'),
          l10: d('lasttengames'),
          streak: d('streak'),
          pf: v('avgpointsfor'),
          pa: v('avgpointsagainst'),
          diff: v('differential'),
        });
      }
    }
  }
  return {
    season: j.children?.[0]?.children?.[0]?.standings?.season ?? j.season?.year,
    seasons: (j.seasons || []).map((s) => {
      const type = (id) => s.types?.find((x) => x.id === id);
      return { year: s.year, label: s.displayName, playIn: type('5')?.startDate, playoffs: type('3')?.startDate, end: type('3')?.endDate };
    }),
    rows,
  };
}

/** Matches column names (at the response root) with the values of each row. */
function flatStats(defs, categories, splitId) {
  const out = {};
  for (const c of categories || []) {
    if (splitId !== undefined && c.splitId !== splitId) continue;
    const names = defs.find((d) => d.name === c.name && d.names)?.names || [];
    names.forEach((n, i) => {
      out[n] ??= num(c.values?.[i]);
    });
  }
  return out;
}

const PLAYER_KEYS = ['gamesPlayed', 'avgMinutes', 'avgPoints', 'avgRebounds', 'avgAssists', 'avgSteals', 'avgBlocks',
  'avgTurnovers', 'avgFouls', 'fieldGoalPct', 'threePointFieldGoalPct', 'freeThrowPct', 'avgThreePointFieldGoalsMade',
  'doubleDouble', 'tripleDouble', 'points'];

export function players(j) {
  return {
    season: j.requestedSeason?.year,
    seasonLabel: j.requestedSeason?.displayName,
    type: j.requestedSeason?.type?.type,
    page: j.pagination?.page ?? 1,
    pages: j.pagination?.pages ?? 1,
    count: j.pagination?.count ?? 0,
    rows: (j.athletes || []).map(({ athlete: a, categories }) => {
      const s = flatStats(j.categories, categories);
      return {
        player: playerRef(a),
        team: { id: a.teamId, abbr: a.teamShortName },
        stats: Object.fromEntries(PLAYER_KEYS.map((k) => [k, s[k] ?? null])),
      };
    }),
  };
}

const TEAM_KEYS = ['gamesPlayed', 'avgPoints', 'avgRebounds', 'avgAssists', 'avgSteals', 'avgBlocks', 'avgTurnovers',
  'fieldGoalPct', 'threePointFieldGoalPct', 'freeThrowPct', 'avgThreePointFieldGoalsMade', 'avgOffensiveRebounds'];

export function teamStats(j) {
  return {
    season: j.requestedSeason?.year,
    rows: (j.teams || []).map(({ team: t, categories }) => {
      const own = flatStats(j.categories, categories, '0');
      const opp = flatStats(j.categories, categories, '900');
      return {
        team: team(t),
        stats: {
          ...Object.fromEntries(TEAM_KEYS.map((k) => [k, own[k] ?? null])),
          oppPoints: opp.avgPoints ?? null,
          diff: own.avgPoints != null && opp.avgPoints != null ? own.avgPoints - opp.avgPoints : null,
        },
      };
    }),
  };
}

export function game(j) {
  const c = j.header.competitions[0];
  const side = (homeAway) => {
    const t = c.competitors.find((x) => x.homeAway === homeAway);
    const id = t.team.id;
    const box = j.boxscore?.players?.find((p) => p.team.id === id)?.statistics?.[0];
    const stats = j.boxscore?.teams?.find((p) => p.team.id === id)?.statistics || [];
    return {
      ...team(t.team),
      score: num(t.score),
      winner: !!t.winner,
      record: recordOf(t.record, 'total'),
      periods: (t.linescores || []).map((l) => l.displayValue),
      stats: Object.fromEntries(stats.map((s) => [s.name, s.displayValue])),
      box: box && {
        names: box.names,
        totals: box.totals,
        players: box.athletes.map((a) => ({
          player: playerRef(a.athlete),
          starter: a.starter,
          dnp: a.didNotPlay || !a.stats?.length,
          reason: a.reason,
          stats: a.stats,
        })),
      },
      leaders: (j.leaders?.find((l) => l.team.id === id)?.leaders || []).filter((l) => l.leaders?.length).map((l) => ({
        stat: l.name.replace('PerGame', ''),
        value: l.leaders[0].displayValue,
        summary: l.leaders[0].summary,
        player: playerRef(l.leaders[0].athlete),
      })),
      injuries: (j.injuries?.find((x) => x.team.id === id)?.injuries || []).map(injury),
    };
  };
  const plays = (j.plays || []).map((p) => ({
    id: p.id,
    q: p.period?.number,
    clock: p.clock?.displayValue,
    text: p.text,
    team: p.team?.id,
    a: p.awayScore,
    h: p.homeScore,
    scoring: !!p.scoringPlay,
    by: p.scoringPlay ? p.participants?.[0]?.athlete?.id : undefined,
  }));
  const at = new Map(plays.map((p, i) => [p.id, i]));
  return {
    id: j.header.id,
    date: c.date,
    seasonType: j.header.season?.type,
    note: j.header.gameNote,
    status: status({ ...c.status, period: c.status.period ?? c.competitors[0].linescores?.length }, c.timeValid !== false),
    venue: j.gameInfo?.venue?.fullName,
    city: j.gameInfo?.venue?.address?.city,
    attendance: j.gameInfo?.attendance || null,
    officials: (j.gameInfo?.officials || []).map((o) => o.displayName),
    home: side('home'),
    away: side('away'),
    plays,
    // Home team win probability, keyed by play index.
    winProb: (j.winprobability || []).filter((w) => at.has(w.playId)).map((w) => [at.get(w.playId), w.homeWinPercentage]),
    series: (j.seasonseries?.[0]?.events || []).map((e) => ({
      id: e.id,
      date: e.date,
      state: e.statusType?.state,
      teams: (e.competitors || []).map((x) => ({ ...team(x.team), score: num(x.score), winner: !!x.winner, homeAway: x.homeAway })),
    })),
  };
}

export function roster(j) {
  return {
    team: { ...team(j.team), record: j.team.recordSummary, standing: j.team.standingSummary },
    coach: j.coach?.[0] ? `${j.coach[0].firstName} ${j.coach[0].lastName}` : null,
    players: (j.athletes || []).map((a) => ({
      ...playerRef(a),
      age: a.age ?? null,
      height: a.height ?? null, // inches
      weight: a.weight ?? null, // pounds
      exp: a.experience?.years ?? null,
      college: a.college?.name ?? null,
      country: a.birthPlace?.country ?? null,
      injury: a.injuries?.[0]?.status ?? null,
    })),
  };
}

export function schedule(j) {
  return (j.events || []).map((e) => {
    const c = e.competitions[0];
    const side = (ha) => {
      const t = c.competitors.find((x) => x.homeAway === ha);
      return { ...team(t.team), score: num(t.score?.value ?? t.score), winner: !!t.winner };
    };
    return { id: e.id, date: e.date, status: status(c.status, c.timeValid !== false), home: side('home'), away: side('away') };
  });
}

export function injuries(j) {
  return (j.injuries || []).map((t) => ({
    team: { id: t.id, name: t.displayName, abbr: t.injuries?.[0]?.athlete?.team?.abbreviation },
    // The "playercard" link is the only source of the player id here.
    list: (t.injuries || []).map((i) => {
      const row = injury(i);
      row.player.id ??= i.athlete?.links?.map((l) => l.href?.match(/\/id\/(\d+)/)?.[1]).find(Boolean);
      return row;
    }),
  }));
}

export function news(j) {
  return (j.articles || []).filter((a) => a.links?.web?.href).map((a) => ({
    title: a.headline,
    text: a.description,
    date: a.published,
    image: a.images?.[0]?.url,
    url: a.links.web.href,
  }));
}

export function search(j) {
  return (j.items || []).filter((i) => i.league === 'nba').map((i) => ({
    ...playerRef(i),
    team: i.teamRelationships?.[0]?.core && team(i.teamRelationships[0].core),
  }));
}

export function athlete({ athlete: a }) {
  return {
    ...playerRef(a),
    first: a.firstName,
    last: a.lastName,
    team: a.team ? team(a.team) : null,
    age: a.age ?? null,
    height: a.displayHeight ?? null,
    weight: a.displayWeight ?? null,
    birthPlace: a.displayBirthPlace ?? null,
    debut: a.debutYear ?? null,
    draft: a.displayDraft ?? null,
    injury: a.injuries?.[0] ? { status: a.injuries[0].status, comment: a.injuries[0].shortComment } : null,
    summary: (a.statsSummary?.statistics || []).map((s) => ({ name: s.name, value: s.displayValue, rank: s.rank ?? null })),
  };
}

export function athleteStats(j) {
  const avg = (j.categories || []).find((c) => c.name === 'averages');
  if (!avg) return { names: [], seasons: [], career: [] };
  const abbr = Object.fromEntries(Object.values(j.teams || {}).map((t) => [t.id, t.abbreviation]));
  return {
    names: avg.names,
    seasons: avg.statistics.map((s) => ({ season: s.season.displayName, team: { id: s.teamId, abbr: abbr[s.teamId] }, stats: s.stats })),
    career: avg.totals || [],
  };
}

export function athleteLog(j) {
  const games = [];
  for (const st of j.seasonTypes || []) {
    for (const cat of st.categories || []) {
      if (cat.type !== 'event') continue;
      for (const row of cat.events || []) {
        const e = j.events?.[row.eventId];
        if (!e) continue;
        games.push({
          id: row.eventId,
          date: e.gameDate,
          type: /pre/i.test(st.displayName) ? 1 : /post|play/i.test(st.displayName) ? 3 : 2,
          home: e.homeTeamId === e.team?.id,
          opp: { id: e.opponent?.id, abbr: e.opponent?.abbreviation, name: e.opponent?.displayName },
          result: e.gameResult,
          us: num(e.homeTeamId === e.team?.id ? e.homeTeamScore : e.awayTeamScore),
          them: num(e.homeTeamId === e.team?.id ? e.awayTeamScore : e.homeTeamScore),
          stats: row.stats,
        });
      }
    }
  }
  games.sort((a, b) => b.date.localeCompare(a.date));
  return { names: j.names || [], games };
}

/** MVP award odds, turned into chances that add up to 1 (bookmakers' margin removed). */
export function mvpRace(j) {
  const market = (j.items || []).find((i) => /\bMVP\b/.test(i.name) && /regular season/i.test(i.name));
  const books = market?.futures?.find((f) => f.books?.length)?.books || [];
  const list = books.map((b) => {
    const odds = Number(b.value);
    return {
      id: b.athlete?.$ref?.match(/\/athletes\/(\d+)/)?.[1],
      raw: odds < 0 ? -odds / (100 - odds) : 100 / (odds + 100),
    };
  }).filter((x) => x.id && x.raw > 0 && x.raw < 1).sort((a, b) => b.raw - a.raw);
  const total = list.reduce((sum, x) => sum + x.raw, 0);
  return list.map((x) => ({ id: x.id, chance: x.raw / total, rank: list.findIndex((y) => y.raw === x.raw) + 1 }));
}

/** Play-in (type 5) and playoff (type 3) games of one month of the calendar. */
export function postseason(j) {
  return (j.events || []).filter((e) => e.season?.type === 3 || e.season?.type === 5).map((e) => {
    const c = e.competitions[0];
    const side = (homeAway) => {
      const x = c.competitors.find((t) => t.homeAway === homeAway);
      return { id: x.team.id, score: num(x.score), winner: !!x.winner };
    };
    return {
      id: e.id, date: e.date, type: e.season.type, round: c.type?.abbreviation, note: c.notes?.[0]?.headline || '',
      state: e.status.type.state, timeValid: c.timeValid !== false, home: side('home'), away: side('away'),
    };
  });
}
