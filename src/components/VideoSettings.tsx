import { ArrowDown, ArrowUp, ClipboardCopy, Clock, FolderOpen, Link2, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { getReplayReferences } from '../services/historyService';
import type { Match, MatchEvent, VideoPart, VideoSource } from '../types';
import { formatClock, matchMinute, parseClock, periodLabels } from '../utils/matches';
import { appendParts, capturePlaylist, parseReferenceClock, parseVideoList, synchronizeFromGoals } from '../utils/video';

interface Props {
  match: Match;
  source: VideoSource;
  part?: VideoPart;
  event?: MatchEvent;
  now: () => number;
  save: (source: VideoSource) => void;
  addFiles: (files: File[]) => Promise<void>;
  close: () => void;
}

export function VideoSettings({ match, source, part, event, now, save, addFiles, close }: Props) {
  const [input, setInput] = useState('');
  const [page, setPage] = useState(match.replayPage ?? '');
  const [period, setPeriod] = useState(event?.period ?? 1);
  const [matchClock, setMatchClock] = useState('');
  const [position, setPosition] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const periods = [...new Set([1, 2, ...match.events.map(item => item.period)])].sort();

  async function sync(next: VideoSource, pageUrl: string) {
    const { references, partCount } = await getReplayReferences(pageUrl);
    const aligned = synchronizeFromGoals(next, match.events, references);
    save(aligned.source);
    const parts = partCount ? ` La ficha informa ${partCount} archivos y hay ${next.parts.length} asociados.` : '';
    setMessage(aligned.matched
      ? `${aligned.matched} goles alineados y ${aligned.estimated} referencias estimadas por período o parte.` + parts
      : 'No hay goles que coincidan con los identificadores de las partes cargadas.' + parts);
  }

  async function importParts(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const imported = parseVideoList(input);
      const parts = appendParts(source.parts, imported.parts);
      const next = { ...source, parts };
      save(next);
      setInput('');
      if (imported.page) {
        setPage(imported.page);
        await sync(next, imported.page);
      } else setMessage(`${parts.length - source.parts.length} partes agregadas. Hay ${parts.length} en la grabación.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : 'No se pudo importar la grabación.'); }
    finally { setBusy(false); }
  }

  function reorder(index: number, step: number) {
    const parts = [...source.parts];
    const next = index + step;
    if (next < 0 || next >= parts.length) return;
    [parts[index], parts[next]] = [parts[next], parts[index]];
    save({ ...source, parts: parts.map((item, position) => position === index || position === next || position === Math.max(index, next) + 1
      ? { ...item, continuous: false } : item) });
  }

  function remove(id: string) {
    const index = source.parts.findIndex(item => item.id === id);
    save({
      parts: source.parts.flatMap((item, position) => item.id === id ? [] : [position === index + 1 ? { ...item, continuous: false } : item]),
      anchors: source.anchors.filter(anchor => anchor.partId !== id),
      cues: Object.fromEntries(Object.entries(source.cues ?? {}).filter(([, cue]) => cue.partId !== id)),
    });
  }

  function anchorTo(seconds: number, clock: number, targetPeriod: number) {
    if (!part || !Number.isFinite(seconds) || seconds < 0 || (part.duration !== undefined && seconds >= part.duration)) {
      setMessage('Elegí una parte y un tiempo dentro de su duración.');
      return;
    }
    const anchors = source.anchors.filter(anchor => !(anchor.period === targetPeriod && anchor.partId === part.id &&
      (anchor.clock === clock || anchor.estimated)));
    save({ ...source, anchors: [...anchors, { partId: part.id, period: targetPeriod, clock, seconds }] });
    setMessage('Referencia guardada.');
  }

  return <section className="video-settings">
    <div className="settings-heading"><h2>Grabación y sincronización</h2><button type="button" className="small-button" onClick={close}>Cerrar</button></div>
    {match.replay && source.parts.every(item => !match.replay?.parts.some(preset => preset.url === item.url)) && <button type="button" className="small-button"
      onClick={() => {
        if (source.parts.length && !window.confirm('¿Usar la lista del catálogo en lugar de las partes guardadas para este partido?')) return;
        if (match.replay) save(match.replay);
      }}>Usar grabación del catálogo</button>}
    <form className="video-import" onSubmit={importParts}>
      <label>Partes para importar<textarea value={input} onChange={event => setInput(event.target.value)} rows={3} required
        placeholder="Pegá una lista del reproductor, una captura HAR o una URL por línea." /></label>
      <div className="settings-actions">
        <label className="file-button"><FolderOpen size={15} /> Agregar archivos<input type="file" multiple accept="video/*" disabled={busy} onChange={async event => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = '';
          if (!files.length) return;
          setBusy(true);
          try { await addFiles(files); setMessage(`${files.length} archivos agregados.`); }
          catch { setMessage('No se pudieron guardar los archivos en el navegador.'); }
          finally { setBusy(false); }
        }} /></label>
        <button type="submit" className="primary-button" disabled={busy}><Link2 size={15} /> Importar partes</button>
      </div>
    </form>
    <details className="capture-help"><summary>Copiar todas las partes que expone JW Player</summary>
      <p>Arrastrá «Capturar lista JW» a la barra de marcadores. También podés crear un marcador y pegar el código en su campo URL. En la ficha abierta en Chrome, ejecutá el marcador y pegá la lista acá.</p>
      <button type="button" draggable onDragStart={event => { event.dataTransfer.setData('text/uri-list', capturePlaylist); event.dataTransfer.setData('text/plain', capturePlaylist); }}
        className="small-button"><ClipboardCopy size={14} /> Capturar lista JW</button>
      <button type="button" className="small-button" onClick={() => void navigator.clipboard.writeText(capturePlaylist).then(
        () => setMessage('Código del marcador copiado.'), () => setMessage('No se pudo copiar el marcador.'))}>Copiar código</button>
    </details>
    {source.parts.length > 0 && <ol className="video-part-edit">{source.parts.map((item, index) => <li key={item.id}>
      <span title={item.fileName ?? item.url}>Parte {index + 1} {item.label || item.fileName || (item.mediaId && '· ' + item.mediaId)}</span>
      {index > 0 && <label><input type="checkbox" checked={Boolean(item.continuous)} onChange={change =>
        save({ ...source, parts: source.parts.map(candidate => candidate.id === item.id ? { ...candidate, continuous: change.target.checked } : candidate) })} /> Continúa sin corte</label>}
      <button type="button" aria-label={`Subir parte ${index + 1}`} disabled={!index || busy} onClick={() => reorder(index, -1)}><ArrowUp size={14} /></button>
      <button type="button" aria-label={`Bajar parte ${index + 1}`} disabled={index === source.parts.length - 1 || busy} onClick={() => reorder(index, 1)}><ArrowDown size={14} /></button>
      <button type="button" aria-label={`Quitar parte ${index + 1}`} disabled={busy} onClick={() => remove(item.id)}><Trash2 size={14} /></button>
    </li>)}</ol>}
    <form className="replay-sync" onSubmit={async form => {
      form.preventDefault(); setBusy(true);
      try { await sync(source, page); }
      catch (error) { setMessage(error instanceof Error ? error.message : 'No se pudo consultar la ficha.'); }
      finally { setBusy(false); }
    }}>
      <label>Ficha de Footballia<input type="url" value={page} onChange={change => setPage(change.target.value)} placeholder="https://footballia.eu/matches/…" required /></label>
      <button className="small-button" disabled={busy || !source.parts.length}><Clock size={15} /> Sincronizar con goles</button>
    </form>
    {source.parts.length > 0 && <div className="video-anchor-editor">
      <h3>Ajustar con una referencia del reloj</h3>
      <p>Usá cualquier momento que muestre el reloj del partido. Para corregir un corte, agregá otra referencia después del corte.</p>
      <form className="video-anchor-fields" onSubmit={form => {
        form.preventDefault();
        const clock = parseReferenceClock(matchClock, period);
        const seconds = position.trim() ? parseClock(position) : now();
        if (clock === undefined || seconds === undefined) { setMessage('Revisá el reloj del partido y el tiempo de la parte.'); return; }
        anchorTo(seconds, clock, period);
      }}>
        <label>Período<select value={period} onChange={change => setPeriod(Number(change.target.value))}>{periods.map(item => <option key={item} value={item}>{periodLabels[item]}</option>)}</select></label>
        <label>Reloj del partido<input placeholder={period === 2 ? '45:00' : 'mm:ss'} value={matchClock} onChange={change => setMatchClock(change.target.value)} required /></label>
        <label>Tiempo de la parte<input placeholder="Usar posición actual" value={position} onChange={change => setPosition(change.target.value)} /></label>
        <button className="small-button" disabled={!part || busy}>Guardar referencia</button>
      </form>
      {event && <button className="small-button" disabled={!part || busy} onClick={() => anchorTo(now(), event.time, event.period)}>
        Usar jugada seleccionada ({matchMinute(event)})
      </button>}
      {source.anchors.length > 0 && <ul className="anchor-list">{source.anchors.map((anchor, index) => <li key={anchor.partId + ':' + anchor.period + ':' + anchor.clock}>
        {periodLabels[anchor.period]} · Parte {source.parts.findIndex(item => item.id === anchor.partId) + 1} · {formatClock(anchor.seconds)}{anchor.estimated && ' · Estimada'}
        <button type="button" className="small-button" aria-label="Quitar referencia" onClick={() => save({ ...source, anchors: source.anchors.filter((_, position) => position !== index) })}><Trash2 size={13} /></button>
      </li>)}</ul>}
    </div>}
    {message && <p className="video-notice" role="status">{message}</p>}
  </section>;
}
