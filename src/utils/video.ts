import type { MatchEvent, ReplayReference, VideoAnchor, VideoPart, VideoPoint, VideoSource } from '../types';
import { normalize, parseClock } from './matches';

type ImportedPart = Pick<VideoPart, 'url' | 'mediaId' | 'label' | 'duration' | 'continuous'>;

export const capturePlaylist = `javascript:(async()=>{const p=typeof jwplayer==='function'?jwplayer():null;const items=p?.getPlaylist?.()??[];const parts=items.flatMap(i=>{const s=[...(i.sources??[]),i].find(s=>typeof s.file==='string'&&/\\.(mp4|webm)(?:[?#]|$)/i.test(s.file));return s?[{url:new URL(s.file,location.href).href,mediaId:i.mediaid,label:i.title,duration:i.duration>0?i.duration:undefined}]:[]});if(!parts.length){alert('El reproductor no expuso una lista MP4 o WebM.');return}const text=JSON.stringify({page:location.origin+location.pathname,parts});try{await navigator.clipboard.writeText(text);alert(parts.length+' partes copiadas. Pegalas en Archivo de Cancha.')}catch{prompt('Copiá la lista de partes',text)}})()`;

export function readUrl(value: string) {
  const url = new URL(value.trim());
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error('Usá URLs HTTP o HTTPS sin credenciales.');
  return url.href;
}

function numericPart(url: string) {
  const file = decodeURIComponent(new URL(url).pathname.split('/').at(-1) ?? '');
  const match = file.match(/^(.*?)[_ .-](\d+)\.(mp4|webm)$/i);
  return match ? { stem: match[1], number: Number(match[2]) } : undefined;
}

