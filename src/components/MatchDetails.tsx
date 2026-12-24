import { BarChart3, CalendarDays, CircleDot, Crosshair, ExternalLink, Flag, MapPin, Play, Repeat2, Shirt, Square, Video } from 'lucide-react';
import { useState } from 'react';
import type { Match, MatchEvent, Stat } from '../types';
import { eventLabels, formatDate, formatNumber, goals, matchMinute, openVideo, periodLabels } from '../utils/matches';
import { Lineups, ShotMap } from './Pitch';
import { TeamFlag } from './TeamFlag';

const tabs = [
  { id: 'goals', name: 'Goles', icon: CircleDot }, { id: 'shots', name: 'Ocasiones', icon: Crosshair },
  { id: 'cards', name: 'Tarjetas', icon: Square }, { id: 'changes', name: 'Cambios', icon: Repeat2 },
  { id: 'lineups', name: 'Alineaciones', icon: Shirt }, { id: 'stats', name: 'Estadísticas', icon: BarChart3 },
  { id: 'map', name: 'Mapa de tiros', icon: Crosshair },
] as const;
type Tab = typeof tabs[number]['id'];

function Timeline({ match }: { match: Match }) {
  const relevant = match.events.filter(event => event.period < 5 && ['goal', 'red', 'yellow'].includes(event.type));
  const maximum = match.events.some(event => event.period === 4) ? 120 : 90;
  return <div className="timeline">
    {(['home', 'away'] as const).map(side => <div className="timeline-team" key={side}>
      <span className="timeline-name">{match[side].name}</span>
      <div className="timeline-track">
        {relevant.filter(event => event.side === side).map((event, index, teamEvents) => {
          const label = matchMinute(event) + ' · ' + event.player + ' · ' + eventLabels[event.type];
          const offset = index > 0 && teamEvents[index - 1].minute === event.minute ? 6 : 0;
          return <button key={event.id} className={'timeline-marker ' + event.type} style={{ left: Math.min(99.5, event.minute / maximum * 100) + '%', marginLeft: offset }}
            title={label} aria-label={label} onClick={() => openVideo(match, event)} />;
        })}
      </div>
    </div>)}
    <div className="timeline-scale"><span>0′</span><span>45′</span><span>90′</span>{maximum > 90 && <span>120′</span>}</div>
  </div>;
}

function EventList({ match, events, title }: { match: Match; events: MatchEvent[]; title: string }) {
  if (!events.length) return <div className="empty"><strong>No hay {title.toLowerCase()} registrados</strong></div>;
  return <section className="event-section">
    <div className="section-heading"><h3>{title}</h3><span>{events.length} eventos</span></div>
    <div className="events">{events.map(event => <div className="event-row" key={event.id}>
      <span className="event-minute">{matchMinute(event)}</span><span className={'event-dot ' + event.type} />
      <div><strong>{event.player}</strong><p>{match[event.side].name} · {event.type === 'substitution' ? 'Entra ' + event.detail : (event.outcome ?? eventLabels[event.type])}
        {event.type !== 'substitution' && event.detail && ' · ' + event.detail}{event.assist && ' · Asist. ' + event.assist}</p></div>
      <button className="icon-button" title="Abrir video de la jugada" aria-label={'Ver ' + event.player + ' ' + matchMinute(event)}
        onClick={() => openVideo(match, event)}><Play size={15} /></button>
    </div>)}</div>
  </section>;
}

function StatRow({ stat }: { stat: Stat }) {
  const max = stat.format === 'percent' ? 100 : Math.max(1, stat.home + stat.away);
  const format = (value: number) => formatNumber(value, stat.format === 'decimal' ? 2 : 0) + (stat.format === 'percent' ? '%' : '');
  return <div className="stat-row"><div><b>{format(stat.home)}</b><span>{stat.label}</span><b>{format(stat.away)}</b></div>
    <div className="stat-bars"><span><i style={{ width: stat.home / max * 100 + '%' }} /></span><span><i style={{ width: stat.away / max * 100 + '%' }} /></span></div></div>;
}

function MatchStats({ match }: { match: Match }) {
  const [period, setPeriod] = useState('match');
  if (!Object.keys(match.stats).length) return <div className="empty"><strong>No hay estadísticas registradas</strong></div>;
  return <section className="stats">
    <div className="section-heading"><h3>Estadísticas</h3><select aria-label="Período de estadísticas" value={period} onChange={event => setPeriod(event.target.value)}>
      {Object.keys(match.stats).sort((a, b) => a === 'match' ? -1 : b === 'match' ? 1 : Number(a) - Number(b)).map(key =>
        <option key={key} value={key}>{key === 'match' ? 'Partido completo' : periodLabels[Number(key)]}</option>)}
    </select></div>
    <div className="stat-teams"><b>{match.home.flag} {match.home.name}</b><b>{match.away.flag} {match.away.name}</b></div>
    {(match.stats[period] ?? []).map(stat => <StatRow key={stat.label} stat={stat} />)}
  </section>;
}

