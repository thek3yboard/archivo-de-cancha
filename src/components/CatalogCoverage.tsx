import { ChevronDown, Database, ExternalLink, Film, VideoOff, X } from 'lucide-react';
import { useId, useMemo, useRef, useState } from 'react';
import type { Match } from '../types';
import { groupCatalogCoverage, recordingStatuses } from '../utils/catalogCoverage';
import type { RecordingStatus } from '../utils/catalogCoverage';
import { formatDate, formatNumber } from '../utils/matches';

const labels: Record<RecordingStatus, string> = {
  linked: 'Video vinculado',
  footballia: 'Solo enlace a Footballia',
  missing: 'Sin grabación registrada',
};
const icons = { linked: Film, footballia: ExternalLink, missing: VideoOff };

interface Props {
  matches: Match[];
  videoIds: ReadonlySet<string>;
  onSelect: (match: Match) => void;
}

function CoverageMatchList({ matches, onSelect }: Pick<Props, 'matches' | 'onSelect'>) {
  const [limit, setLimit] = useState(40);
  const sorted = useMemo(() => [...matches].sort((a, b) =>
    (b.date ?? '').localeCompare(a.date ?? '') || a.home.name.localeCompare(b.home.name, 'es')), [matches]);

  return <div className="coverage-match-list">
    <ul>{sorted.slice(0, limit).map(match => <li key={match.id}>
      <button type="button" onClick={() => onSelect(match)} className="coverage-match">
        <span>{match.home.name} <span className="coverage-score">{match.score?.join(' : ') ?? '–'}</span> {match.away.name}</span>
        <small>{formatDate(match.date)}{match.stage && match.stage !== 'Sin identificar' && ' · ' + match.stage}</small>
      </button>
    </li>)}</ul>
    {sorted.length > limit && <button type="button" className="small-button" onClick={() => setLimit(limit + 40)}>Mostrar más partidos</button>}
  </div>;
}

function CoverageContents({ matches, videoIds, onSelect }: Props) {
  const coverage = useMemo(() => groupCatalogCoverage(matches, videoIds), [matches, videoIds]);
  const [competitionName, setCompetitionName] = useState('');
  const [openGroup, setOpenGroup] = useState('');
  const competition = coverage.competitions.find(item => item.name === competitionName);
  const counts = competition?.counts ?? coverage.counts;
  const total = competition?.total ?? coverage.total;
  const editions = competition ? [...competition.editions.values()].sort((a, b) =>
    b.season.localeCompare(a.season, 'es', { numeric: true })) : [];
  const id = useId();

  return <div className="coverage-body">
    <label className="coverage-competition">Competición
      <select value={competitionName} onChange={event => { setCompetitionName(event.target.value); setOpenGroup(''); }}>
        <option value="">Todo el catálogo</option>
        {coverage.competitions.map(item => <option key={item.name}>{item.name}</option>)}
      </select>
    </label>
    <p className="coverage-intro">Los totales corresponden a los partidos guardados en el catálogo.</p>
    <dl className="coverage-totals">
      <div><dt>Partidos en el catálogo</dt><dd>{formatNumber(total)}</dd></div>
      {recordingStatuses.map(status => <div key={status}><dt>{labels[status]}</dt><dd>{formatNumber(counts[status])}</dd></div>)}
    </dl>
    {competition ? <div className="coverage-editions">
      {editions.map((edition, index) => <section key={edition.season} className="coverage-edition">
        <div className="coverage-edition-heading"><h3>{edition.season}</h3><span>{formatNumber(edition.total)} {edition.total === 1 ? 'partido' : 'partidos'}</span></div>
        {recordingStatuses.map(status => {
          const group = edition.season + ':' + status;
          const list = edition.matches[status];
          const open = openGroup === group && list.length > 0;
          const panelId = id + '-' + index + '-' + status;
          const Icon = icons[status];
          return <div className="coverage-group" key={status}>
            <button type="button" className="coverage-group-toggle" disabled={!list.length} aria-expanded={open} aria-controls={panelId}
              onClick={() => setOpenGroup(open ? '' : group)}>
              <Icon size={15} aria-hidden="true" /><span>{labels[status]}</span>
              <strong>{formatNumber(list.length)} de {formatNumber(edition.total)}</strong>
              <ChevronDown size={15} className="coverage-chevron" aria-hidden="true" />
            </button>
            <div id={panelId} hidden={!open}>{open && <CoverageMatchList matches={list} onSelect={onSelect} />}</div>
          </div>;
        })}
      </section>)}
    </div> : <p className="coverage-intro">Elegí una competición para desplegar sus ediciones y ver los partidos.</p>}
  </div>;
}

export function CatalogCoverage({ matches, videoIds, onSelect }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const headingId = useId();

  return <>
    <button ref={trigger} type="button" className="small-button" aria-haspopup="dialog" onClick={() => {
      setOpen(true);
      dialog.current?.showModal();
    }}><Database size={15} aria-hidden="true" /> Cobertura del catálogo</button>
    <dialog ref={dialog} className="faq-dialog coverage-dialog" aria-labelledby={headingId} onClose={() => {
      setOpen(false);
      trigger.current?.focus();
    }}>
      <div className="faq-heading">
        <h2 id={headingId}>Cobertura del catálogo</h2>
        <form method="dialog"><button type="submit" className="small-button">
          <X size={16} aria-hidden="true" /> Cerrar
        </button></form>
      </div>
      {open && <CoverageContents matches={matches} videoIds={videoIds} onSelect={match => {
        dialog.current?.close();
        onSelect(match);
      }} />}
    </dialog>
  </>;
}
