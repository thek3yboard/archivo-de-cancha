import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';

const base = 'https://raw.githubusercontent.com/hudl/open-data/master/data/';
const translation = new Map(Object.entries({
  Argentina: ['Argentina', '🇦🇷'], France: ['Francia', '🇫🇷'], Brazil: ['Brasil', '🇧🇷'],
  Germany: ['Alemania', '🇩🇪'], 'West Germany': ['Alemania Federal', '🇩🇪'],
  Italy: ['Italia', '🇮🇹'], Spain: ['España', '🇪🇸'], Portugal: ['Portugal', '🇵🇹'],
  Netherlands: ['Países Bajos', '🇳🇱'], Croatia: ['Croacia', '🇭🇷'], Morocco: ['Marruecos', '🇲🇦'],
  England: ['Inglaterra', '🏴'], Belgium: ['Bélgica', '🇧🇪'], Japan: ['Japón', '🇯🇵'],
  'South Korea': ['Corea del Sur', '🇰🇷'], 'Korea Republic': ['Corea del Sur', '🇰🇷'],
  'Saudi Arabia': ['Arabia Saudita', '🇸🇦'], Mexico: ['México', '🇲🇽'], Poland: ['Polonia', '🇵🇱'],
  Australia: ['Australia', '🇦🇺'], Denmark: ['Dinamarca', '🇩🇰'], Tunisia: ['Túnez', '🇹🇳'],
  Qatar: ['Catar', '🇶🇦'], Ecuador: ['Ecuador', '🇪🇨'], Senegal: ['Senegal', '🇸🇳'],
  Wales: ['Gales', '🏴'], Iran: ['Irán', '🇮🇷'], 'United States': ['Estados Unidos', '🇺🇸'],
  USA: ['Estados Unidos', '🇺🇸'], Canada: ['Canadá', '🇨🇦'], Switzerland: ['Suiza', '🇨🇭'],
  Cameroon: ['Camerún', '🇨🇲'], Serbia: ['Serbia', '🇷🇸'], Ghana: ['Ghana', '🇬🇭'],
  Uruguay: ['Uruguay', '🇺🇾'], Colombia: ['Colombia', '🇨🇴'], Chile: ['Chile', '🇨🇱'],
  Peru: ['Perú', '🇵🇪'], Paraguay: ['Paraguay', '🇵🇾'], Bolivia: ['Bolivia', '🇧🇴'],
  Venezuela: ['Venezuela', '🇻🇪'], Panama: ['Panamá', '🇵🇦'], Jamaica: ['Jamaica', '🇯🇲'],
  'Costa Rica': ['Costa Rica', '🇨🇷'], Sweden: ['Suecia', '🇸🇪'], Russia: ['Rusia', '🇷🇺'],
  Nigeria: ['Nigeria', '🇳🇬'], Iceland: ['Islandia', '🇮🇸'], Egypt: ['Egipto', '🇪🇬'],
  'Northern Ireland': ['Irlanda del Norte', '🇬🇧'], 'Soviet Union': ['Unión Soviética', ''],
  'Republic of Ireland': ['Irlanda', '🇮🇪'], Scotland: ['Escocia', '🏴'],
  Barcelona: ['FC Barcelona', '🇪🇸'],
  'Boca Juniors': ['Boca Juniors', '🇦🇷'], 'River Plate': ['River Plate', '🇦🇷'],
  'Argentinos Juniors': ['Argentinos Juniors', '🇦🇷'], 'Racing Club': ['Racing Club', '🇦🇷'],
}));
const stages = {
  'Group Stage': 'Grupos', 'Round of 16': 'Octavos', 'Quarter-finals': 'Cuartos',
  'Semi-finals': 'Semifinal', Final: 'Final', '3rd Place Final': 'Tercer puesto',
};
const outcomes = {
  Goal: 'Gol', Saved: 'Atajado', 'Saved To Post': 'Atajado al palo', 'Saved Off Target': 'Atajado fuera',
  Blocked: 'Bloqueado', Off_T: 'Desviado', 'Wayward': 'Desviado', Post: 'Al palo',
};
const shotTypes = { 'Open Play': 'Jugada', 'Free Kick': 'Tiro libre', Penalty: 'Penal', Corner: 'Córner' };
const eventTypes = new Set(['Shot', 'Own Goal For', 'Foul Committed', 'Bad Behaviour', 'Substitution']);
const packs = [
  { id: 43, season: '2022', competition: 'Copa del Mundo', country: 'Catar' },
  { id: 43, season: '2018', competition: 'Copa del Mundo', country: 'Rusia' },
  { id: 43, season: '1990', competition: 'Copa del Mundo', country: 'Italia' },
  { id: 43, season: '1986', competition: 'Copa del Mundo', country: 'México' },
  { id: 223, season: '2024', competition: 'Copa América', country: 'Estados Unidos' },
  { id: 81, season: '1981', competition: 'Primera División', country: 'Argentina', club: true },
  { id: 81, season: '1997/1998', competition: 'Primera División', country: 'Argentina', club: true },
];

