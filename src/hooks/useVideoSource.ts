import { useEffect, useState } from 'react';
import { getVideoFile, getVideoSource, saveVideoFile, saveVideoSource } from '../services/videoService';
import type { Match, VideoPart, VideoSource } from '../types';

const empty: VideoSource = { parts: [], anchors: [] };
const fileKey = (matchId: string, partId: string) => partId === 'legacy' ? matchId : matchId + ':' + partId;

export function useVideoSource(match: Match) {
  const [source, setSource] = useState(() => getVideoSource(match) ?? empty);

  function save(next: VideoSource) {
    saveVideoSource(match.id, next);
    setSource(next);
  }

  function updateDuration(partId: string, duration: number) {
    if (!Number.isFinite(duration) || duration <= 0 || source.parts.find(part => part.id === partId)?.duration === duration) return;
    const next = { ...source, parts: source.parts.map(part => part.id === partId ? { ...part, duration } : part) };
    try { save(next); } catch { setSource(next); }
  }

  async function addFiles(files: File[]) {
    const parts: VideoPart[] = [];
    for (const file of files) {
      const id = crypto.randomUUID();
      await saveVideoFile(fileKey(match.id, id), file);
      parts.push({ id, kind: 'file', fileName: file.name });
    }
    save({ ...source, parts: [...source.parts, ...parts] });
  }

  return { source, save, updateDuration, addFiles };
}

export function usePartUrl(matchId: string, part?: VideoPart) {
  const [file, setFile] = useState<{ id: string; url?: string; error?: string }>();
  const partId = part?.kind === 'file' ? part.id : undefined;
  useEffect(() => {
    if (!partId) return;
    let active = true;
    let url = '';
    getVideoFile(fileKey(matchId, partId)).then(contents => {
      if (!active) return;
      if (!contents) setFile({ id: partId, error: 'El archivo guardado no está disponible.' });
      else {
        url = URL.createObjectURL(contents);
        setFile({ id: partId, url });
      }
    }).catch(() => {
      if (active) setFile({ id: partId, error: 'El navegador no pudo abrir el archivo guardado.' });
    });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [matchId, partId]);
  const local = partId && file?.id === partId ? file : undefined;
  return { url: part?.url ?? local?.url ?? '', error: local?.error };
}
