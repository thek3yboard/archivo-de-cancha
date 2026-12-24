import { ServiceError } from './history.mjs';

function decode(text) {
  return text.replace(/&#(x[\da-f]+|\d+);/gi, (_, code) => String.fromCodePoint(code.startsWith('x') ? Number.parseInt(code.slice(1), 16) : Number(code)))
    .replace(/&(?:amp|apos|quot|lt|gt);/g, value => ({ '&amp;': '&', '&apos;': "'", '&quot;': '"', '&lt;': '<', '&gt;': '>' })[value]);
}

export function parseReplayHtml(html) {
  const references = [];
  const goalPattern = /<div class="goal (home|away)">[\s\S]*?<a data-video-id="(\d+)" data-video-start-position="(\d+)"[^>]*>([^<]+)<\/a>[\s\S]*?<span>(\d+)(?:\+(\d+))?(?:&#39;|’|')[\s\S]*?<\/div>/g;
  for (const match of html.matchAll(goalPattern)) {
    references.push({ side: match[1], mediaId: match[2], seconds: Number(match[3]), player: decode(match[4]),
      base: Number(match[5]), minute: Number(match[5]) + Number(match[6] ?? 0) });
  }
  const shootout = html.match(/class="penalty_shootout[^"]*"[^>]*>\s*<a data-video-id="(\d+)" data-video-start-position="(\d+)"/);
  if (shootout) references.push({ mediaId: shootout[1], seconds: Number(shootout[2]) });
  return { references, partCount: Number(html.match(/This match is divided in (\d+) files/i)?.[1]) || undefined };
}

const cache = new Map();
export async function getReplayReferences(input) {
  let page;
  try { page = new URL(input); } catch { throw new ServiceError(400, 'Ingresá una ficha válida de Footballia.'); }
  if (page.protocol !== 'https:' || !['footballia.eu', 'www.footballia.eu', 'footballia.net', 'www.footballia.net'].includes(page.hostname) ||
      page.port || page.username || page.password || !/^\/(?:matches|es\/partidos-completos)\/[\w-]+\/?$/.test(page.pathname)) {
    throw new ServiceError(400, 'Ingresá la URL de una ficha de partido de Footballia.');
  }
  page.hostname = 'footballia.eu';
  page.pathname = page.pathname.replace(/^\/es\/partidos-completos\//, '/matches/');
  page.search = '';
  page.hash = '';
  const key = page.href;
  const previous = cache.get(key);
  if (previous && previous.until > Date.now()) return previous.result;
  let response;
  try {
    response = await fetch(page, { signal: AbortSignal.timeout(10000), redirect: 'error', headers: { Accept: 'text/html' } });
  } catch {
    throw new ServiceError(502, 'No se pudo consultar la ficha pública de Footballia.');
  }
  if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) throw new ServiceError(502, 'La ficha pública no está disponible.');
  const result = parseReplayHtml(await response.text());
  if (cache.size >= 100) cache.delete(cache.keys().next().value);
  cache.set(key, { result, until: Date.now() + 60 * 60 * 1000 });
  return result;
}
