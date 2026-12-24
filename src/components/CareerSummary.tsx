import { Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { getHistory, searchHistory } from '../services/historyService';
import type { HistoryCandidate, HistoryKind, HistoryMetric, HistoryRecord } from '../types';
import { formatNumber } from '../utils/matches';

const fields: Record<HistoryKind, [HistoryMetric, string][]> = {
  player: [['played', 'Partidos'], ['goals', 'Goles'], ['assists', 'Asistencias'], ['yellow', 'Amarillas'], ['red', 'Expulsiones']],
  team: [['played', 'Partidos'], ['wins', 'Victorias'], ['draws', 'Empates'], ['losses', 'Derrotas'], ['goals', 'Goles a favor'], ['conceded', 'Goles en contra']],
};
const number = (value?: number) => value === undefined ? '—' : formatNumber(value);

export function CareerSummary({ initialName, initialKind }: { initialName: string; initialKind: HistoryKind }) {
  const [name, setName] = useState(initialName);
  const [kind, setKind] = useState(initialKind);
  const [lookup, setLookup] = useState(initialName ? { kind: initialKind, name: initialName } : undefined);
  const [selection, setSelection] = useState<{ kind: HistoryKind; id: string }>();
  const [candidates, setCandidates] = useState<HistoryCandidate[]>([]);
  const [record, setRecord] = useState<HistoryRecord>();
  const [busy, setBusy] = useState(Boolean(initialName));
  const [status, setStatus] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!lookup) return;
    const controller = new AbortController();
    searchHistory(lookup.kind, lookup.name, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      setCandidates(result.options);
      setStatus(result.options.length ? '' : 'No se encontraron coincidencias en la fuente.');
      setNote(result.note ?? '');
      if (result.options.length === 1) setSelection({ kind: lookup.kind, id: result.options[0].id });
      else setBusy(false);
    }).catch(error => {
      if (controller.signal.aborted) return;
      setStatus(error.message); setBusy(false);
    });
    return () => controller.abort();
  }, [lookup]);

  useEffect(() => {
    if (!selection) return;
    const controller = new AbortController();
    getHistory(selection.kind, selection.id, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      setRecord(result); setBusy(false);
    }).catch(error => {
      if (controller.signal.aborted) return;
      setStatus(error.message); setBusy(false);
    });
    return () => controller.abort();
  }, [selection]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    setStatus(''); setNote(''); setBusy(true); setCandidates([]); setRecord(undefined); setSelection(undefined);
    setLookup({ kind, name: name.trim() });
  }

  return <div className="summary-body history-body">
    <form className="history-search" onSubmit={submit}>
      <select aria-label="Tipo de historial" value={kind} onChange={event => setKind(event.target.value as HistoryKind)}>
        <option value="player">Jugador</option><option value="team">Equipo o selección</option>
      </select>
      <input type="search" aria-label="Nombre para buscar el historial" placeholder="Jugador, equipo o selección" value={name} onChange={event => setName(event.target.value)} required />
      <button className="primary-button"><Search size={15} /> Buscar</button>
    </form>
    {candidates.length > 1 && <label className="history-choice">Elegí una coincidencia
      <select value={selection?.id ?? ''} onChange={event => {
        setRecord(undefined); setStatus(''); setBusy(Boolean(event.target.value));
        setSelection(event.target.value && lookup ? { kind: lookup.kind, id: event.target.value } : undefined);
      }}><option value="">Seleccionar</option>{candidates.map(item => <option key={item.id} value={item.id}>{item.name}{item.detail && ' · ' + item.detail}</option>)}</select>
    </label>}
    {busy && <p role="status">Consultando historial…</p>}
    {status && <p role="status">{status}</p>}
    {note && <p className="coverage history-coverage">{note}</p>}
    {record && <>
      <div className="section-heading"><h3>{record.name}</h3><a href={record.sourceUrl} target="_blank" rel="noreferrer">{record.source}</a></div>
      {record.partial && <p className="coverage history-coverage"><strong>Historial parcial.</strong> {record.coverage}</p>}
      <div className="metrics">{fields[record.kind].map(([key, label]) => <div className="metric" key={key}>
        <strong>{number(record.totals[key])}</strong><span>{label}</span>
        {record.metricCoverage?.[key] && record.metricCoverage[key].rows < record.metricCoverage[key].total &&
          <small title="Registros de la fuente con este dato">{record.metricCoverage[key].rows}/{record.metricCoverage[key].total} registros</small>}
      </div>)}</div>
      <p className="coverage history-coverage">{!record.partial && record.coverage + ' '}El guion indica un dato no informado.</p>
      {record.rows.length > 0 && <div className="table-scroll"><table><thead><tr><th>{record.kind === 'player' ? 'Equipo' : 'Competición'}</th>
        {fields[record.kind].map(([key, label]) => <th key={key}>{label}</th>)}</tr></thead><tbody>
        {record.rows.map(row => <tr key={row.name}><th scope="row">{row.name}</th>{fields[record.kind].map(([key]) => <td key={key}>{number(row.totals[key])}</td>)}</tr>)}
      </tbody></table></div>}
    </>}
  </div>;
}
