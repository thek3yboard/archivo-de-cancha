import type { Match, Side } from '../types';
import { goals, normalize, outcomeFor, playerSide, shots, textContains } from './matches';

export const emptyFilters = {
  query: '', scope: '', category: '', format: '', country: '', division: '', competition: '',
  season: '', from: '', to: '', stage: '', team: '', opponent: '', directional: '',
  total: '', totalOp: '', result: '', scorer: '', assist: '', goalType: '', goalCount: '', goalOp: '',
  shotPlayer: '', shotOutcome: '', shotCount: '', shotOp: '', player: '', playerTeam: '', playerRival: '',
  teammate: '', teammate2: '', playerCoach: '', playerResult: '', coach: '', coachTeam: '',
  referee: '', venue: '', hasVideo: '', hasVideoTimestamps: '',
};
export type Filters = typeof emptyFilters;
export type FilterKey = keyof Filters;
export type SortMode = 'featured' | 'recent' | 'oldest' | 'goals';
export const filterLabels: Record<FilterKey, string> = {
  query: 'Búsqueda', scope: 'Ámbito', category: 'Categoría', format: 'Tipo', country: 'Sede', division: 'División',
  competition: 'Competición', season: 'Edición', from: 'Desde', to: 'Hasta', stage: 'Fase', team: 'Equipo',
  opponent: 'Rival', directional: 'Orden de localía', total: 'Goles totales', totalOp: 'Comparación de goles',
  result: 'Resultado', scorer: 'Goleador', assist: 'Asistente', goalType: 'Tipo de gol', goalCount: 'Goles filtrados',
  goalOp: 'Comparación de goleador', shotPlayer: 'Tirador', shotOutcome: 'Remate', shotCount: 'Cantidad de tiros',
  shotOp: 'Comparación de tiros', player: 'Jugador', playerTeam: 'Equipo del jugador', playerRival: 'Rival del jugador',
  teammate: 'Compañero', teammate2: 'Otro compañero', playerCoach: 'Entrenador del jugador', playerResult: 'Resultado del jugador',
  coach: 'Entrenador', coachTeam: 'Equipo del entrenador', referee: 'Árbitro', venue: 'Estadio', hasVideo: 'Grabación vinculada',
  hasVideoTimestamps: 'Video con saltos a jugadas',
};

function compare(value: string, observed: number | undefined, op: string) {
  if (value === '') return true;
  if (observed === undefined) return false;
  if (op === 'gte') return observed >= Number(value);
  if (op === 'lte') return observed <= Number(value);
  return observed === Number(value);
}

export const splitTerms = (value: string) => value.split('|').map(term => term.trim()).filter(Boolean);
const matchesTeam = (name: string, value: string) => !value || textContains(name, value);

export function matchesFilters(match: Match, filters: Filters, hasVideo: boolean) {
  const { home, away, date, score } = match;
  if (filters.query.trim()) {
    const text = [home.name, away.name, match.competition, match.season, match.stage, match.venue, match.referee,
      ...home.players.map(player => player.name), ...away.players.map(player => player.name)];
    if (normalize(filters.query).split(/\s+/).some(term => !text.some(item => textContains(item, term)))) return false;
  }
  for (const key of ['scope', 'category', 'format', 'country', 'division', 'season', 'stage'] as const) {
    if (filters[key] && normalize(match[key] ?? (key === 'division' ? 'Sin división' : '')) !== normalize(filters[key])) return false;
  }
  if (filters.competition && !splitTerms(filters.competition).some(term => textContains(match.competition, term))) return false;
  if (filters.from && (!date || date < filters.from)) return false;
  if (filters.to && (!date || date > filters.to)) return false;
  if (filters.hasVideo && !hasVideo) return false;
  if (!textContains(match.referee, filters.referee) || !textContains(match.venue, filters.venue)) return false;

  const homeFirst = matchesTeam(home.name, filters.team) && matchesTeam(away.name, filters.opponent);
  const awayFirst = !filters.directional && matchesTeam(away.name, filters.team) && matchesTeam(home.name, filters.opponent);
  if (!homeFirst && !awayFirst) return false;
  if (!compare(filters.total, score ? score[0] + score[1] : undefined, filters.totalOp)) return false;
  if (filters.result && !((homeFirst && outcomeFor(match, 'home') === filters.result) ||
    (awayFirst && (filters.team || filters.opponent) && outcomeFor(match, 'away') === filters.result))) return false;

  if (filters.scorer || filters.assist || filters.goalType || filters.goalCount) {
    const count = goals(match).filter(event => textContains(event.player, filters.scorer) &&
      textContains(event.assist, filters.assist) && textContains(event.detail, filters.goalType)).length;
    const known = match.source === 'statsbomb' || Boolean(score && score[0] + score[1] === 0);
    if (filters.goalCount ? !compare(filters.goalCount, known ? count : undefined, filters.goalOp) : !count) return false;
  }
  if (filters.shotPlayer || filters.shotOutcome || filters.shotCount) {
    const count = shots(match).filter(event => textContains(event.player, filters.shotPlayer) &&
      textContains(event.outcome, filters.shotOutcome)).length;
    if (filters.shotCount ? !compare(filters.shotCount, match.source === 'statsbomb' ? count : undefined, filters.shotOp) : !count) return false;
  }

  const activePlayer = filters.player || filters.playerTeam || filters.playerRival || filters.teammate ||
    filters.teammate2 || filters.playerCoach || filters.playerResult;
  if (activePlayer) {
    const side = playerSide(match, filters.player);
    const candidates: Side[] = side ? [side] : filters.player ? [] : ['home', 'away'];
    if (!candidates.some(candidate => {
      const rival = candidate === 'home' ? 'away' : 'home';
      return matchesTeam(match[candidate].name, filters.playerTeam) && matchesTeam(match[rival].name, filters.playerRival) &&
        (!filters.teammate || playerSide(match, filters.teammate) === candidate) &&
        (!filters.teammate2 || playerSide(match, filters.teammate2) === candidate) && textContains(match[candidate].coach, filters.playerCoach) &&
        (!filters.playerResult || outcomeFor(match, candidate) === filters.playerResult);
    })) return false;
  }
  if ((filters.coach || filters.coachTeam) && ![home, away].some(team =>
    textContains(team.coach, filters.coach) && matchesTeam(team.name, filters.coachTeam))) return false;
  return true;
}

const featured = ['3869685', 'boca-river-video', '3869420', '7585'];
export function sortMatches(matches: Match[], sort: SortMode) {
  return [...matches].sort((a, b) => {
    if (sort === 'featured') {
      const rank = (match: Match) => featured.includes(match.id) ? featured.indexOf(match.id) : featured.length;
      const order = rank(a) - rank(b);
      if (order) return order;
    }
    if (sort === 'goals') {
      const total = (match: Match) => match.score ? match.score[0] + match.score[1] : -1;
      const order = total(b) - total(a);
      if (order) return order;
    }
    const chronology = (b.date ?? b.season).localeCompare(a.date ?? a.season);
    return sort === 'oldest' ? -chronology : chronology;
  });
}
