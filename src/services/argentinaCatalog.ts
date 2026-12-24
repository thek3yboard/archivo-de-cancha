import type { Match, Team } from '../types';

type Score = [number, number] | null;
type Row = [id: string, date: string | null, home: number, away: number, score: Score, competition: number,
  season: number, stage: number, division: number, country: number, venue: number, kickoff: number,
  penalties: Score, source: number, detail: number, replay: number, status: number, argHome: number, argAway: number];
interface PackedCatalog { dictionary: string[]; rows: Row[] }

export function unpackArgentineCatalog({ dictionary, rows }: PackedCatalog): Match[] {
  const teams = new Map<string, Team>();
  const text = (index: number) => dictionary[index] || undefined;
  const link = (index: number) => {
    const value = text(index);
    return value && /^https?:\/\//i.test(value) ? value : undefined;
  };
  function team(index: number, argentine: number) {
    const id = index + ':' + argentine;
    const existing = teams.get(id);
    if (existing) return existing;
    const team = { name: dictionary[index], flag: argentine ? '🇦🇷' : '', players: [] };
    teams.set(id, team);
    return team;
  }
  return rows.map(([id, date, home, away, score, competition, season, stage, division, country, venue, kickoff, penalties,
    source, detail, replay, status, argHome, argAway]) => {
    const name = dictionary[competition];
    return {
      id, date: date ?? undefined, home: team(home, argHome), away: team(away, argAway), score,
      competition: name, season: dictionary[season], stage: dictionary[stage] || 'Sin identificar',
      division: text(division), country: text(country), venue: text(venue), kickoff: text(kickoff),
      penalties: penalties ?? undefined, sourceUrl: link(source), sourceDetail: link(detail), replayPage: link(replay), status: text(status),
      format: !division || /Copa|Supercopa|Trofeo|Intercontinental|Mundial/i.test(name) ? 'Copa' : 'Liga',
      category: 'Absoluta', scope: 'Clubes', events: [], stats: {}, source: 'results',
    };
  });
}
