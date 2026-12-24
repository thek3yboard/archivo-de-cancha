import { ArrowLeft, ChevronLeft, ChevronRight, Expand, Film, Pause, Play, RotateCcw, Settings2, SkipBack, SkipForward, Volume2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { usePartUrl, useVideoSource } from '../hooks/useVideoSource';
import { completeCatalogRecording } from '../services/videoService';
import type { Match, MatchEvent, VideoPoint } from '../types';
import { eventLabels, formatClock, matchMinute, periodLabels, videoWindowName } from '../utils/matches';
import { locateVideo } from '../utils/video';
import { VideoSettings } from './VideoSettings';

export function VideoWindow({ match, event }: { match: Match; event?: MatchEvent }) {
  const { source, save, updateDuration, addFiles } = useVideoSource(match);
  const videoRef = useRef<HTMLVideoElement>(null);
  const playerRef = useRef<HTMLDivElement>(null);
  const playNext = useRef(false);
  const pending = useRef<VideoPoint | undefined>(undefined);
  const [settings, setSettings] = useState(!source.parts.length);
  const [chosenId, setChosenId] = useState('');
  const [duration, setDuration] = useState(0);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(1);
  const [rate, setRate] = useState(1);
  const [showShots, setShowShots] = useState(false);
  const [playbackError, setPlaybackError] = useState('');
  const [retry, setRetry] = useState(0);
  const [activeEvent, setActiveEvent] = useState(event);
  const located = activeEvent ? locateVideo(activeEvent, source) : undefined;
  const part = source.parts.find(item => item.id === (chosenId || located?.partId)) ?? source.parts[0];
  const index = source.parts.findIndex(item => item.id === part?.id);
  const { url, error } = usePartUrl(match.id, part);
  const markers = match.events.filter(item => showShots || item.type === 'goal' || item.type === 'red' || item.type === 'yellow');
  const usableDuration = Number.isFinite(duration) ? duration : 0;
  const completedSource = match.replay && completeCatalogRecording(source, match.replay);
  const missingParts = completedSource ? completedSource.parts.length - source.parts.length : 0;
  const locationId = located?.partId;
  const locationSeconds = located && Math.max(0, located.seconds - (activeEvent && source.cues?.[activeEvent.id] ? 0 : 4));

  useEffect(() => {
    document.title = match.home.name + ' – ' + match.away.name + ' | Reproductor';
    return () => { document.title = 'Archivo de Cancha'; };
  }, [match.home.name, match.away.name]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !locationId || locationSeconds === undefined || locationId !== part?.id || chosenId) return;
    const seek = () => {
      if (locationSeconds >= video.duration) {
        setPlaybackError('El timestamp calculado queda fuera de esta parte. Revisá la sincronización.');
        return;
      }
      video.currentTime = locationSeconds;
    };
    if (video.readyState) seek();
    else video.addEventListener('loadedmetadata', seek, { once: true });
    return () => video.removeEventListener('loadedmetadata', seek);
  }, [locationId, locationSeconds, part?.id, url, chosenId, retry]);

  function jump(seconds: number) {
    const video = videoRef.current;
    if (video && Number.isFinite(video.duration)) video.currentTime = Math.max(0, Math.min(video.duration, seconds));
  }

  function switchPart(partId: string, start = 0, resume = playing) {
    if (part?.id === partId) { jump(start); return; }
    setChosenId(partId);
    setPlaybackError(''); setTime(0); setDuration(0); setPlaying(false);
    pending.current = { partId, seconds: start };
    playNext.current = resume;
  }

  function selectEvent(item: MatchEvent) {
    setActiveEvent(item);
    const point = locateVideo(item, source);
    if (point) switchPart(point.partId, Math.max(0, point.seconds - (source.cues?.[item.id] ? 0 : 4)));
    else setSettings(true);
  }

  function togglePlayback() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) void video.play().catch(() => setPlaybackError('El navegador no pudo iniciar la reproducción.'));
    else video.pause();
  }

  function toggleFullscreen() {
    const player = playerRef.current;
    if (!player) return;
    const request = document.fullscreenElement === player ? document.exitFullscreen() : player.requestFullscreen();
    void request.catch(() => undefined);
  }

  function back() {
    if (window.name === videoWindowName(match.id) && window.opener) window.close();
    if (!window.closed) window.location.hash = '';
  }

  return <main className="video-page">
    <header className="video-header">
      <button className="icon-button" aria-label="Volver al archivo" onClick={back}><ArrowLeft size={19} /></button>
      <div><h1>{match.home.name} <span>vs.</span> {match.away.name}</h1>
        <p>{match.competition} {match.season}{activeEvent && ' · ' + eventLabels[activeEvent.type] + ' · ' + matchMinute(activeEvent) + ' · ' + activeEvent.player}</p></div>
      <button className="small-button" onClick={() => setSettings(!settings)}><Settings2 size={16} /> Grabación y tiempos</button>
    </header>
    <div className="video-shell">
      {source.parts.length > 0 && <div className="video-parts" aria-label="Partes de la grabación">
        <button className="small-button" disabled={index <= 0} onClick={() => switchPart(source.parts[index - 1].id)}><ChevronLeft size={15} /> Anterior</button>
        <label>Parte <select aria-label="Parte de la grabación" value={part?.id ?? ''} onChange={change => switchPart(change.target.value)}>
          {source.parts.map((item, i) => <option key={item.id} value={item.id}>{i + 1} de {source.parts.length}{item.label || item.fileName ? ' · ' + (item.label ?? item.fileName) : ''}</option>)}
        </select></label>
        {completedSource && <button type="button" className="small-button" onClick={() => save(completedSource)}>
          {missingParts === 1 ? 'Agregar 1 parte del catálogo' : `Agregar ${missingParts} partes del catálogo`}
        </button>}
        <button className="small-button" disabled={index >= source.parts.length - 1} onClick={() => switchPart(source.parts[index + 1].id)}>Siguiente <ChevronRight size={15} /></button>
      </div>}
      <div className="video-player" ref={playerRef}>
        {url && part ? <video key={part.id + ':' + url + ':' + retry} ref={videoRef} src={url} playsInline preload="metadata"
          onLoadedMetadata={load => {
            const video = load.currentTarget;
            setDuration(video.duration); setPlaybackError('');
            updateDuration(part.id, video.duration);
            video.volume = volume; video.playbackRate = rate;
            if (pending.current?.partId === part.id) {
              const target = pending.current.seconds;
              pending.current = undefined;
              if (target < video.duration) video.currentTime = target;
              else setPlaybackError('El timestamp queda fuera de esta parte.');
            }
            if (playNext.current) {
              playNext.current = false;
              void video.play().catch(() => setPlaying(false));
            }
          }}
          onEnded={() => {
            const next = source.parts[index + 1];
            if (next) switchPart(next.id, 0, true);
            else setPlaying(false);
          }}
          onTimeUpdate={change => setTime(change.currentTarget.currentTime)}
          onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
          onVolumeChange={change => setVolume(change.currentTarget.volume)}
          onRateChange={change => setRate(change.currentTarget.playbackRate)}
          onError={() => setPlaybackError('No se pudo reproducir esta parte. Comprobá la URL o elegí otro archivo.')} />
          : <div className="video-placeholder"><Film size={34} /><strong>{part ? 'Cargando parte…' : 'Vinculá una grabación para reproducir el partido'}</strong></div>}
        {url && <div className="player-controls">
          <div className="video-scrubber">
            <div className="video-markers">{usableDuration > 0 && markers.map(item => {
              const point = locateVideo(item, source);
              return point && point.partId === part?.id && point.seconds < usableDuration && <button key={item.id}
                className={'video-marker ' + item.type} style={{ left: point.seconds / usableDuration * 100 + '%' }}
                title={matchMinute(item) + ' · ' + item.player} aria-label={matchMinute(item) + ' ' + item.player} onClick={() => selectEvent(item)} />;
            })}</div>
            <input type="range" aria-label="Posición de video" min={0} max={usableDuration || 1} step={0.1} value={Math.min(time, usableDuration)} disabled={!usableDuration}
              onChange={change => jump(change.target.valueAsNumber)} />
          </div>
          <div className="player-buttons">
            <button aria-label="Retroceder 10 segundos" onClick={() => jump(time - 10)}><SkipBack size={17} /></button>
            <button aria-label="Retroceder 5 segundos" onClick={() => jump(time - 5)}><ChevronLeft size={17} />5</button>
            <button aria-label={playing ? 'Pausar' : 'Reproducir'} onClick={togglePlayback}>{playing ? <Pause size={18} /> : <Play size={18} />}</button>
            <button aria-label="Avanzar 5 segundos" onClick={() => jump(time + 5)}>5<ChevronRight size={17} /></button>
            <button aria-label="Avanzar 10 segundos" onClick={() => jump(time + 10)}><SkipForward size={17} /></button>
            <span className="video-time">{formatClock(time)} / {formatClock(duration)}</span>
            <label className="video-shots"><input type="checkbox" checked={showShots} onChange={change => setShowShots(change.target.checked)} /> Ocasiones</label>
            <select aria-label="Velocidad" value={rate} onChange={change => {
              setRate(Number(change.target.value)); if (videoRef.current) videoRef.current.playbackRate = Number(change.target.value);
            }}>{[0.5, 0.75, 1, 1.25, 1.5, 2].map(speed => <option key={speed} value={speed}>{speed}×</option>)}</select>
            <label className="volume"><Volume2 size={16} /><input type="range" min={0} max={1} step={0.05} aria-label="Volumen" value={volume}
              onChange={change => { if (videoRef.current) videoRef.current.volume = change.target.valueAsNumber; }} /></label>
            <button aria-label="Alternar pantalla completa" onClick={toggleFullscreen}><Expand size={16} /></button>
          </div>
        </div>}
      </div>
      {(error || playbackError) && <div className="video-error video-error-actions" role="alert">
        <span>{error || playbackError}</span>
        {playbackError && url && <button className="small-button" onClick={() => {
          setPlaybackError(''); setTime(0); setDuration(0); setPlaying(false); setRetry(value => value + 1);
        }}><RotateCcw size={14} /> Reintentar</button>}
      </div>}
      {activeEvent && !located && <p className="video-notice">Falta una referencia para esta jugada de {periodLabels[activeEvent.period].toLowerCase()}.</p>}
      {settings && <VideoSettings match={match} source={source} part={part} event={activeEvent} now={() => videoRef.current?.currentTime ?? 0}
        save={save} addFiles={addFiles} close={() => setSettings(false)} />}
      {match.events.length > 0 && <section className="video-events"><h2>Jugadas</h2>{markers.map(item => <button key={item.id} className={item.id === activeEvent?.id ? 'active' : ''}
        onClick={() => selectEvent(item)}>
        <span className={'event-dot ' + item.type} /><b>{matchMinute(item)}</b>{item.player}<span>{eventLabels[item.type]}</span></button>)}</section>}
    </div>
  </main>;
}
