import { ChevronDown, CircleHelp, ListFilter, Plus, RotateCcw, Search, X } from 'lucide-react';
import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import type { ArchiveOptions } from '../hooks/useArchive';
import { filterLabels, splitTerms } from '../utils/filters';
import type { FilterKey, Filters } from '../utils/filters';

const results = ['Victoria', 'Empate', 'Derrota'];
const operators = [{ value: '', label: 'Igual' }, { value: 'gte', label: 'Al menos' }, { value: 'lte', label: 'Como máximo' }];

interface FilterPanelProps {
  filters: Filters;
  options: ArchiveOptions;
  change: (key: FilterKey, value: string) => void;
  clear: () => void;
  close?: () => void;
}

function Group({ title, count, initial = false, children }: { title: string; count: number; initial?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(initial);
  const id = useId();
  return <section className={'filter-group' + (count ? ' has-filter' : '')}>
    <button className="group-title" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
      <span>{title}</span>{count > 0 && <span className="filter-count">{count}</span>}
      <ChevronDown size={14} className={open ? 'chevron open' : 'chevron'} />
    </button>
    <div className="group-fields" id={id} hidden={!open}>{children}</div>
  </section>;
}

export function FilterPanel({ filters, options, change, clear, close }: FilterPanelProps) {
  const [competition, setCompetition] = useState('');
  const count = (...keys: FilterKey[]) => keys.filter(key => filters[key]).length;
  const select = (key: FilterKey, values: string[], placeholder = 'Todos') =>
    <label>{filterLabels[key]}<select value={filters[key]} onChange={event => change(key, event.target.value)}>
      <option value="">{placeholder}</option>{values.map(value => <option key={value}>{value}</option>)}
    </select></label>;
  const field = (key: FilterKey, list?: string, type = 'search') =>
    <label>{filterLabels[key]}<input type={type} list={list} min={type === 'number' ? 0 : undefined}
      value={filters[key]} onChange={event => change(key, event.target.value)}
      placeholder={type === 'search' ? filterLabels[key] + '…' : undefined} /></label>;
  const quantity = (op: FilterKey, key: FilterKey) => <div className="field-pair">
    <label>Comparación<select value={filters[op]} onChange={event => change(op, event.target.value)}>
      {operators.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select></label>{field(key, undefined, 'number')}
  </div>;
  const toggle = (key: FilterKey, label: string) => <label className="check-line">
    <input type="checkbox" checked={Boolean(filters[key])} onChange={event => change(key, event.target.checked ? 'yes' : '')} />{label}
  </label>;
  const addCompetition = (value: string) => {
    const selected = splitTerms(filters.competition);
    if (value && !selected.includes(value)) change('competition', [...selected, value].join('|'));
    setCompetition('');
  };

  return <aside className="filter-panel panel" aria-label="Filtros">
    <div className="panel-top"><h2><ListFilter size={16} /> Filtros</h2>
      <button className="icon-button" title="Limpiar filtros" aria-label="Limpiar filtros" onClick={clear}><RotateCcw size={15} /></button>
      {close && <button className="icon-button mobile-only" aria-label="Cerrar filtros" onClick={close}><X size={18} /></button>}
    </div>
    <div className="filter-scroll">
      <label className="search-field"><Search size={16} /><input aria-label="Búsqueda libre" placeholder="Buscar partidos…" value={filters.query} onChange={event => change('query', event.target.value)} /></label>
      <Group title="Competición" initial count={count('competition', 'scope', 'category', 'format', 'country', 'division')}>
        <div className="field-pair">{select('scope', options.scope)}{select('category', options.category, 'Todas')}</div>
        <div className="field-pair">{select('format', options.format, 'Todos')}{select('country', options.country, 'Todas')}</div>
        {select('division', options.division, 'Todas')}
        <label>Competición
          <span className="add-control"><input list="option-competitions" placeholder="Agregar competición" value={competition}
            onChange={event => setCompetition(event.target.value)} onKeyDown={event => {
              if (event.key === 'Enter') { event.preventDefault(); addCompetition(competition.trim()); }
            }} /><button aria-label="Agregar competición" type="button" className="icon-button" onClick={() => addCompetition(competition.trim())}><Plus size={14} /></button></span>
        </label>
        {splitTerms(filters.competition).length > 0 && <div className="chips">{splitTerms(filters.competition).map(term =>
          <button className="chip" key={term} onClick={() => change('competition', splitTerms(filters.competition).filter(item => item !== term).join('|'))}>{term}<X size={12} /></button>,
        )}</div>}
      </Group>
      <Group title="Edición" count={count('season', 'from', 'to')}>
        {select('season', options.season, 'Todas')}<div className="field-pair">{field('from', undefined, 'date')}{field('to', undefined, 'date')}</div>
      </Group>
      <Group title="Fase" count={count('stage')}>{select('stage', options.stage, 'Todas')}</Group>
      <Group title="Equipos" initial count={count('team', 'opponent', 'directional')}>
        {field('team', 'option-teams')}{field('opponent', 'option-teams')}{toggle('directional', 'Respetar localía')}
      </Group>
      <Group title="Goles y resultado" count={count('total', 'result')}>
        {quantity('totalOp', 'total')}{select('result', results)}
      </Group>
      <Group title="Goleador" count={count('scorer', 'assist', 'goalType', 'goalCount')}>
        {field('scorer', 'option-players')}{field('assist', 'option-players')}
        {select('goalType', ['Jugada', 'Penal', 'Tiro libre', 'Córner', 'Gol en propia'])}{quantity('goalOp', 'goalCount')}
      </Group>
      <Group title="Ocasiones" count={count('shotPlayer', 'shotOutcome', 'shotCount')}>
        {field('shotPlayer', 'option-players')}{select('shotOutcome', ['Gol', 'Atajado', 'Desviado', 'Bloqueado', 'Al palo'])}{quantity('shotOp', 'shotCount')}
      </Group>
      <Group title="Jugador" count={count('player', 'playerTeam', 'playerRival', 'teammate', 'teammate2', 'playerCoach', 'playerResult')}>
        {field('player', 'option-players')}{field('playerTeam', 'option-teams')}{field('playerRival', 'option-teams')}
        {field('teammate', 'option-players')}{field('teammate2', 'option-players')}{field('playerCoach', 'option-coaches')}
        {select('playerResult', results)}
      </Group>
      <Group title="Entrenador" count={count('coach', 'coachTeam')}>{field('coach', 'option-coaches')}{field('coachTeam', 'option-teams')}</Group>
      <Group title="Árbitro y estadio" count={count('referee', 'venue')}>{field('referee', 'option-referees')}{field('venue', 'option-venues')}</Group>
      <Group title="Video" count={count('hasVideo', 'hasVideoTimestamps')}>
        {toggle('hasVideo', 'Solo con grabación vinculada')}
        {toggle('hasVideoTimestamps', 'Solo con video y saltos a jugadas')}
      </Group>
    </div>
    <div className="filter-foot"><CircleHelp size={14} /> <a href="https://github.com/rhinoah/futbol-argentino-data" target="_blank" rel="noreferrer">Resultados argentinos</a><span>·</span>
      <a href="https://github.com/hudl/open-data" target="_blank" rel="noreferrer">Eventos de StatsBomb</a></div>
    <datalist id="option-teams">{options.teams.map(item => <option key={item} value={item} />)}</datalist>
    <datalist id="option-players">{options.players.map(item => <option key={item} value={item} />)}</datalist>
    <datalist id="option-coaches">{options.coaches.map(item => <option key={item} value={item} />)}</datalist>
    <datalist id="option-referees">{options.referees.map(item => <option key={item} value={item} />)}</datalist>
    <datalist id="option-venues">{options.venues.map(item => <option key={item} value={item} />)}</datalist>
    <datalist id="option-competitions">{options.competition.map(item => <option key={item} value={item} />)}</datalist>
  </aside>;
}