async function json(file) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await fetch(base + file, { signal: AbortSignal.timeout(20000) });
    if (response.ok) return response.json();
    if (response.status < 429 || attempt === 2) throw new Error(file + ' ' + response.status);
    await new Promise(resolve => setTimeout(resolve, 500 * (attempt + 1)));
  }
}

function clock(timestamp) {
  const [hours, minutes, seconds] = timestamp.split(':').map(Number);
  return hours * 3600 + minutes * 60 + seconds;
}

function team(record, events, lineups, defaultFlag = '') {
  const [name, flag] = translation.get(record.home_team_name ?? record.away_team_name) ?? [record.home_team_name ?? record.away_team_name, defaultFlag];
  const teamId = record.home_team_id ?? record.away_team_id;
  const starting = events.find(event => event.type.name === 'Starting XI' && event.team.id === teamId)?.tactics;
  const roster = lineups.find(item => item.team_id === teamId)?.lineup ?? [];
  const starters = starting?.lineup ?? [];
  const ids = new Set(starters.map(player => player.player.id));
  return {
    name, flag, coach: record.managers?.[0]?.nickname ?? record.managers?.[0]?.name,
    formation: starting?.formation,
    players: [
      ...starters.map(player => ({ name: roster.find(p => p.player_id === player.player.id)?.player_nickname ?? player.player.name, number: player.jersey_number, position: player.position.id })),
      ...roster.filter(player => !ids.has(player.player_id)).map(player => ({ name: player.player_nickname ?? player.player_name, number: player.jersey_number })),
    ],
  };
}

function processEvents(events, homeId, lineups) {
  const names = new Map(lineups.flatMap(team => team.lineup.map(player => [player.player_id, player.player_nickname ?? player.player_name])));
  const shortName = player => names.get(player?.id) ?? player?.name ?? '';
  const byId = new Map(events.map(event => [event.id, event]));
  return events.filter(event => eventTypes.has(event.type.name)).flatMap(event => {
    const shot = event.shot;
    const card = event.foul_committed?.card?.name ?? event.bad_behaviour?.card?.name;
    const ownGoal = event.type.name === 'Own Goal For';
    const substitution = event.substitution;
    if (!shot && !card && !ownGoal && !substitution) return [];
    const type = shot ? (shot.outcome.name === 'Goal' ? 'goal' : 'shot') : ownGoal ? 'goal'
      : substitution ? 'substitution' : card === 'Yellow Card' ? 'yellow' : 'red';
    return [{
      id: String(event.index), side: event.team.id === homeId ? 'home' : 'away', type,
      player: shortName(event.player) || (ownGoal ? 'Gol en propia' : 'Sin identificar'),
      minute: event.minute, second: event.second, period: event.period, time: Math.round(clock(event.timestamp) * 10) / 10,
      outcome: shot ? outcomes[shot.outcome.name] ?? shot.outcome.name : undefined,
      detail: shot ? (event.period === 5 ? 'Tanda' : shotTypes[shot.type.name] ?? shot.type.name)
        : ownGoal ? 'Gol en propia' : substitution ? shortName(substitution.replacement) : card === 'Second Yellow' ? 'Doble amarilla' : undefined,
      assist: shot?.key_pass_id && shot.outcome.name === 'Goal' ? shortName(byId.get(shot.key_pass_id)?.player) : undefined,
      location: shot ? event.location?.slice(0, 2) : undefined,
      end: shot?.end_location?.slice(0, 2),
      xg: shot?.statsbomb_xg === undefined ? undefined : Math.round(shot.statsbomb_xg * 1000) / 1000,
    }];
  });
}

