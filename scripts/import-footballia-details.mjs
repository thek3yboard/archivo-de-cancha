import { readFile, writeFile, appendFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { matchDetails } from './footballia-match-metadata.mjs';
import { replacePublishedCatalog } from './replace-catalog-file.mjs';

const data = new URL('../public/data/', import.meta.url);
const output = new URL('footballia-match-details.json', data);
const staged = new URL('footballia-match-details.json.tmp', data);
const checkpoint = new URL('../node_modules/.footballia-details.jsonl', import.meta.url);
function publicPage(input) {
  const url = new URL(input);
  if (!['footballia.eu', 'www.footballia.eu', 'footballia.net', 'www.footballia.net'].includes(url.hostname)) {
    throw new Error('Ficha fuera de Footballia');
  }
  const slug = url.pathname.match(/^\/(?:matches|es\/partidos-completos)\/([\w-]+)\/?$/)?.[1];
  if (!slug) throw new Error('Ruta de ficha desconocida');
  return new URL('/matches/' + slug, 'https://footballia.eu');
}

async function readJson(url, fallback) {
  try {
    return JSON.parse(await readFile(url, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT' && fallback !== undefined) return fallback;
    throw error;
  }
}

const [primera, pilot, saved] = await Promise.all([
  readJson(new URL('footballia-primera.json', data)),
  readJson(new URL('footballia-pilot.json', data)),
  readJson(output, {}),
]);
try {
  for (const line of (await readFile(checkpoint, 'utf8')).trim().split('\n')) {
    if (!line) continue;
    const [id, match] = JSON.parse(line);
    saved[id] = match;
  }
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
const entries = new Map([...primera.matches, ...pilot.matches].map(entry => [entry.id, entry]));
entries.set('3869685', {
  id: '3869685', page: 'https://footballia.eu/matches/argentina-france-world-cup',
  parts: Array.from({ length: 6 }, (_, index) => ({ id: String(50313 + index) })),
});
const limit = Number(process.argv[2] ?? Infinity);
let added = 0;
let failed = 0;
async function save() {
  await writeFile(staged, '{\n' + Object.entries(saved).map(([id, match]) =>
    '  ' + JSON.stringify(id) + ': ' + JSON.stringify(match)).join(',\n') + '\n}\n');
  await replacePublishedCatalog(staged, output, new URL('../node_modules/.footballia-match-details.backup.json', import.meta.url));
  console.log('Fichas guardadas: ' + Object.values(saved).filter(match => match.schema === 2).length + '/' + entries.size + ' | errores en esta pasada: ' + failed);
}

const queue = [...entries.values()].filter(entry => saved[entry.id]?.schema !== 2).slice(0, limit);
let nextRequest = Date.now();
async function query(entry) {
  const start = Math.max(Date.now(), nextRequest);
  nextRequest = start + 400;
  await delay(Math.max(0, start - Date.now()));
  const response = await fetch(publicPage(entry.page), {
    headers: { Accept: 'text/html' }, signal: AbortSignal.timeout(15000), redirect: 'error',
  });
  if (response.status === 429 || response.status === 503) return { paused: response.status };
  if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) {
    throw new Error('HTTP ' + response.status);
  }
  return { detail: matchDetails(await response.text(), entry) };
}

for (let offset = 0; offset < queue.length; offset += 3) {
  const batch = queue.slice(offset, offset + 3);
  const results = await Promise.allSettled(batch.map(query));
  let pause;
  for (const [index, result] of results.entries()) {
    const entry = batch[index];
    if (result.status === 'rejected') {
      console.warn(entry.id + ': ' + result.reason.message);
      failed++;
      continue;
    }
    if (result.value.paused) {
      pause = result.value.paused;
      continue;
    }
    const { detail } = result.value;
    await appendFile(checkpoint, JSON.stringify([entry.id, detail]) + '\n');
    saved[entry.id] = detail;
    added++;
    if (added % 25 === 0) await save();
  }
  if (pause) {
    console.warn('Footballia pidió una pausa (' + pause + '). La revisión se puede retomar desde el último guardado.');
    break;
  }
  if (failed >= 10 && !added) break;
}
await save();
if ([...entries.keys()].some(id => saved[id]?.schema !== 2)) process.exitCode = 1;
