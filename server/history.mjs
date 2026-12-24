const api = 'https://v3.football.api-sports.io/';
const ttl = 12 * 60 * 60 * 1000;

export class ServiceError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function cacheResults(loader) {
  const cache = new Map();
  return (path, params) => {
    const key = path + '?' + new URLSearchParams(params);
    const now = Date.now();
    const saved = cache.get(key);
    if (saved?.until > now) return saved.result;
    if (cache.size >= 1000) cache.delete(cache.keys().next().value);
    const result = loader(path, params).catch(error => {
      if (cache.get(key)?.result === result) cache.delete(key);
      throw error;
    });
    cache.set(key, { result, until: now + ttl });
    return result;
  };
}

const add = (totals, metric, value) => {
  if (!Number.isFinite(value)) return;
  totals[metric] = (totals[metric] ?? 0) + value;
};

function rollup(groups) {
  const totals = {};
  const counts = {};
  const rows = new Map();
  for (const { name, metrics } of groups) {
    const row = rows.get(name) ?? {};
    for (const [metric, value] of Object.entries(metrics)) {
      if (!Number.isFinite(value)) continue;
      add(totals, metric, value);
      add(row, metric, value);
      add(counts, metric, 1);
    }
    rows.set(name, row);
  }
  return {
    totals,
    rows: [...rows.entries()].map(([name, totals]) => ({ name, totals })).sort((a, b) => (b.totals.played ?? 0) - (a.totals.played ?? 0)),
    metricCoverage: Object.fromEntries(Object.entries(counts).map(([key, rows]) => [key, { rows, total: groups.length }])),
  };
}

export function summarizePlayer(payloads) {
  const rows = new Map();
  for (const [season, payload] of payloads) {
    for (const entry of payload) {
      for (const stat of entry.statistics ?? []) {
        const key = [season, stat.team?.id, stat.league?.id].join('/');
        if (!stat.team?.id || !stat.league?.id) continue;
        rows.set(key, { name: stat.team.name, metrics: {
          played: stat.games?.appearences, goals: stat.goals?.total, assists: stat.goals?.assists,
          yellow: stat.cards?.yellow, red: Number.isFinite(stat.cards?.red) ? stat.cards.red + (stat.cards.yellowred ?? 0) : undefined,
        } });
      }
    }
  }
  return rollup([...rows.values()]);
}

export function summarizeTeam(payloads, id) {
  const fixtures = new Map();
  for (const entry of payloads.flat()) {
    if (!entry.fixture?.id || !['FT', 'AET', 'PEN'].includes(entry.fixture.status?.short)) continue;
    const home = entry.teams?.home?.id === id;
    if (!home && entry.teams?.away?.id !== id) continue;
    const goals = entry.goals?.[home ? 'home' : 'away'];
    const conceded = entry.goals?.[home ? 'away' : 'home'];
    if (!Number.isFinite(goals) || !Number.isFinite(conceded)) continue;
    fixtures.set(entry.fixture.id, { name: entry.league?.name ?? 'Competición sin nombre', metrics: {
      played: 1, goals, conceded, wins: Number(goals > conceded), draws: Number(goals === conceded), losses: Number(goals < conceded),
    } });
  }
  return rollup([...fixtures.values()]);
}

export function createHistoryService(token, request = fetch) {
  const load = cacheResults(async (path, params) => {
    if (!token) throw new ServiceError(503, 'Configurá API_FOOTBALL_KEY en .env.local para consultar el historial externo.');
    const url = new URL(path, api);
    url.search = new URLSearchParams(params);
    let response;
    try {
      response = await request(url, { headers: { 'x-apisports-key': token }, signal: AbortSignal.timeout(12000) });
    } catch {
      throw new ServiceError(502, 'No se pudo conectar con API-Football.');
    }
    if (!response.ok) throw new ServiceError(502, 'API-Football rechazó la consulta (' + response.status + ').');
    const data = await response.json();
    if (Object.keys(data.errors ?? {}).length) throw new ServiceError(502, 'API-Football limita esta consulta. Revisá la clave, los años habilitados y el cupo del plan.');
    return { rows: data.response ?? [], pages: data.paging?.total ?? 1 };
  });

  async function search(kind, query) {
    const tokens = query.trim().normalize('NFD').replace(/\p{Diacritic}/gu, '').split(/\s+/);
    const term = kind === 'player' ? [...tokens].reverse().find(word => word.length >= 4) ?? '' : tokens.join(' ');
    if (term.length < (kind === 'player' ? 4 : 3) || term.length > 90) throw new ServiceError(400, 'Ingresá un apellido o equipo más específico.');
    const { rows } = await load(kind === 'player' ? 'players/profiles' : 'teams', { search: term });
    const options = kind === 'player'
      ? rows.map(({ player }) => ({ id: String(player.id), name: [player.firstname, player.lastname].filter(Boolean).join(' ') || player.name, detail: [player.nationality, player.birth?.date].filter(Boolean).join(' · ') }))
      : rows.map(({ team }) => ({ id: String(team.id), name: team.name, detail: [team.country, team.national ? 'Selección' : 'Club'].filter(Boolean).join(' · ') }));
    const normalize = value => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
    return options.sort((a, b) => Number(normalize(b.name).includes(normalize(query))) - Number(normalize(a.name).includes(normalize(query)))).slice(0, 40);
  }

  async function details(kind, id) {
    const player = kind === 'player';
    const profile = await load(player ? 'players/profiles' : 'teams', player ? { player: id } : { id });
    const identity = player ? profile.rows[0]?.player : profile.rows[0]?.team;
    if (!identity) throw new ServiceError(404, 'La entidad no figura en el proveedor.');
    const { rows } = await load(player ? 'players/seasons' : 'teams/seasons', player ? { player: id } : { team: id });
    const seasons = [...new Set(rows.filter(Number.isInteger))].sort((a, b) => a - b);
    const payloads = [];
    let failures = 0;
    for (let index = 0; index < seasons.length; index += 4) {
      const batch = await Promise.allSettled(seasons.slice(index, index + 4).map(async season => {
        const endpoint = player ? 'players' : 'fixtures';
        const params = player ? { id, season } : { team: id, season, status: 'FT-AET-PEN' };
        const first = await load(endpoint, params);
        const pages = [...first.rows];
        for (let page = 2; page <= first.pages; page++) pages.push(...(await load(endpoint, { ...params, page })).rows);
        return [season, pages];
      }));
      for (const result of batch) {
        if (result.status === 'fulfilled') payloads.push(result.value);
        else failures++;
      }
    }
    if (seasons.length && !payloads.length) throw new ServiceError(502, 'El proveedor no habilitó ninguna de las temporadas anunciadas para esta entidad.');
    const aggregate = player ? summarizePlayer(payloads) : summarizeTeam(payloads.map(([, list]) => list), Number(id));
    return {
      name: player ? [identity.firstname, identity.lastname].filter(Boolean).join(' ') || identity.name : identity.name,
      kind, source: 'API-Football', sourceUrl: 'https://www.api-football.com/coverage',
      coverage: seasons.length
        ? `${payloads.length} de ${seasons.length} temporadas anunciadas consultadas (${seasons[0]}–${seasons.at(-1)}).${failures ? ' Algunas consultas no estuvieron disponibles.' : ''} Totales de las competiciones con datos en el proveedor.`
        : 'El proveedor no registra temporadas con estadísticas para esta entidad.',
      ...aggregate,
    };
  }
  return { search, details };
}
