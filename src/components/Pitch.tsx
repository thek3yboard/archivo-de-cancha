import { ArrowDownLeft, ArrowUpRight, Crosshair, ExternalLink, Play, X } from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';
import type { Match, MatchEvent, Player, Side } from '../types';
import { formatNumber, matchMinute, openVideo, shots } from '../utils/matches';

function Pitch({ children, label }: { children: ReactNode; label: string }) {
  return <div className="pitch" role="group" aria-label={label}>
    <div className="pitch-markings" aria-hidden="true">
      <i className="half-line" /><i className="center-circle" /><i className="center-spot" />
      <i className="box left" /><i className="box right" /><i className="six left" /><i className="six right" />
      <i className="penalty-spot left" /><i className="penalty-spot right" />
      <i className="penalty-arc left" /><i className="penalty-arc right" />
    </div>
    {children}
  </div>;
}

export function ShotMap({ match }: { match: Match }) {
  const [side, setSide] = useState<Side | 'all'>('all');
  const [outcome, setOutcome] = useState('');
  const [active, setActive] = useState<MatchEvent>();
  const events = shots(match);
  const visible = events.filter(event => (side === 'all' || event.side === side) && (!outcome || event.outcome === outcome));
  const selected = visible.find(event => event.id === active?.id);
  if (!events.length) return <div className="empty"><Crosshair size={24} /><strong>Este partido no tiene tiros georreferenciados</strong></div>;

  return <section className="shot-section">
    <div className="section-heading"><div><h3>Mapa de tiros</h3><p>Seleccioná un remate para ver la jugada.</p></div>
      <select aria-label="Filtrar por resultado del tiro" value={outcome} onChange={event => setOutcome(event.target.value)}>
        <option value="">Todos los tiros</option>{[...new Set(events.map(event => event.outcome ?? 'Sin dato'))].sort().map(value => <option key={value}>{value}</option>)}
      </select>
    </div>
    <div className="shot-sides" aria-label="Equipo en el mapa">
      <button className={side === 'all' ? 'active' : ''} aria-pressed={side === 'all'} onClick={() => setSide('all')}>Ambos</button>
      <button className={side === 'home' ? 'active' : ''} aria-pressed={side === 'home'} onClick={() => setSide('home')}><span className="legend-dot home" />{match.home.name}</button>
      <button className={side === 'away' ? 'active' : ''} aria-pressed={side === 'away'} onClick={() => setSide('away')}><span className="legend-dot away" />{match.away.name}</button>
    </div>
    <Pitch label="Cancha con posiciones de tiro">
      {visible.map(event => {
        const [x, y] = event.location ?? [0, 0];
        const left = (event.side === 'home' ? x : 120 - x) / 1.2;
        const top = (event.side === 'home' ? y : 80 - y) / .8;
        const label = event.player + ' · ' + matchMinute(event) + ' · ' + event.outcome;
        return <button key={event.id} type="button" style={{ left: left + '%', top: top + '%' }}
          className={`shot-pin ${event.side} ${event.type === 'goal' ? 'is-goal' : ''} ${selected?.id === event.id ? 'pin-active' : ''}`}
          aria-label={label} title={label} onClick={() => setActive(event)} onDoubleClick={() => openVideo(match, event)}>
          {event.type === 'goal' && <span aria-hidden="true">✦</span>}
        </button>;
      })}
    </Pitch>
    <div className="pitch-caption"><span><ArrowUpRight size={13} /> {match.home.name}</span><span>{visible.length} de {events.length} tiros</span><span>{match.away.name} <ArrowDownLeft size={13} /></span></div>
    {selected && <div className="shot-inspector">
      <span className={'event-dot ' + selected.type} /><div><strong>{selected.player}</strong>
        <p>{matchMinute(selected)} · {selected.outcome} · {selected.detail}{selected.xg !== undefined && ' · xG ' + formatNumber(selected.xg, 3)}</p>
      </div><button className="small-button" onClick={() => openVideo(match, selected)}><Play size={13} /> Ver jugada</button>
      <button className="icon-button" onClick={() => setActive(undefined)} aria-label="Cerrar detalle de tiro"><X size={15} /></button>
    </div>}
    <div className="map-legend"><span><span className="legend-dot home" /> {match.home.name}</span><span><span className="legend-dot away" /> {match.away.name}</span><span><b>✦</b> Gol</span><span className="legend-source">Coordenadas de Hudl StatsBomb</span></div>
  </section>;
}

const positionRows: Record<number, [number, number]> = {
  1: [6, 50], 2: [19, 86], 3: [16, 68], 4: [16, 50], 5: [16, 32], 6: [19, 14],
  7: [27, 88], 8: [27, 12], 9: [29, 70], 10: [28, 50], 11: [29, 30],
  12: [34, 85], 13: [35, 66], 14: [34, 50], 15: [35, 34], 16: [34, 15],
  17: [43, 88], 18: [42, 66], 19: [42, 50], 20: [42, 34], 21: [43, 12],
  22: [44, 72], 23: [46, 50], 24: [44, 28], 25: [39, 51],
};

function PlayerPin({ player, side }: { player: Player; side: Side }) {
  const [x, y] = positionRows[player.position ?? 0] ?? [25, 50];
  return <div className={'player-pin ' + side} style={{ left: (side === 'home' ? x : 100 - x) + '%', top: (side === 'home' ? y : 100 - y) + '%' }}>
    <b>{player.number}</b><span title={player.name}>{player.name.split(' ').at(-1)}</span>
  </div>;
}

export function Lineups({ match }: { match: Match }) {
  const sides = ['home', 'away'] as const;
  const hasLineups = sides.some(side => match[side].players.length > 0);
  if (!hasLineups) return <div className="empty"><strong>No hay alineaciones registradas</strong></div>;
  return <section className="lineups">
    <div className="section-heading"><h3>Alineaciones</h3>
      {match.lineupSource && <a className="text-button" href={match.lineupSource} target="_blank" rel="noreferrer">Fuente de las alineaciones <ExternalLink size={12} /></a>}
    </div>
    <div className="lineup-head">{sides.map(side => {
      const team = match[side];
      return <div key={side}><strong>{team.flag} {team.name}</strong><span>{team.coach}{team.formation ? ' · ' + String(team.formation).split('').join('-') : ''}</span></div>;
    })}</div>
    {sides.some(side => match[side].players.some(player => player.position)) && <Pitch label="Alineaciones iniciales">
      {sides.flatMap(side => match[side].players.filter(player => player.position).map(player =>
        <PlayerPin key={side + player.number} side={side} player={player} />))}
    </Pitch>}
    <div className="roster">{sides.map(side => <div key={side}>
      <h4>{match[side].name}</h4><ul>{match[side].players.map(player => <li key={player.number + player.name}><b>{player.number || '—'}</b><span>{player.name}</span><small>{(player.starter ?? Boolean(player.position)) ? 'Titular' : 'Banco'}</small></li>)}</ul>
    </div>)}</div>
  </section>;
}
