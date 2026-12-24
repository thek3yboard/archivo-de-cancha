import { readFile, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { decode, matchDetails } from './footballia-match-metadata.mjs';
import { replacePublishedCatalog } from './replace-catalog-file.mjs';

const host = 'https://footballia.eu';
const data = new URL('../public/data/', import.meta.url);
const output = new URL('footballia-priority.json', data);
const pendingOutput = new URL('footballia-priority.json.tmp', data);
const competitions = [
  { slug: 'copa-libertadores', name: 'Copa Libertadores' },
  { slug: 'primera-division', name: 'Primera División', country: 'Argentina', flag: '🇦🇷' },
  { slug: 'champions-league', name: 'Liga de Campeones' },
  { slug: 'premier-league', name: 'Premier League', country: 'Inglaterra', flag: '🏴' },
  { slug: 'liga-1-division', name: 'La Liga', country: 'España', flag: '🇪🇸' },
];
const months = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
  'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const plan = process.argv.includes('--plan');
const recoverOnly = process.argv.includes('--recover-only');
const slugFrom = url => url?.match(/\/(?:matches|es\/partidos-completos)\/([\w-]+)\/?$/)?.[1];
const normal = name => name.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
  .replace(/[^a-z\d]+/g, ' ').trim().replace(/^(?:ca|fc|cf|cd|aa|club) | (?:ca|fc|cf|cd)$/g, '')
  .replace(/^real madrid club de futbol$/, 'real madrid').replace(/^gimnasia y esgrima de la plata$/, 'gimnasia y esgrima la plata');
const identity = (date, home, away, competition) => [competition, date, ...[normal(home), normal(away)].sort()].join('|');
const competitionName = value => value?.startsWith('Primera División') ? 'Primera División' : value;

async function load(file, fallback) {
  try {
    return JSON.parse(await readFile(new URL(file, data), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT' && fallback !== undefined) return fallback;
    throw error;
  }
}

async function html(url, optional = false) {
  await delay(450);
  const response = await fetch(url, { headers: { Accept: 'text/html' }, signal: AbortSignal.timeout(18000), redirect: 'error' });
  if (optional && (response.status === 404 || response.status === 410)) return undefined;
  if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) {
    throw new Error('HTTP ' + response.status + ' al consultar ' + url);
  }
  return response.text();
}

function dateFrom(value) {
  const match = value?.match(/^(\d+) de ([a-z]+) de (\d{4})$/);
  if (!match) return undefined;
  const month = months.indexOf(match[2]) + 1;
  if (month) return [match[3], String(month).padStart(2, '0'), match[1].padStart(2, '0')].join('-');
}

function parseIndex(document) {
  const table = document.match(/<table class="table table-striped table-search">[\s\S]*?<\/table>/)?.[0];
  if (!table) throw new Error('Footballia devolvió un índice sin tabla de partidos.');
  const rows = [];
  for (const [, row] of table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const slug = row.match(/href="\/es\/partidos-completos\/([\w-]+)"/)?.[1];
    const [home, away] = [...row.matchAll(/<span itemprop="name">([^<]+)<\/span>/g)].slice(0, 2).map(([, name]) => decode(name));
    const cells = Object.fromEntries([...row.matchAll(/<td class="([^" ]+)(?: [^"]*)?"[^>]*>([\s\S]*?)<\/td>/g)]
      .map(([, key, value]) => [key, decode(value.replace(/<[^>]+>/g, ''))]));
    const date = dateFrom(cells.playing_date);
    if (slug && home && away && date && cells.season) rows.push({ slug, date, home, away, stage: cells.stage, season: cells.season });
  }
  return rows.sort((a, b) => b.date.localeCompare(a.date));
}

const [catalog, detailed, primera, pilot, records, done] = await Promise.all([
  load('argentina.json'), load('matches.json'), load('footballia-primera.json'), load('footballia-pilot.json'),
  load('footballia-priority.json', []), load('footballia-match-details.json', {}),
]);
const linked = new Map([...primera.matches, ...pilot.matches].map(entry => [slugFrom(entry.page), entry.id]));
linked.set('argentina-france-world-cup', '3869685');
const linkedIds = new Set(linked.values());
const doneCount = [...linkedIds].filter(id => done[id]?.schema === 2).length;
if (!plan && doneCount < linkedIds.size) {
  throw new Error('La revisión de fichas vinculadas sigue pendiente: ' + doneCount + '/' + linkedIds.size);
}

const matches = new Map(detailed.map(match => [match.id, match]));
const slugs = new Map(linked);
const identities = new Map();
const names = index => catalog.dictionary[index];
for (const row of catalog.rows) {
  const [id, date, home, away, , competition] = row;
  const key = identity(date, names(home), names(away), competitionName(names(competition)));
  const slug = slugFrom(names(row[15]));
  if (slug) slugs.set(slug, id);
  if (!identities.has(key)) identities.set(key, id);
  matches.set(id, { home: { name: names(home) }, away: { name: names(away) } });
}
for (const match of detailed) {
  const key = identity(match.date, match.home.name, match.away.name, match.competition);
  const historical = identities.get(key);
  if (historical && normal(matches.get(historical).home.name) !== normal(match.home.name)) continue;
  identities.set(key, match.id);
}
const saved = new Map(records.map(record => [slugFrom(record.detail.page), record]));
let pending = [];
try {
  pending = await load('footballia-priority.json.tmp', []);
} catch (error) {
  if (!(error instanceof SyntaxError)) throw error;
  console.warn('El archivo temporal estaba incompleto. Se conserva el último catálogo válido.');
}
const validPending = Array.isArray(pending) && pending.every(record =>
  typeof record?.id === 'string' && typeof record?.detail?.page === 'string' && slugFrom(record.detail.page));
if (validPending) {
  const knownIds = new Set([...saved.values()].map(record => record.id));
  const before = saved.size;
  for (const record of pending) {
    const slug = slugFrom(record.detail.page);
    if (saved.has(slug) || knownIds.has(record.id)) continue;
    saved.set(slug, record);
    knownIds.add(record.id);
  }
  if (!plan && saved.size > before) {
    console.log('Fichas recuperadas del guardado pendiente: ' + (saved.size - before));
    await save();
  }
}
const savedIds = new Set([...saved.values()].map(record => record.id));
for (const record of saved.values()) {
  if (!record.fixture) continue;
  const { date, home, away, competition } = record.fixture;
  identities.set(identity(date, home.name, away.name, competition), record.id);
}
async function save() {
  await writeFile(pendingOutput, JSON.stringify([...saved.values()]) + '\n');
  await replacePublishedCatalog(pendingOutput, output, new URL('../node_modules/.footballia-priority.backup.json', import.meta.url));
  console.log('Fichas priorizadas guardadas: ' + saved.size + ' | nuevos partidos: ' +
    [...saved.values()].filter(record => record.fixture).length);
}

if (recoverOnly) process.exit(0);

const pages = plan ? 1 : Number(process.argv[2] ?? Infinity);
if (pages < 1 || (!Number.isInteger(pages) && pages !== Infinity)) throw new Error('Ingresá una cantidad de páginas válida.');
const indexes = [];
for (const competition of competitions) {
  const index = host + '/es/competiciones/' + competition.slug;
  const first = await html(index);
  const count = Number(first.match(/<h2>\s*(\d+) partidos encontrados<\/h2>/)?.[1]);
  const perPage = parseIndex(first).length;
  if (!count || !perPage) throw new Error('No se pudo leer la paginación de ' + competition.name);
  indexes.push({ competition, index, first, last: Math.ceil(count / perPage) });
}

const totalDepth = Math.min(pages, Math.max(...indexes.map(item => item.last)));
for (let offset = 0; offset < totalDepth; offset++) {
  for (const { competition, index, first, last } of indexes) {
    const page = last - offset;
    if (page < 1) continue;
    const rows = parseIndex(page === 1 ? first : await html(index + '?page=' + page));
    if (!rows.length) throw new Error('Página sin partidos válidos: ' + index + '?page=' + page);
    console.log(competition.name + ' | página ' + page + '/' + last + ' | ' + rows[0].date + ' a ' + rows.at(-1).date);
    if (plan) continue;
    for (const row of rows) {
      if (saved.has(row.slug) || linked.has(row.slug)) continue;
      const key = identity(row.date, row.home, row.away, competition.name);
      const id = slugs.get(row.slug) ?? identities.get(key) ?? 'footballia-' + row.slug;
      if (savedIds.has(id) || matches.has(id) && done[id]) continue;
      const page = host + '/matches/' + row.slug;
      const reverse = matches.has(id) && normal(matches.get(id).home.name) === normal(row.away);
      const document = await html(page, true);
      if (!document) {
        console.warn('Ficha pública no disponible: ' + page);
        continue;
      }
      const detail = matchDetails(document, { page, reverse, parts: [] });
      const fixture = matches.has(id) ? undefined : {
        id, competition: competition.name, country: competition.country, season: row.season,
        stage: row.stage || 'Sin identificar', date: row.date,
        scope: 'Clubes', category: 'Absoluta', format: competition.country ? 'Liga' : 'Copa',
        division: competition.country ? 'Primera' : undefined,
        home: { name: row.home, flag: competition.flag ?? '', players: [] },
        away: { name: row.away, flag: competition.flag ?? '', players: [] },
        score: null, stats: {}, events: [], source: 'results', sourceUrl: page, replayPage: page,
      };
      saved.set(row.slug, { id, fixture, detail });
      savedIds.add(id);
      identities.set(key, id);
      if (saved.size % 10 === 0) await save();
    }
    await save();

  }
}
