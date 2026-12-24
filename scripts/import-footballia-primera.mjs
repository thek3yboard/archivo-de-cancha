import { readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const archiveFile = 'public/data/footballia-primera.json';
const downloads = join(homedir(), 'Downloads');
const explicit = process.argv[2];
const names = explicit ? [] : (await readdir(downloads))
  .filter(name => /^archivo-cancha-primera-\d+(?: \(\d+\))?\.json$/.test(name))
  .sort((left, right) => Number(right.match(/\d+/)[0]) - Number(left.match(/\d+/)[0]));
const input = explicit || (names[0] && join(downloads, names[0]));
if (!input) throw Error('Todavía no hay un archivo de metadatos de Primera División.');
const load = async path => JSON.parse(await readFile(path, 'utf8'));
const [current, snapshot, { dictionary, rows }, detailed] = await Promise.all([
  load(archiveFile), load(input), load('public/data/argentina.json'), load('public/data/matches.json'),
]);
if (!Array.isArray(snapshot.rows) || !snapshot.rows.length || !Number.isInteger(snapshot.total) ||
    snapshot.rows.length > snapshot.total) throw Error('La captura de Primera División está incompleta o es inválida.');
if (snapshot.rows.length < (current.attempted ?? 0)) {
  console.log('Ya hay una captura más avanzada que la seleccionada.');
  process.exit(0);
}

const text = index => dictionary[index];
const slugOf = value => value?.match(/^https:\/\/(?:www\.)?footballia\.(?:eu|net)\/(?:es\/partidos-completos|matches)\/([a-z0-9-]+)\/?$/i)?.[1];
const identity = (date, home, away) => [date, home, away].join('|');
const rich = new Map(detailed.filter(row => row.scope === 'Clubes' && row.date)
  .map(row => [identity(row.date, row.home.name, row.away.name), row.id]));
const sources = new Map(rows.filter(row => row[15]).map(row => [slugOf(text(row[15])), row]));
const normal = value => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
  .replace(/[^a-z0-9 ]/g, ' ').replace(/^(?:ca|club|cd|aa) /, '').replace(/\s+/g, ' ').trim();
const keyFor = (date, home, away) => identity(date, normal(home), normal(away));
const byLocalIdentity = new Map();
for (const row of rows) {
  if (!row[1] || !text(row[5]).startsWith('Primera División')) continue;
  const key = keyFor(row[1], text(row[2]), text(row[3]));
  const list = byLocalIdentity.get(key) ?? [];
  list.push(row);
  byLocalIdentity.set(key, list);
}
const existing = new Map(current.matches.map(row => [row.id, row]));
const previousPending = new Map((current.pending ?? []).map(row => [row.path, row]));
const seen = new Set();
const completed = new Set();
let added = 0;
let newFixtures = 0;
let fallbackMatches = 0;

for (const row of snapshot.rows) {
  if (!row || !/^[\w-]+$/.test(row.path ?? '') || seen.has(row.path) || !/^\d{4}-\d{2}-\d{2}$/.test(row.date ?? '') ||
      !row.home || !row.away || !row.season) throw Error('Ficha inválida en la captura: ' + String(row?.path));
  seen.add(row.path);
  if (row.status !== 'ok' || !Array.isArray(row.parts) || !row.parts.length || row.parts.length !== row.expected) {
    previousPending.set(row.path, { path: row.path, date: row.date, status: row.status || 'Lista incompleta' });
    continue;
  }
  const mediaIds = new Set();
  for (const part of row.parts) {
    const url = new URL(part.url);
    if (!/^\d+$/.test(part.id) || mediaIds.has(part.id) || url.protocol !== 'https:' ||
        !/^videos\d*\.footballia\.(?:net|eu)$/.test(url.hostname) || url.search || url.hash || url.username ||
        url.password || !/\.mp4$/i.test(url.pathname)) throw Error('Referencia de video inválida para ' + row.path);
    mediaIds.add(part.id);
  }
  let local = sources.get(row.path);
  if (!local) {
    const possibilities = byLocalIdentity.get(keyFor(row.date, row.home, row.away)) ?? [];
    if (possibilities.length === 1) {
      local = possibilities[0];
      if (local[15] && slugOf(text(local[15])) !== row.path) {
        previousPending.set(row.path, { path: row.path, date: row.date, status: 'Otra grabación del mismo partido' });
        continue;
      }
      fallbackMatches++;
    } else if (possibilities.length > 1) {
      previousPending.set(row.path, { path: row.path, date: row.date, status: 'Partido ambiguo en el catálogo' });
      continue;
    }
  }
  const id = local ? rich.get(identity(local[1], text(local[2]), text(local[3]))) ?? local[0] : 'footballia-primera-' + row.path;
  if (completed.has(id)) {
    previousPending.set(row.path, { path: row.path, date: row.date, status: 'Otra grabación del mismo partido' });
    continue;
  }
  completed.add(id);
  const refs = (row.refs ?? []).filter(ref => mediaIds.has(ref.mediaId) &&
    ['home', 'away'].includes(ref.side) && typeof ref.player === 'string' && ref.player &&
    Number.isInteger(ref.minute) && ref.minute > 0 && Number.isFinite(ref.seconds) && ref.seconds >= 0);
  const saved = {
    id, page: 'https://footballia.eu/matches/' + row.path, reverse: false, expected: row.expected,
    parts: row.parts, refs,
  };
  if (!local) {
    saved.fixture = { date: row.date, season: row.season, stage: row.stage, home: row.home, away: row.away };
    newFixtures++;
  }
  if (!existing.has(id)) added++;
  existing.set(id, saved);
  previousPending.delete(row.path);
}

const matches = [...existing.values()];
const pending = [...previousPending.values()];
const output = {
  matches, attempted: snapshot.rows.length, available: snapshot.total, pending, phase: snapshot.phase,
  capturedAt: snapshot.capturedAt,
  oldestAttempt: snapshot.rows.at(-1).date,
  seasons: Object.fromEntries([...Map.groupBy(snapshot.rows, row => row.season)].map(([season, entries]) => [
    season, { attempted: entries.length, linked: entries.filter(row => row.status === 'ok' && !previousPending.has(row.path)).length },
  ])),
};
await writeFile(archiveFile + '.tmp', JSON.stringify(output) + '\n');
await rename(archiveFile + '.tmp', archiveFile);
console.log(JSON.stringify({
  linked: matches.length, added, attempted: output.attempted, available: output.available, pending: pending.length,
  parts: matches.reduce((total, row) => total + row.parts.length, 0),
  goals: matches.reduce((total, row) => total + row.refs.length, 0), newFixtures, fallbackMatches,
  oldestAttempt: output.oldestAttempt, phase: output.phase, seasons: output.seasons,
}));