function stats(events, homeId) {
  const result = {};
  for (const group of ['match', '1', '2', '3', '4']) {
    const selected = events.filter(event => event.period !== 5 && (group === 'match' || String(event.period) === group));
    if (!selected.length) continue;
    const statsFor = team => {
      const actions = selected.filter(event => event.team.id === team);
      const shots = actions.filter(event => event.shot);
      const passes = actions.filter(event => event.pass);
      const cards = actions.map(event => event.foul_committed?.card?.name ?? event.bad_behaviour?.card?.name);
      return [
        shots.length, shots.filter(event => ['Goal', 'Saved', 'Saved To Post'].includes(event.shot.outcome.name)).length,
        shots.filter(event => ['Off_T', 'Wayward', 'Post', 'Saved Off Target'].includes(event.shot.outcome.name)).length,
        shots.filter(event => event.shot.outcome.name === 'Blocked').length,
        Math.round(shots.reduce((total, event) => total + (event.shot.statsbomb_xg ?? 0), 0) * 100) / 100,
        passes.length, passes.length ? Math.round(100 * passes.filter(event => !event.pass.outcome).length / passes.length) : 0,
        passes.filter(event => event.pass.type?.name === 'Corner').length,
        actions.filter(event => event.type.name === 'Foul Committed').length,
        actions.filter(event => event.type.name === 'Offside' || event.pass?.outcome?.name === 'Pass Offside').length,
        cards.filter(card => card === 'Yellow Card' || card === 'Second Yellow').length,
        cards.filter(card => card === 'Red Card' || card === 'Second Yellow').length,
      ];
    };
    const home = statsFor(homeId);
    const away = statsFor(selected.find(event => event.team && event.team.id !== homeId)?.team.id);
    const labels = ['Tiros totales', 'Tiros a puerta', 'Tiros desviados', 'Tiros bloqueados', 'Goles esperados (xG)',
      'Pases', 'Precisión de pase', 'Córners', 'Faltas', 'Fueras de juego', 'Amarillas', 'Rojas'];
    result[group] = labels.map((label, index) => ({
      label, home: home[index], away: away[index], format: index === 4 ? 'decimal' : index === 6 ? 'percent' : undefined,
    }));
  }
  return result;
}

const competitions = await json('competitions.json');
const onlyArgentina = process.argv.includes('--argentina');
const onlyExpansion = process.argv.includes('--expand');
const hostCountries = { 1958: 'Suecia', 1962: 'Chile', 1970: 'México', 1974: 'Alemania Federal' };
const expansion = competitions.flatMap(edition => {
  const id = edition.competition_id;
  const season = edition.season_name;
  if (id === 11 && /^20/.test(season)) return [{ id, season, competition: 'La Liga', country: 'España', club: true, flag: '🇪🇸' }];
  if (id === 16) return [{ id, season, competition: 'Liga de Campeones', club: true, format: 'Copa' }];
  if (id === 43 && hostCountries[season]) return [{ id, season, competition: 'Copa del Mundo', country: hostCountries[season] }];
  return [];
});
const selected = onlyArgentina ? packs.filter(pack => pack.club) : onlyExpansion ? expansion : [...packs, ...expansion];
const output = 'public/data/matches.json';
const previous = onlyArgentina || onlyExpansion ? JSON.parse(await readFile(output, 'utf8')) : [];
const imported = new Set(previous.map(match => match.id));
const listings = await Promise.all(selected.map(async pack => {
  const edition = competitions.find(item => item.competition_id === pack.id && item.season_name === pack.season);
  if (!edition) throw new Error('Edición ausente: ' + pack.season);
  const matches = await json(`matches/${pack.id}/${edition.season_id}.json`);
  return matches.map(match => ({ match, pack }));
}));
const jobs = listings.flat().filter(({ match }) => !onlyExpansion || !imported.has(String(match.match_id)));
console.log(jobs.length + ' partidos por importar.');
const matches = new Array(jobs.length);
let next = 0;
let completed = 0;
await Promise.all(Array.from({ length: 8 }, async () => {
  while (next < jobs.length) {
    const index = next++;
    const { match, pack } = jobs[index];
    const id = match.match_id;
    const [events, lineups] = await Promise.all([json(`events/${id}.json`), json(`lineups/${id}.json`)]);
    matches[index] = {
      id: String(id), date: match.match_date, season: pack.season.replace('/', '-'), competition: pack.competition,
      stage: stages[match.competition_stage.name] ?? match.competition_stage.name,
      venue: match.stadium?.name, country: pack.country, referee: match.referee?.name,
      scope: pack.club ? 'Clubes' : 'Selecciones', category: 'Absoluta', format: pack.format ?? (pack.club ? 'Liga' : 'Torneo'),
      division: pack.club && !pack.format ? 'Primera' : undefined,
      home: team(match.home_team, events, lineups, pack.flag ?? (pack.country === 'Argentina' ? '🇦🇷' : '')),
      away: team(match.away_team, events, lineups, pack.flag ?? (pack.country === 'Argentina' ? '🇦🇷' : '')),
      score: [match.home_score, match.away_score], events: processEvents(events, match.home_team.home_team_id, lineups),
      stats: stats(events, match.home_team.home_team_id), source: 'statsbomb',
    };
    if (++completed % 50 === 0) console.log(completed + ' de ' + jobs.length + ' fichas listas.');
  }
}));
await mkdir('public/data', { recursive: true });
const merged = [...new Map([...previous, ...matches].map(match => [match.id, match])).values()];
await writeFile(output + '.tmp', JSON.stringify(merged) + '\n');
await rename(output + '.tmp', output);
console.log(`${matches.length} partidos importados; ${merged.length} con eventos en el catálogo.`);