export function parseVideoList(text: string): { parts: ImportedPart[]; page?: string } {
  const raw = text.trim();
  let parts: ImportedPart[];
  let page: string | undefined;
  if (raw.startsWith('{') || raw.startsWith('[')) {
    const json = JSON.parse(raw);
    if (Array.isArray(json?.log?.entries)) {
      type HarEntry = { request?: { url?: string }; response?: { status?: number } };
      const entries: HarEntry[] = json.log.entries;
      const pages = new Set(entries.map(entry => entry.request?.url).filter((url): url is string =>
        typeof url === 'string' && /^https:\/\/(?:www\.)?footballia\.(?:net|eu)\/(?:matches|es\/partidos-completos)\/[\w-]+\/?$/.test(url)));
      if (pages.size === 1) page = [...pages][0];
      const urls = entries.flatMap(entry => {
        const url = entry.request?.url;
        return url && /\.(mp4|webm)(?:[?#]|$)/i.test(url) && (entry.response?.status ?? 0) >= 200 && (entry.response?.status ?? 0) < 300 ? [url] : [];
      });
      const numbered = [...new Set(urls)].map(url => ({ url, order: numericPart(url) }));
      if (numbered.length > 1 && numbered.some(item => !item.order || item.order.stem !== numbered[0].order?.stem)) {
        throw new Error('La captura tiene videos de distintos archivos o partidos. Exportá solo las solicitudes de esta grabación.');
      }
      parts = numbered.sort((a, b) => (a.order?.number ?? 0) - (b.order?.number ?? 0)).map(item => ({ url: item.url }));
    } else {
      const entries = Array.isArray(json) ? json : json.parts;
      if (!Array.isArray(entries)) throw new Error('El JSON debe incluir una lista parts o ser una captura HAR.');
      page = typeof json.page === 'string' ? readUrl(json.page) : undefined;
      parts = entries.map((entry: unknown) => {
        if (typeof entry === 'string') return { url: entry };
        if (!entry || typeof entry !== 'object' || !('url' in entry) || typeof entry.url !== 'string') throw new Error('Cada parte debe incluir una URL.');
        return {
          url: entry.url,
          mediaId: 'mediaId' in entry && ['number', 'string'].includes(typeof entry.mediaId) ? String(entry.mediaId) : undefined,
          label: 'label' in entry && typeof entry.label === 'string' ? entry.label : undefined,
          duration: 'duration' in entry && typeof entry.duration === 'number' && Number.isFinite(entry.duration) && entry.duration > 0 ? entry.duration : undefined,
          continuous: 'continuous' in entry && entry.continuous === true,
        };
      });
    }
  } else {
    parts = raw.split(/\r?\n/).filter(line => line.trim()).map(url => ({ url }));
  }
  const unique = new Map<string, ImportedPart>();
  for (const part of parts) {
    const url = readUrl(part.url ?? '');
    const parsed = new URL(url);
    const sourceId = /^videos\.footballia\.(?:net|eu)$/.test(parsed.hostname)
      ? parsed.pathname.match(/^\/uploads\/video\/source_file\/(\d+)\//)?.[1] : undefined;
    if (!unique.has(url)) unique.set(url, { ...part, url, mediaId: part.mediaId ?? sourceId });
  }
  if (!unique.size) throw new Error('La lista no contiene videos.');
  return { parts: [...unique.values()], page };
}

export function appendParts(existing: VideoPart[], incoming: ImportedPart[]): VideoPart[] {
  const byUrl = new Map(incoming.map(part => [part.url, part]));
  const retained = existing.map(part => {
    const next = part.url && byUrl.get(part.url);
    if (!next) return part;
    byUrl.delete(part.url);
    return { ...part, mediaId: next.mediaId ?? part.mediaId, duration: next.duration ?? part.duration, label: next.label || part.label };
  });
  return [...retained, ...[...byUrl.values()].map(part => ({ ...part, id: crypto.randomUUID(), kind: 'url' as const }))];
}

export function locateVideo(event: MatchEvent, source: VideoSource): VideoPoint | undefined {
  const cue = source.cues?.[event.id];
  const cuePart = cue && source.parts.find(part => part.id === cue.partId);
  if (cue && cuePart && (!cuePart.duration || cue.seconds < cuePart.duration)) return cue;
  const anchors = source.anchors.filter(anchor => anchor.period === event.period).sort((a, b) => a.clock - b.clock);
  const anchor = [...anchors].reverse().find(item => item.clock <= event.time) ?? anchors[0];
  if (!anchor) return undefined;
  let index = source.parts.findIndex(part => part.id === anchor.partId);
  let seconds = anchor.seconds + event.time - anchor.clock;
  if (seconds < 0) {
    const previous = source.parts[index - 1];
    if (!source.parts[index]?.continuous || !previous?.duration || previous.duration + seconds < 0) return undefined;
    index -= 1;
    seconds += previous.duration;
  }
  while (index >= 0 && index < source.parts.length) {
    const part = source.parts[index];
    if (!part.duration || seconds < part.duration) return { partId: part.id, seconds };
    if (!source.parts[index + 1]?.continuous) return undefined;
    seconds -= part.duration;
    index += 1;
  }
  return undefined;
}

export function parseReferenceClock(value: string, period: number) {
  const seconds = parseClock(value);
  if (seconds === undefined) return undefined;
  const offset = [0, 0, 45 * 60, 90 * 60, 105 * 60, 0][period] ?? 0;
  return seconds >= offset ? seconds - offset : undefined;
}

function sameScorer(eventName: string, label?: string) {
  if (!label) return true;
  const words = (value: string) => normalize(value).replace(/[^a-z0-9\s]/g, ' ').trim().split(/\s+/);
  const actual = words(eventName);
  const reference = words(label);
  if (actual.join(' ').includes(reference.join(' '))) return true;
  const [initial, ...surname] = reference;
  return initial.length === 1 && surname.length > 0 && actual[0]?.startsWith(initial) &&
    actual.slice(-surname.length).join(' ') === surname.join(' ');
}

export function synchronizeFromGoals(source: VideoSource, events: MatchEvent[], refs: ReplayReference[]) {
  const cues: Record<string, VideoPoint> = { ...source.cues };
  const automatic = new Map<string, VideoAnchor[]>();
  const used = new Set<string>();
  let matched = 0;
  for (const ref of refs) {
    const part = source.parts.find(item => item.mediaId === ref.mediaId);
    if (!part || (part.duration && ref.seconds >= part.duration)) continue;
    if (!ref.side) {
      automatic.set('5:' + part.id, [{ period: 5, clock: 0, partId: part.id, seconds: ref.seconds, estimated: true }]);
      continue;
    }
    const minute = ref.minute;
    if (minute === undefined) continue;
    const candidates = events.filter(event => event.type === 'goal' && event.period < 5 && !used.has(event.id) && event.side === ref.side &&
      Math.abs(event.minute + 1 - minute) <= 1 && sameScorer(event.player, ref.player));
    const goal = candidates.find(event => event.minute + 1 === minute) ?? candidates[0];
    if (!goal) continue;
    used.add(goal.id);
    matched++;
    cues[goal.id] = { partId: part.id, seconds: ref.seconds };
    const group = goal.period + ':' + part.id;
    const anchors = automatic.get(group) ?? [];
    anchors.push({ period: goal.period, clock: goal.time, partId: part.id, seconds: ref.seconds, estimated: true });
    automatic.set(group, anchors);
  }
  let anchors = [...source.anchors];
  for (const group of automatic.values()) {
    const first = group[0];
    const offsets = group.map(anchor => anchor.seconds - anchor.clock).sort((a, b) => a - b);
    const sameRange = (anchor: VideoAnchor) => anchor.period === first.period && anchor.partId === first.partId;
    if ((offsets.at(-1) ?? offsets[0]) - offsets[0] > 20 || anchors.some(anchor => !anchor.estimated && sameRange(anchor))) continue;
    const offset = offsets.reduce((total, item) => total + item, 0) / offsets.length;
    const clock = Math.min(...group.map(anchor => anchor.clock));
    anchors = anchors.filter(anchor => !anchor.estimated || !sameRange(anchor));
    anchors.push({ ...first, clock, seconds: Math.max(0, clock + offset) });
  }
  return { source: { ...source, anchors, cues }, matched, estimated: anchors.filter(anchor => anchor.estimated).length };
}
