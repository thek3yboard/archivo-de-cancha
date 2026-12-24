import { readFile, rename, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { decode } from './footballia-match-metadata.mjs';

const data = new URL('../public/data/', import.meta.url);
const indexUrl = 'https://superclasico.com.ar/partido/';
const output = new URL('superclasico-events.json', data);
const staging = new URL('superclasico-events.json.tmp', data);
const load = async file => JSON.parse(await readFile(new URL(file, data), 'utf8'));
const [catalog, primera, pilot, rich, previous] = await Promise.all([
  load('argentina.json'), load('footballia-primera.json'), load('footballia-pilot.json'),
  load('matches.json'), load('superclasico-events.json'),
]);
const richIds = new Set(rich.map(match => match.id));
const linked = new Map([...primera.matches, ...pilot.matches].map(entry => [entry.id, entry]));
const existing = new Map(catalog.rows.map(([id, date, home, away]) =>
  [id, { date, home: catalog.dictionary[home], away: catalog.dictionary[away] }]));

async function fetchHtml(url) {
  const result = await fetch(url, {
    headers: { Accept: 'text/html' }, signal: AbortSignal.timeout(12000), redirect: 'error',
  });
  if (!result.ok) throw new Error('HTTP ' + result.status + ' al consultar ' + url);
  return result.text();
}

const indexes = new Map();
const listing = await fetchHtml(indexUrl);
for (const [, page, date] of listing.matchAll(/href="(https:\/\/superclasico\.com\.ar\/partido\/[\w-]+-(\d{4}-\d{2}-\d{2})\/)"/g)) {
  const candidates = indexes.get(date) ?? new Set();
  candidates.add(page);
  indexes.set(date, candidates);
}

function person(label) {
  const [surname, given] = decode(label).split(/,\s*/, 2);
  return given ? given + ' ' + surname : surname;
}

function parseTimeline(html, home, page) {
  const timeline = html.match(/<ol class="sc-tl">([\s\S]*?)<\/ol>/)?.[1] ?? '';
  const events = [];
  const tags = { Amarilla: 'yellow', Roja: 'red', Cambio: 'substitution', 'Doble amarilla': 'red' };
  for (const [, row] of timeline.matchAll(/<li class="sc-tl__row">([\s\S]*?)<\/li>/g)) {
    const label = row.match(/class="sc-ev__type">([^<]+)</)?.[1];
    const team = row.match(/class="sc-tl__side sc-tl__side--(boca|river)"/)?.[1];
    const raw = row.match(/class="sc-tl__min">\s*<span>([^<]+)<\/span>/)?.[1];
    const stamp = raw && decode(raw).match(/^(\d+)(?:\s*\+\s*(\d+))?['’′]$/);
    const names = [...row.matchAll(/<a class="sc-persona"[^>]*>([^<]+)<\/a>/g)].map(([, name]) => person(name));
    const type = tags[label];
    if (!type || !team || !stamp || !names[0] || (type === 'substitution' && !names[1])) continue;
    const base = Number(stamp[1]);
    const minute = base + Number(stamp[2] ?? 0);
    if (!base || minute > 135) continue;
    const period = base <= 45 ? 1 : base <= 90 || !/libertadores/.test(page) ? 2 : base <= 105 ? 3 : 4;
    events.push({
      id: 'superclasico-' + events.length, type, side: team === home ? 'home' : 'away',
      player: names[0], minute: minute - 1, second: 0, period,
      time: Math.max(0, minute - 1 - [0, 0, 45, 90, 105][period]) * 60,
      detail: type === 'substitution' ? names[1] : label === 'Doble amarilla' ? label : undefined,
    });
  }
  return events;
}

const queue = [...linked.values()].flatMap(entry => {
  const match = existing.get(entry.id) ?? entry.fixture;
  if (!match || previous[entry.id] || richIds.has(entry.id) ||
    [match.home, match.away].sort().join('|') !== 'Boca Juniors|River Plate') return [];
  const candidates = indexes.get(match.date);
  if (candidates?.size !== 1) return [];
  return [{ id: entry.id, home: match.home === 'Boca Juniors' ? 'boca' : 'river', page: [...candidates][0] }];
});

async function save() {
  await writeFile(staging, JSON.stringify(previous) + '\n');
  await rename(staging, output);
}

let added = 0;
for (const match of queue) {
  try {
    const events = parseTimeline(await fetchHtml(match.page), match.home, match.page);
    previous[match.id] = { page: match.page, events };
    added++;
    if (added % 5 === 0) await save();
  } catch (error) {
    console.warn(error.message);
    if (/HTTP (429|503)/.test(error.message)) break;
  }
  await delay(400);
}
await save();
const results = Object.values(previous);
console.log(JSON.stringify({
  revisados: results.length,
  conEventos: results.filter(result => result.events.length).length,
  eventos: results.reduce((sum, result) => sum + result.events.length, 0),
}));
