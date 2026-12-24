import { ArrowLeft, BarChart3, Database, FileText, Goal, ListFilter, LoaderCircle, SearchX, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CatalogCoverage } from './components/CatalogCoverage';
import { Faq } from './components/Faq';
import { FilterPanel } from './components/Filters';
import { MatchDetails } from './components/MatchDetails';
import { MatchList } from './components/MatchList';
import { Summary } from './components/Summary';
import { VideoWindow } from './components/VideoWindow';
import { useArchive } from './hooks/useArchive';
import { formatNumber } from './utils/matches';
import { importVideoManifest } from './services/videoService';

const readRoute = () => {
  const hash = window.location.hash.slice(1);
  return hash.startsWith('video?') ? new URLSearchParams(hash.slice(6)) : null;
};

export default function App() {
  const archive = useArchive();
  const [route, setRoute] = useState(readRoute);
  const [selectedId, setSelectedId] = useState('3869685');
  const [mode, setMode] = useState<'match' | 'summary'>('match');
  const [mobileDetail, setMobileDetail] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [importStatus, setImportStatus] = useState('');
  const selected = archive.results.find(match => match.id === selectedId) ?? archive.results[0];

  useEffect(() => {
    const read = () => setRoute(readRoute());
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);
  useEffect(() => {
    if (!filterOpen) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFilterOpen(false);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [filterOpen]);

  if (archive.loading || archive.error) return <main className="app-status">
    {archive.loading ? <><LoaderCircle className="spinner" size={26} />Cargando el archivo…</> : <>
      <SearchX size={28} /><strong>{archive.error}</strong><button className="small-button" onClick={() => window.location.reload()}>Reintentar</button>
    </>}
  </main>;
  if (route) {
    const match = archive.matches.find(item => item.id === route.get('match'));
    const event = match?.events.find(item => item.id === route.get('event'));
    return match ? <VideoWindow key={match.id + ':' + (event?.id ?? '')} match={match} event={event} />
      : <main className="app-status"><SearchX size={28} />El partido no está en el catálogo.<a href={window.location.pathname}>Volver al archivo</a></main>;
  }

  const show = (next: 'match' | 'summary') => {
    setMode(next);
    if (next === 'summary') setMobileDetail(true);
  };
  return <div className="app">
    <header className="site-header">
      <div className="brand"><span className="brand-icon"><Goal size={23} strokeWidth={1.9} /></span>
        <div><strong>Archivo de Cancha</strong><span>Videoteca y análisis de fútbol</span></div>
      </div>
      <div className="header-status"><Database size={15} /><span>{formatNumber(archive.matches.length)} partidos en el archivo</span></div>
    </header>
    <main className="app-main">
      <div className="workspace-heading">
        <div><h1>Explorador de partidos</h1><p>Buscá encuentros, analizá jugadas y navegá sus grabaciones.</p></div>
        <div className="workspace-actions">
          <CatalogCoverage matches={archive.matches} videoIds={archive.internalVideoIds} onSelect={match => {
            if (!archive.results.some(result => result.id === match.id)) archive.clear();
            setSelectedId(match.id);
            setMode('match');
            setMobileDetail(true);
          }} />
          <Faq />
          <label className="small-button bulk-import"><Upload size={15} /> Importar videos
            <input type="file" accept=".json,application/json" onChange={async change => {
              const file = change.target.files?.[0];
              change.target.value = '';
              if (!file) return;
              try { setImportStatus(`Grabaciones importadas para ${importVideoManifest(await file.text(), archive.matches)} partidos.`); }
              catch (error) { setImportStatus(error instanceof Error ? error.message : 'No se pudo importar el archivo.'); }
            }} />
          </label>
          <button className="small-button mobile-only" onClick={() => setFilterOpen(true)}><ListFilter size={16} /> Filtros</button>
          <nav className="view-toggle" aria-label="Modo de vista">
            <button aria-pressed={mode === 'match'} className={mode === 'match' ? 'active' : ''} onClick={() => { show('match'); setMobileDetail(false); }}><FileText size={15} /> Ficha</button>
            <button aria-pressed={mode === 'summary'} className={mode === 'summary' ? 'active' : ''} onClick={() => show('summary')}><BarChart3 size={15} /> Resumen</button>
          </nav>
        </div>
      </div>
      {importStatus && <p className="bulk-status" role="status">{importStatus}</p>}
      <div className={'workspace' + (mobileDetail ? ' mobile-detail' : '')}>
        {filterOpen && <button className="drawer-overlay" aria-label="Cerrar filtros" onClick={() => setFilterOpen(false)} />}
        <div className={'filters-slot' + (filterOpen ? ' drawer-open' : '')}>
          <FilterPanel options={archive.options} filters={archive.filters} change={archive.changeFilter} clear={archive.clear} close={() => setFilterOpen(false)} />
        </div>
        <div className="results-slot"><MatchList matches={archive.results} selected={selected?.id}
          select={match => { setSelectedId(match.id); setMode('match'); setMobileDetail(true); }} filters={archive.filters}
          remove={key => archive.changeFilter(key, '')} clear={archive.clear} sort={archive.sort} setSort={archive.setSort} videoIds={archive.internalVideoIds} /></div>
        <div className="detail-slot">
          <button className="back-results small-button mobile-only" onClick={() => setMobileDetail(false)}><ArrowLeft size={15} /> Volver a los resultados</button>
          {mode === 'summary' ? <Summary key={JSON.stringify(archive.filters)} matches={archive.results} filters={archive.filters} />
            : selected ? <MatchDetails key={selected.id} match={selected} hasVideo={archive.internalVideoIds.has(selected.id)} />
              : <div className="empty panel detail-empty"><SearchX size={28} /><strong>No hay partidos para mostrar</strong><button className="text-button" onClick={archive.clear}>Limpiar filtros</button></div>}
        </div>
      </div>
    </main>
  </div>;
}