export function MatchDetails({ match, hasVideo }: { match: Match; hasVideo: boolean }) {
  const [tab, setTab] = useState<Tab>(match.events.some(event => event.location) ? 'map' : 'goals');
  const scorers = goals(match);
  const penaltyGoals = match.events.filter(event => event.period === 5 && event.type === 'goal');
  const recordedPenalties = match.penalties ?? (penaltyGoals.length > 0
    ? [penaltyGoals.filter(event => event.side === 'home').length, penaltyGoals.filter(event => event.side === 'away').length] : undefined);
  return <article className="match-detail panel">
    <div className="scoreboard">
      <div className="score-competition"><span>{match.competition} {match.season}</span><span className="score-phase">{match.stage}</span></div>
      <div className="score-main">
        <div className="hero-team"><span className="team-flag" aria-hidden="true"><TeamFlag team={match.home} /></span><h2>{match.home.name}</h2></div>
        <div className="score-wrap"><div className="hero-score"><span>{match.score?.[0] ?? '—'}</span><i>:</i><span>{match.score?.[1] ?? '—'}</span></div>
        {recordedPenalties && <small>{recordedPenalties.join('–')} en penales</small>}</div>
        <div className="hero-team"><span className="team-flag" aria-hidden="true"><TeamFlag team={match.away} /></span><h2>{match.away.name}</h2></div>
      </div>
      {scorers.length > 0 && <div className="hero-scorers">{(['home', 'away'] as const).map(side => <div key={side}>
        {scorers.filter(event => event.side === side).map(event => <button key={event.id} onClick={() => openVideo(match, event)}>{event.player} <b>{matchMinute(event)}</b></button>)}
      </div>)}</div>}
      <div className="score-meta">
        <span><CalendarDays size={14} />{formatDate(match.date)}{match.kickoff ? ' · ' + match.kickoff : ''}</span>
        {match.venue && <span><MapPin size={14} />{match.venue}</span>}
        {match.referee && <span><Flag size={14} />{match.referee}</span>}
      </div>
      <div className="score-actions">
        {match.replayPage && !hasVideo && <a className="primary-button" href={match.replayPage} target="_blank" rel="noreferrer"><ExternalLink size={15} /> Ver en Footballia</a>}
        <button className={match.replayPage && !hasVideo ? 'small-button' : 'primary-button'} onClick={() => openVideo(match)}>
          {hasVideo ? <Play size={15} fill="currentColor" /> : <Video size={16} />}{hasVideo ? 'Ver partido' : 'Vincular video'}
        </button>
      </div>
    </div>
    {!!match.events.length && <Timeline match={match} />}
    <nav className="detail-tabs" aria-label="Vistas del partido">
      {tabs.map(({ id, name, icon: Icon }) => <button key={id} className={tab === id ? 'active' : ''} aria-pressed={tab === id} onClick={() => setTab(id)}><Icon size={15} />{name}</button>)}
    </nav>
    <div className="detail-content">
      {match.source === 'results' && <div className="fixture-coverage">
        <span>{match.score ? 'Resultado histórico' : 'Marcador sin confirmar'}{match.publishedGoals && ' · Goles con marcas de Footballia'}{match.status && ' · ' + match.status.replaceAll('_', ' ')}</span>
        {match.eventsSource && <a href={match.eventsSource} target="_blank" rel="noreferrer">Fuente de tarjetas y cambios <ExternalLink size={12} /></a>}
        {match.sourceUrl && <a href={match.sourceDetail ?? match.sourceUrl} target="_blank" rel="noreferrer">Fuente del partido <ExternalLink size={12} /></a>}
      </div>}
      {tab === 'map' && <ShotMap match={match} />}
      {tab === 'lineups' && <Lineups match={match} />}
      {tab === 'stats' && <MatchStats match={match} />}
      {tab === 'goals' && <EventList match={match} events={scorers} title="Goles" />}
      {tab === 'shots' && <EventList match={match} events={match.events.filter(event => event.location && event.period !== 5)} title="Ocasiones" />}
      {tab === 'cards' && <EventList match={match} events={match.events.filter(event => event.type === 'yellow' || event.type === 'red')} title="Tarjetas" />}
      {tab === 'changes' && <EventList match={match} events={match.events.filter(event => event.type === 'substitution')} title="Cambios" />}
    </div>
  </article>;
}
