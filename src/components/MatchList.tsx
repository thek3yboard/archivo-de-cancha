import { ArrowDownUp, ExternalLink, Film, SearchX, X } from 'lucide-react';
import { useState } from 'react';
import type { Match } from '../types';
import type { FilterKey, Filters, SortMode } from '../utils/filters';
import { filterLabels } from '../utils/filters';
import { formatDate, formatNumber, goals, matchMinute } from '../utils/matches';
import { TeamFlag } from './TeamFlag';

interface Props {
  matches: Match[];
  selected?: string;
  select: (match: Match) => void;
  filters: Filters;
  remove: (key: FilterKey) => void;
  clear: () => void;
  sort: SortMode;
  setSort: (sort: SortMode) => void;
  videoIds: Set<string>;
}

function MatchRow({ match, selected, select, video }: { match: Match; selected: boolean; select: () => void; video: boolean }) {
  const scorers = goals(match);
  return <button className={'match-row' + (selected ? ' selected' : '')} aria-pressed={selected} onClick={select}>
    <span className="match-meta"><span>{match.competition} · {match.season}</span><span>{match.stage === 'Sin identificar' ? '' : match.stage}</span></span>
    <span className="match-pair"><span className="team-name"><TeamFlag team={match.home} />{match.home.name}</span>
      <span className="mini-score">{match.score ? match.score.join(' : ') : '—'}</span>
      <span className="team-name"><TeamFlag team={match.away} />{match.away.name}</span></span>
    {(match.date || scorers.length > 0 || video || match.replayPage) && <span className="match-bottom">
      {match.date && <span className="match-date">{formatDate(match.date)}</span>}
      {scorers.length > 0 && <span className="mini-scorers" title={scorers.map(event => event.player + ' ' + matchMinute(event)).join(', ')}>{scorers.map(event => event.player + ' ' + matchMinute(event)).join(', ')}</span>}
      {video ? <span title="Grabación vinculada en Archivo de Cancha" role="img" aria-label="Grabación vinculada" className="match-video-icon"><Film size={13} aria-hidden="true" /></span>
        : match.replayPage && <span title="Ficha en Footballia" role="img" aria-label="Ficha en Footballia" className="match-video-icon"><ExternalLink size={13} aria-hidden="true" /></span>}
    </span>}
  </button>;
}

export function MatchList({ matches, selected, select, filters, remove, clear, sort, setSort, videoIds }: Props) {
  const [limit, setLimit] = useState(30);
  const active = (Object.keys(filters) as FilterKey[]).filter(key => filters[key] && !key.endsWith('Op'));
  return <section className="match-list panel" aria-label="Resultados">
    <div className="panel-top"><h2>{formatNumber(matches.length)} {matches.length === 1 ? 'partido' : 'partidos'}</h2>
      <label className="sort-control"><ArrowDownUp size={13} /><select aria-label="Ordenar partidos" value={sort} onChange={event => setSort(event.target.value as SortMode)}>
        <option value="featured">Destacados</option><option value="recent">Recientes</option><option value="oldest">Más antiguos</option><option value="goals">Más goles</option>
      </select></label>
    </div>
    <div className="result-scroll">
      {active.length > 0 && <div className="filter-chips chips">{active.map(key => <button className="chip" key={key} onClick={() => remove(key)}>
        <span>{filterLabels[key]}{filters[key] === 'yes' ? '' : ' · ' + filters[key].replaceAll('|', ', ')}</span><X size={12} />
      </button>)}</div>}
      {matches.slice(0, limit).map(match => <MatchRow key={match.id} match={match} selected={match.id === selected}
        select={() => select(match)} video={videoIds.has(match.id)} />)}
      {!matches.length && <div className="empty list-empty"><SearchX size={24} /><strong>Sin partidos para estos filtros</strong><button className="text-button" onClick={clear}>Limpiar filtros</button></div>}
      {matches.length > limit && <button className="load-more" onClick={() => setLimit(limit + 30)}>Ver más partidos</button>}
    </div>
  </section>;
}
