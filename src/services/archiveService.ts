import type { Match } from '../types';
import { withFinalReplay } from './final2022Replay';
import { unpackArgentineCatalog } from './argentinaCatalog';
import { withFootballiaReplay } from './footballiaPilot';
import type { FootballiaCatalog, FootballiaReplayMatch } from './footballiaPilot';

const demo: Match = {
  id: 'boca-river-video', competition: 'Archivo histórico', season: '1993',
  stage: 'Sin identificar', scope: 'Clubes', category: 'Absoluta', format: 'Partido', country: 'Argentina',
  home: { name: 'Boca Juniors', flag: '🇦🇷', players: [] },
  away: { name: 'River Plate', flag: '🇦🇷', players: [] },
  score: null, events: [], stats: {}, source: 'video',
  videoUrl: 'https://videos.footballia.net/uploads/video/source_file/33838/1993_Boca_-_River.mp4',
};

function importedFixture(entry: FootballiaReplayMatch): Match[] {
  if (!entry.fixture) return [];
  const { home, away, date, season, stage } = entry.fixture;
  return [{
    id: entry.id, date, season, stage: stage || 'Sin identificar',
    home: { name: home, flag: '🇦🇷', players: [] }, away: { name: away, flag: '🇦🇷', players: [] },
    score: null, events: [], stats: {}, source: 'results', sourceUrl: entry.page,
    competition: 'Primera División', country: 'Argentina', division: 'Primera', category: 'Absoluta', format: 'Liga', scope: 'Clubes',
  }];
}

export async function getMatches(signal: AbortSignal): Promise<Match[]> {
  const responses = await Promise.all(['matches.json', 'argentina.json', 'footballia-pilot.json', 'footballia-primera.json'].map(file =>
    fetch(import.meta.env.BASE_URL + 'data/' + file, { signal })));
  for (const response of responses) {
    if (!response.ok) throw new Error('No se pudo cargar el catálogo (' + response.status + ').');
  }
  const [eventMatches, argentina, pilot, primera] = await Promise.all(responses.map(response => response.json()));
  const matches = (eventMatches as Match[]).map(match => match.id === '3869685' ? withFinalReplay(match) : match);
  const historical = unpackArgentineCatalog(argentina);
  const identity = (match: Match) => [match.date, match.home.name, match.away.name].join('|');
  const rich = new Map(matches.filter(match => match.date && match.scope === 'Clubes').map(match => [identity(match), match]));
  const merged = historical.flatMap(match => {
    const better = rich.get(identity(match));
    if (!better) return [match];
    rich.delete(identity(match));
    return [{ ...match, ...better, replayPage: better.replayPage ?? match.replayPage, sourceUrl: match.sourceUrl, sourceDetail: match.sourceDetail }];
  });
  const linked = new Map([...(primera as FootballiaCatalog).matches, ...(pilot as FootballiaCatalog).matches].map(item => [item.id, item]));
  const catalog = [...matches.filter(match => match.scope !== 'Clubes' || rich.get(identity(match)) === match), ...merged, demo];
  const existing = new Set(catalog.map(match => match.id));
  const additional = [...linked.values()].filter(entry => !existing.has(entry.id)).flatMap(importedFixture);
  return [...catalog, ...additional].map(match => {
    const entry = linked.get(match.id);
    return entry ? withFootballiaReplay(match, entry) : match;
  });
}
