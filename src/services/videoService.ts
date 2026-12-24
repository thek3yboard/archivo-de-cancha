import type { Anchors, Match, VideoSource } from '../types';
import { appendParts, parseVideoList } from '../utils/video';

const key = (id: string) => 'archivo-video:' + id;

export function listSavedVideoIds(): Set<string> {
  const ids = new Set<string>();
  try {
    for (let index = 0; index < localStorage.length; index++) {
      const stored = localStorage.key(index);
      if (!stored?.startsWith(key(''))) continue;
      const value = localStorage.getItem(stored);
      if (!value) continue;
      try {
        const record = JSON.parse(value);
        if (record.parts?.length || record.url || record.kind === 'file') ids.add(stored.slice(key('').length));
      } catch { continue; }
    }
  } catch { return ids; }
  return ids;
}

export function getVideoSource(match: Match): VideoSource | undefined {
  try {
    const saved = localStorage.getItem(key(match.id));
    if (saved) {
      const record = JSON.parse(saved) as VideoSource | { kind: 'url' | 'file'; url?: string; fileName?: string; anchors: Anchors };
      if ('parts' in record) return record;
      if (record.kind === 'file' || record.url) {
        return {
          parts: [{ id: 'legacy', kind: record.kind, url: record.url, fileName: record.fileName }],
          anchors: Object.entries(record.anchors).flatMap(([period, seconds]) => seconds === undefined
            ? [] : [{ partId: 'legacy', period: Number(period), clock: 0, seconds }]),
        };
      }
    }
  } catch {
    // The catalog URL remains usable when browser storage is disabled.
  }
  return match.replay ?? (match.videoUrl ? { parts: [{ id: 'catalog', kind: 'url', url: match.videoUrl }], anchors: [] } : undefined);
}

export function saveVideoSource(id: string, source: VideoSource): void {
  localStorage.setItem(key(id), JSON.stringify(source));
  window.dispatchEvent(new Event('archive-video-change'));
}

export function completeCatalogRecording(source: VideoSource, catalog: VideoSource): VideoSource | undefined {
  const savedByUrl = new Map(source.parts.filter(part => part.url).map(part => [part.url, part]));
  const matched = catalog.parts.filter(part => savedByUrl.has(part.url));
  if (!matched.length || matched.length === catalog.parts.length) return undefined;

  const ids = new Map<string, string>();
  const ordered = catalog.parts.map(part => {
    const saved = savedByUrl.get(part.url);
    ids.set(part.id, saved?.id ?? part.id);
    return saved ? { ...part, ...saved } : part;
  });
  const catalogUrls = new Set(catalog.parts.map(part => part.url).filter(Boolean));
  const parts = [...ordered, ...source.parts.filter(part => !catalogUrls.has(part.url))];
  const anchors = [...source.anchors];
  for (const anchor of catalog.anchors) {
    const partId = ids.get(anchor.partId);
    if (!partId || anchors.some(saved => saved.partId === partId && saved.period === anchor.period &&
      (saved.clock === anchor.clock || !saved.estimated))) continue;
    anchors.push({ ...anchor, partId });
  }
  const cues = { ...source.cues };
  for (const [eventId, cue] of Object.entries(catalog.cues ?? {})) {
    const partId = ids.get(cue.partId);
    if (partId && !cues[eventId]) cues[eventId] = { ...cue, partId };
  }
  return { parts, anchors, cues };
}

interface ManifestRow {
  matchId: string;
  parts: unknown[];
  anchors?: Array<{ part: number; period: number; clock?: number; seconds: number }>;
}

export function importVideoManifest(text: string, matches: Match[]) {
  const manifest = JSON.parse(text);
  if (!Array.isArray(manifest?.matches) || !manifest.matches.length) throw new Error('El JSON debe tener una lista matches.');
  const byId = new Map(matches.map(match => [match.id, match]));
  const staged = new Map<string, VideoSource>();
  for (const row of manifest.matches as ManifestRow[]) {
    const match = byId.get(String(row?.matchId));
    if (!match) throw new Error('El partido ' + String(row?.matchId) + ' no figura en el catálogo.');
    if (staged.has(match.id)) throw new Error('El manifiesto repite el partido ' + match.id + '.');
    const parsed = parseVideoList(JSON.stringify({ parts: row.parts }));
    if (parsed.parts.length !== row.parts.length) throw new Error('Hay partes repetidas en el partido ' + match.id + '.');
    const previous = getVideoSource(match) ?? { parts: [], anchors: [] };
    const parts = appendParts(previous.parts, parsed.parts).map(part => {
      const imported = parsed.parts.find(item => item.url === part.url && item.mediaId);
      return imported ? { ...part, mediaId: imported.mediaId } : part;
    });
    const anchors = [...previous.anchors];
    for (const anchor of row.anchors ?? []) {
      const part = parts.find(item => item.url === parsed.parts[anchor.part - 1]?.url && Boolean(item.url));
      const clock = anchor.clock ?? 0;
      if (!part || !Number.isInteger(anchor.period) || anchor.period < 1 || anchor.period > 5 ||
        !Number.isFinite(clock) || clock < 0 || !Number.isFinite(anchor.seconds) || anchor.seconds < 0 ||
        (part.duration !== undefined && anchor.seconds >= part.duration)) throw new Error('Referencia inválida para el partido ' + match.id + '.');
      const index = anchors.findIndex(item => item.partId === part.id && item.period === anchor.period && item.clock === clock);
      const next = { partId: part.id, period: anchor.period, clock, seconds: anchor.seconds };
      if (index === -1) anchors.push(next);
      else anchors[index] = next;
    }
    staged.set(match.id, { ...previous, parts, anchors });
  }

  const previousValues = new Map([...staged.keys()].map(id => [key(id), localStorage.getItem(key(id))]));
  const written: string[] = [];
  try {
    for (const [id, source] of staged) {
      localStorage.setItem(key(id), JSON.stringify(source));
      written.push(key(id));
    }
  } catch {
    for (const storageKey of written.reverse()) {
      const previous = previousValues.get(storageKey);
      if (previous == null) localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, previous);
    }
    throw new Error('No se pudo guardar el manifiesto en este navegador.');
  }
  window.dispatchEvent(new Event('archive-video-change'));
  return staged.size;
}

async function videoDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('archivo-de-cancha', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('videos');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function getVideoFile(id: string): Promise<File | undefined> {
  const db = await videoDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction('videos').objectStore('videos').get(id);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

export async function saveVideoFile(id: string, file: File): Promise<void> {
  const db = await videoDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('videos', 'readwrite');
      transaction.objectStore('videos').put(file, id);
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
      transaction.onerror = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}
