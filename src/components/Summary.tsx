import { BarChart3, Globe2 } from 'lucide-react';
import { useState } from 'react';
import type { Match, Side } from '../types';
import type { Filters } from '../utils/filters';
import { formatNumber, goals, outcomeFor, playerSide, shots, textContains } from '../utils/matches';
import { CareerSummary } from './CareerSummary';

function Metric({ label, value, tone = '' }: { label: string; value: number; tone?: string }) {
  return <div className={'metric ' + tone}><strong>{formatNumber(value)}</strong><span>{label}</span></div>;
}

export function Summary({ matches, filters, catalogOnly, setCatalogOnly }: {
  matches: Match[];
  filters: Filters;
  catalogOnly: boolean;
  setCatalogOnly: (value: boolean) => void;
}) {
  const player = filters.player || filters.scorer || filters.shotPlayer || filters.assist;
  const focus = player || filters.team;
  const [selectedTeam, setSelectedTeam] = useState('');
  const scope = <label className="summary-scope"><input type="checkbox" checked={catalogOnly}
    onChange={event => setCatalogOnly(event.target.checked)} /> Solo partidos del catálogo</label>;
  if (!catalogOnly) return <article className="summary-detail panel">
    <header className="summary-hero"><BarChart3 size={23} /><p>HISTORIAL EXTERNO</p><h2>Carrera e historial</h2>{scope}</header>
    <CareerSummary initialKind={player || !filters.team ? 'player' : 'team'} initialName={focus || filters.query} />
  </article>;
  const scoped = matches.map(match => {
    const side: Side | undefined = player ? playerSide(match, player) :
      filters.team ? (textContains(match.home.name, filters.team) ? 'home' : 'away') : undefined;
    return { match, side };
  });
  const teams = [...new Set(scoped.flatMap(({ match, side }) => side ? [match[side].name] : [match.home.name, match.away.name]))].sort();
  const records = scoped.filter(({ match, side }) => !selectedTeam || (side ? match[side].name === selectedTeam : [match.home.name, match.away.name].includes(selectedTeam)))
    .map(({ match, side }) => ({ match, side: side ?? (selectedTeam && match.away.name === selectedTeam ? 'away' : 'home') as Side }));
  const scores = records.filter(({ match }) => match.score);
  const events = records.flatMap(({ match }) => match.events.filter(event => event.period !== 5));
  const goalEvents = records.flatMap(({ match }) => goals(match));
  const shotEvents = records.flatMap(({ match }) => shots(match)).filter(event => !player || textContains(event.player, player));
  const personalGoals = goalEvents.filter(event => !player || textContains(event.player, player));
  const teamTotals = new Map(teams.map(name => [name, { name, games: 0, wins: 0, scored: 0, goals: 0, assists: 0 }]));
  for (const { match } of records) {
    for (const side of ['home', 'away'] as const) {
      const row = teamTotals.get(match[side].name);
      if (!row) continue;
      row.games++;
      if (outcomeFor(match, side) === 'Victoria') row.wins++;
      row.scored += match.score?.[side === 'home' ? 0 : 1] ?? 0;
    }
    if (!player) continue;
    for (const event of match.events) {
      const row = teamTotals.get(match[event.side].name);
      if (!row || event.period === 5) continue;
      if (event.type === 'goal' && textContains(event.player, player)) row.goals++;
      if (event.assist && textContains(event.assist, player)) row.assists++;
    }
  }
  const teamRows = [...teamTotals.values()].filter(row => row.games > 0)
    .sort((a, b) => b.games - a.games || a.name.localeCompare(b.name));
  const contextual = Boolean(focus || selectedTeam);

  return <article className="summary-detail panel">
    <header className="summary-hero"><BarChart3 size={23} /><p>RESUMEN DEL CATÁLOGO</p>
      <h2>{focus || 'Partidos filtrados'}</h2><span>{formatNumber(matches.length)} partidos en la selección</span>{scope}</header>
    <div className="summary-body">
      <div className="section-heading"><h3>Resumen global</h3><select aria-label="Equipo del resumen" value={selectedTeam}
        onChange={event => setSelectedTeam(event.target.value)}><option value="">Todos los equipos</option>{teams.map(team => <option key={team}>{team}</option>)}</select></div>
      <div className="metrics">
        <Metric label="Partidos" value={records.length} />
        <Metric label={contextual ? 'Victorias' : 'Victorias locales'} value={scores.filter(({ match, side }) => outcomeFor(match, side) === 'Victoria').length} tone="positive" />
        <Metric label="Empates" value={scores.filter(({ match, side }) => outcomeFor(match, side) === 'Empate').length} />
        <Metric label={contextual ? 'Derrotas' : 'Victorias visitantes'} value={scores.filter(({ match, side }) => outcomeFor(match, side) === 'Derrota').length} tone={contextual ? 'negative' : ''} />
        <Metric label={contextual ? 'Goles a favor' : 'Goles locales'} value={scores.reduce((total, { match, side }) => total + (match.score?.[side === 'home' ? 0 : 1] ?? 0), 0)} />
        <Metric label={contextual ? 'Goles en contra' : 'Goles visitantes'} value={scores.reduce((total, { match, side }) => total + (match.score?.[side === 'home' ? 1 : 0] ?? 0), 0)} />
      </div>
      <div className="section-heading"><h3>{player ? 'Estadísticas individuales' : 'Eventos de la selección'}</h3></div>
      <div className="metrics">
        <Metric label="Goles" value={personalGoals.length} />
        <Metric label="De tiro libre" value={personalGoals.filter(event => event.detail === 'Tiro libre').length} />
        <Metric label="Penales marcados" value={personalGoals.filter(event => event.detail === 'Penal').length} />
        <Metric label="Asistencias" value={goalEvents.filter(event => event.assist && textContains(event.assist, player)).length} />
        <Metric label="Tiros" value={shotEvents.length} />
        <Metric label="Tiros a puerta" value={shotEvents.filter(event => ['Gol', 'Atajado', 'Atajado al palo'].includes(event.outcome ?? '')).length} />
        <Metric label="Al palo" value={shotEvents.filter(event => event.outcome === 'Al palo').length} />
        <Metric label="Penales fallados" value={shotEvents.filter(event => event.detail === 'Penal' && event.type !== 'goal').length} />
        <Metric label="Amarillas" value={events.filter(event => event.type === 'yellow' && textContains(event.player, player)).length} tone="warning" />
        <Metric label="Rojas" value={events.filter(event => event.type === 'red' && textContains(event.player, player)).length} tone="negative" />
      </div>
      <p className="coverage">Eventos disponibles en {records.filter(({ match }) => match.source === 'statsbomb').length} de {records.length} partidos.</p>
      <div className="section-heading"><h3><Globe2 size={16} /> Por equipo</h3></div>
      <div className="table-scroll"><table><thead><tr><th>Equipo</th><th>PJ</th><th>Ganados</th><th>Goles del equipo</th>
        {player && <><th>Goles del jugador</th><th>Asistencias</th></>}</tr></thead>
        <tbody>{teamRows.map(row => <tr key={row.name}><th scope="row">{row.name}</th><td>{row.games}</td><td>{row.wins}</td><td>{row.scored}</td>
          {player && <><td>{row.goals}</td><td>{row.assists}</td></>}</tr>)}</tbody></table></div>
    </div>
  </article>;
}
