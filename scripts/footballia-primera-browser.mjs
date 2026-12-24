/* global window, document, location */

// These functions run in the user's open Footballia tab. They read HTML and
// export playback metadata to a JSON file. No media request is made here.
export async function indexPrimera() {
  if (location.origin !== 'https://footballia.eu') throw Error('Abrí Footballia antes de iniciar.');
  const root = '/es/competiciones/primera-division';
  const read = async page => {
    const result = await fetch(root + (page > 1 ? '?page=' + page : ''), { signal: AbortSignal.timeout(15000) });
    if (!result.ok) throw Error('Índice HTTP ' + result.status + ' · página ' + page);
    return result.text();
  };
  const first = await read(1);
  const links = [...first.matchAll(/href="[^"]*\bpage=(\d+)"[^>]*>(\d+)<\/a>/g)];
  const pageCount = Math.max(1, ...links.map(match => Number(match[2])));
  const months = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ');
  const clean = value => value.replace(/<[^>]+>/g, '').replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').trim();
  const rows = new Map();
  for (let page = pageCount; page >= 1; page--) {
    if (window.archivoPrimeraJob.stop) break;
    const html = page === 1 ? first : await read(page);
    const table = html.match(/<table class="[^"]*\btable-search\b[^"]*">[\s\S]*?<\/table>/)?.[0] ?? '';
    for (const [, row] of table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
      const path = row.match(/href="\/es\/partidos-completos\/([\w-]+)"/)?.[1];
      const fields = Object.fromEntries([...row.matchAll(/<td class="([^" ]+)(?: [^"]*)?"[^>]*>([\s\S]*?)<\/td>/g)]
        .map(field => [field[1], clean(field[2])]));
      const sides = [...row.matchAll(/<span itemprop="name">([^<]+)<\/span>/g)].slice(0, 2).map(item => clean(item[1]));
      const date = fields.playing_date?.match(/^(\d+) de ([a-z]+) de (\d{4})$/);
      const month = date && months.indexOf(date[2]) + 1;
      if (!path || !month || sides.length !== 2) continue;
      rows.set(path, { path, home: sides[0], away: sides[1], date: date[3] + '-' + String(month).padStart(2, '0') + '-' + date[1].padStart(2, '0'),
        stage: fields.stage || '', season: fields.season || date[3] });
    }
    if (page > 1) await new Promise(resolve => setTimeout(resolve, 160));
  }
  const matches = [...rows.values()].sort((a, b) => Number(b.season.slice(0, 4)) - Number(a.season.slice(0, 4)) ||
    b.date.localeCompare(a.date) || a.path.localeCompare(b.path));
  if (matches.length < 800 && !window.archivoPrimeraJob.stop) throw Error('El índice de Primera está incompleto.');
  return matches;
}

export async function readPrimera(match) {
  const response = await fetch('/matches/' + match.path, { credentials: 'same-origin', redirect: 'error', signal: AbortSignal.timeout(15000) });
  if (!response.ok) return { ...match, status: 'HTTP ' + response.status, retry: Number(response.headers.get('Retry-After')) || undefined };
  const html = await response.text();
  const list = html.match(/\bvar playlist\s*=\s*(\[[^\r\n;]+\]);/)?.[1];
  const single = html.match(/\bvar video\s*=\s*new Video\(("[^"]+")\);[\s\S]{0,1200}?\bmediaid\s*:\s*(\d+)/);
  if (!list && !single) {
    const delay = html.match(/This match will become available (\d+) days after being played\./i)?.[1];
    return { ...match, status: delay ? `Footballia anuncia disponibilidad a los ${delay} días` : 'Sin lista MP4' };
  }
  const items = list ? JSON.parse(list) : [{ mediaid: single[2], file: JSON.parse(single[1]) }];
  const expected = Number(html.match(/This match is divided in (\d+) files/i)?.[1]) || items.length;
  const parts = items.flatMap(item => {
    if (typeof item.file !== 'string' || !/^\d+$/.test(String(item.mediaid))) return [];
    const url = new URL(/^https?:\/\//i.test(item.file) ? item.file : atob(item.file), location.href);
    if (url.protocol !== 'https:' || !/^videos\d*\.footballia\.(net|eu)$/.test(url.hostname) ||
      url.search || url.hash || url.username || url.password || !/\.mp4$/i.test(url.pathname)) return [];
    return [{ id: String(item.mediaid), url: url.href }];
  });
  if (!parts.length || parts.length !== expected || parts.length !== items.length ||
      new Set(parts.map(part => part.id)).size !== parts.length) return { ...match, status: 'Lista parcial o formato distinto', expected };
  const mediaIds = new Set(parts.map(part => part.id));
  const refs = [...html.matchAll(/<div class="goal (home|away)">[\s\S]*?<a data-video-id="(\d+)" data-video-start-position="(\d+)"[^>]*>([^<]+)<\/a>[\s\S]*?<span>(\d+)(?:\+(\d+))?(?:&#39;|’|')[\s\S]*?<\/div>/g)]
    .filter(item => mediaIds.has(item[2])).map(item => ({
      side: item[1], mediaId: item[2], seconds: Number(item[3]),
      player: item[4].replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code))).replace(/&amp;/g, '&'),
      base: Number(item[5]), minute: Number(item[5]) + Number(item[6] ?? 0),
    }));
  return { ...match, status: 'ok', expected, parts, refs };
}

export async function runPrimera() {
  const job = window.archivoPrimeraJob;
  job.phase = 'Leyendo el índice';
  job.save = () => {
    const content = { total: job.total, phase: job.phase, capturedAt: new Date().toISOString(), rows: job.rows };
    const url = URL.createObjectURL(new Blob([JSON.stringify(content)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'archivo-cancha-primera-' + String(job.rows.length).padStart(4, '0') + '.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    return content.rows.length;
  };
  job.summary = () => ({ phase: job.phase, total: job.total, completed: job.rows.length,
    valid: job.rows.filter(row => row.status === 'ok').length, current: job.current, error: job.error });
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  try {
    const matches = await window.archivoPrimeraIndex();
    job.total = matches.length;
    job.phase = 'Vinculando grabaciones';
    for (const fixture of matches) {
      if (job.stop) break;
      job.current = fixture.date + ' · ' + fixture.home + ' – ' + fixture.away;
      let found;
      for (let attempt = 0; attempt < 3; attempt++) {
        if (job.stop) break;
        try { found = await window.archivoPrimeraRead(fixture); }
        catch { found = { ...fixture, status: 'Error de lectura' }; }
        if (!['HTTP 429', 'HTTP 503', 'Error de lectura'].includes(found.status)) break;
        if (attempt < 2) await pause(Math.min(60000, Math.max((found.retry ?? 0) * 1000, 9000 * (attempt + 1))));
      }
      if (found) job.rows.push(found);
      if (found?.status === 'HTTP 429' || found?.status === 'HTTP 503') {
        job.phase = 'En pausa por respuesta de Footballia';
        break;
      }
      await pause(220);
    }
    if (job.phase === 'Vinculando grabaciones') job.phase = job.stop ? 'Pausado por el usuario' : 'Terminado';
  } catch (error) {
    job.error = error.message;
    job.phase = 'Interrumpido';
  }
  console.log('ARCHIVO_PRIMERA', job.summary());
}
