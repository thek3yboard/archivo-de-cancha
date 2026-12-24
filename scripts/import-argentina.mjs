import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';

const domesticSource = 'https://github.com/rhinoah/futbol-argentino-data';
const historicalSource = 'https://datina.com.ar/catalogo';
const cupSource = 'https://github.com/openfootball/south-america';
const footballia = 'https://footballia.eu';
const seasonEnd = new Date().getUTCFullYear();
const today = new Date().toISOString().slice(0, 10);
const months = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const { request } = createNetwork();
const archive = new Map();
const aliases = new Map();
const clubs = new Set();

const normalize = value => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ').trim();
const registeredGroups = [
  ['Boca Juniors', 'CA Boca Juniors', 'Boca Jrs', 'Boca Jrs.'],
  ['River Plate', 'CA River Plate'],
  ['Racing Club', 'Racing Club de Avellaneda', 'Racing de Avellaneda', 'Racing Avellaneda', 'Racing'],
  ['Independiente', 'CA Independiente', 'Independiente de Avellaneda'],
  ['San Lorenzo', 'San Lorenzo de Almagro', 'CA San Lorenzo', 'CA San Lorenzo de Almagro'],
  ['Gimnasia y Esgrima La Plata', 'Gimnasia y Esgrima de La Plata', 'Gimnasia (LP)', 'Gimnasia La Plata', 'Gimnasia LP', 'Gimnasia y Esgrima (LP)', 'Gimnasia y Esgrima (La Plata)'],
  ['Estudiantes de La Plata', 'Estudiantes (LP)', 'Estudiantes LP', 'Estudiantes La Plata', 'Estudiantes (La Plata)'],
  ['Newell’s Old Boys', "Newell's Old Boys", 'Newells Old Boys', "CA Newell's Old Boys", 'Newell’s', "Newell's"],
  ['Vélez Sarsfield', 'Vélez', 'CA Vélez Sarsfield'],
  ['Huracán', 'CA Huracán', 'Huracán de Parque Patricios'],
  ['Lanús', 'CA Lanús'], ['Banfield', 'CA Banfield'], ['Tigre', 'CA Tigre'], ['Platense', 'CA Platense'],
  ['Argentinos Juniors', 'AA Argentinos Juniors', 'Argentinos Jrs', 'Argentinos Jrs.'],
  ['Arsenal de Sarandí', 'Arsenal (Sarandí)', 'Arsenal Sarandí', 'Arsenal (S)', 'Arsenal Fútbol Club'],
  ['Colón', 'Colón de Santa Fe', 'Colon Santa Fe', 'Colón (SF)', 'CA Colón'],
  ['Unión de Santa Fe', 'Unión', 'CA Unión', 'Unión (SF)', 'Unión (Santa Fe)', 'Unión Santa Fe', 'Club Atlético Unión'],
  ['Talleres de Córdoba', 'CA Talleres', 'Talleres (C)', 'Talleres (Córdoba)', 'Talleres Córdoba', 'Talleres (Cba.)'],
  ['Belgrano', 'CA Belgrano', 'Belgrano (C)', 'Belgrano (Córdoba)', 'Belgrano de Córdoba', 'Belgrano Córdoba'],
  ['Instituto', 'Instituto de Córdoba', 'Instituto (Córdoba)', 'Instituto Córdoba', 'Instituto (C)', 'Instituto ACC'],
  ['Godoy Cruz', 'Godoy Cruz Antonio Tomba', 'Godoy Cruz de Mendoza', 'CD Godoy Cruz'],
  ['Atlético Tucumán', 'CA Atlético Tucumán', 'Atlético de Tucumán'],
  ['Defensa y Justicia', 'CSyD Defensa y Justicia', 'CSD Defensa y Justicia'],
  ['Rosario Central', 'CA Rosario Central'],
  ['Ferro Carril Oeste', 'Ferro Carril Oeste (Buenos Aires)', 'Ferro Carril Oeste (Caballito)', 'Ferro'],
  ['Barracas Central', 'CA Barracas Central'], ['Central Córdoba de Santiago del Estero', 'Central Córdoba (SdE)', 'Central Córdoba (Santiago del Estero)', 'Central Córdoba (SE)', 'Central Córdoba (SDE)', 'Central Córdoba (Sgo. del Estero)'],
  ['Independiente Rivadavia', 'Independiente Rivadavia (Mendoza)', 'Independiente Rivadavia de Mendoza'],
  ['San Martín de San Juan', 'San Martín (SJ)', 'CA San Martín (SJ)', 'San Martín (San Juan)', 'San Martín San Juan'],
  ['San Martín de Tucumán', 'San Martín (T)', 'CA San Martín (TU)', 'San Martín (Tucumán)', 'San Martín Tucumán'],
  ['Aldosivi', 'Aldosivi (Mar del Plata)', 'CA Aldosivi'], ['Patronato', 'CA Patronato', 'Patronato de Paraná'],
  ['Sarmiento de Junín', 'Sarmiento (J)', 'Sarmiento (Junín)', 'Sarmiento Junín'],
  ['Quilmes', 'Quilmes AC', 'CA Quilmes', 'Quilmes Atlético Club'],
  ['Olimpo', 'Club Olimpo', 'Olimpo (Bahía Blanca)', 'Olimpo de Bahía Blanca'],
  ['Almagro', 'Club Almagro'], ['Los Andes', 'CA Los Andes'], ['Atlanta', 'CA Atlanta'], ['Temperley', 'CA Temperley'],
  ['Atlético de Rafaela', 'Atlético Rafaela'], ['Chacarita Juniors', 'CA Chacarita Juniors'],
  ['Gimnasia y Esgrima de Jujuy', 'Gimnasia y Esgrima (J)', 'Gimnasia (J)', 'Gimnasia de Jujuy', 'Gimnasia (Jujuy)'],
  ['Gimnasia y Esgrima de Mendoza', 'Gimnasia y Esgrima (M)', 'Gimnasia (Mendoza)', 'Gimnasia de Mendoza'],
  ['Talleres de Remedios de Escalada', 'Talleres (RdE)', 'Talleres (Remedios de Escalada)'],
];
for (const [name, ...other] of registeredGroups) for (const alias of [name, ...other]) aliases.set(normalize(alias), name);

function clubName(name) {
  const clean = name.trim().replace(/\s*\(ARG\)$/i, '');
  return aliases.get(normalize(clean)) ?? clean;
}

function createNetwork() {
  async function request(url, optional = false) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const response = await fetch(url, { signal: AbortSignal.timeout(23000) });
        if (response.ok) return url === intercontinentalPage
          ? new TextDecoder('windows-1252').decode(await response.arrayBuffer()) : response.text();
        if (optional && response.status === 404) return '';
        if (response.status < 429 || attempt === 2) throw new Error('HTTP ' + response.status);
      } catch (error) {
        if (attempt === 2) throw new Error(url + ' · ' + error.message);
      }
      await new Promise(resolve => setTimeout(resolve, 400 * (attempt + 1)));
    }
    throw new Error('No se pudo consultar ' + url);
  }
  return { request };
}

async function batch(items, limit, operation) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(items.length, limit) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await operation(items[index]);
    }
  }));
  return results;
}

function csv(text) {
  text = text.replace(/^\uFEFF/, '');
  const records = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (character === '"') {
      if (quoted && text[index + 1] === '"') { field += '"'; index++; }
      else quoted = !quoted;
    } else if (character === ',' && !quoted) {
      row.push(field); field = '';
    } else if (character === '\n' && !quoted) {
      row.push(field.replace(/\r$/, '')); records.push(row); row = []; field = '';
    } else field += character;
  }
  if (row.length || field) records.push([...row, field.replace(/\r$/, '')]);
  const headers = records.shift();
  if (!headers) return [];
  return records.filter(cells => cells.length === headers.length).map(cells => Object.fromEntries(headers.map((key, index) => [key, cells[index]])));
}

const goal = raw => /^\d+$/.test(raw ?? '') ? Number(raw) : null;
const date = raw => /^\d{4}-\d{2}-\d{2}$/.test(raw ?? '') && raw <= today && !Number.isNaN(Date.parse(raw)) ? raw : null;
const score = (a, b) => goal(a) === null || goal(b) === null ? null : [goal(a), goal(b)];
const seasonName = name => String(name || '').replace(/^(\d{4})[/-](\d{2})$/, (_, a, b) => a + '-' + a.slice(0, 2) + b);
const stableId = value => 'arg-' + createHash('sha256').update(value).digest('hex').slice(0, 20);
const makeKey = (played, home, away) => [played, normalize(home), normalize(away)].join('|');
const dayOf = played => Date.parse(played) / 86400000;
const family = name => normalize(name).replace(/^primera division.*$/, 'primera division')
  .replace(/^copa de la liga.*$/, 'copa de la liga').replace(/^primera b nacional$/, 'primera nacional')
  .replace(/^intercontinental cup$/, 'copa intercontinental');
const sameScore = (left, right) => left && right && left[0] === right[0] && left[1] === right[1];

function nearby(played, home, away, test) {
  if (!played) return undefined;
  const day = dayOf(played);
  const candidates = [-1, 1].map(offset => new Date((day + offset) * 86400000).toISOString().slice(0, 10))
    .map(other => archive.get(makeKey(other, home, away))).filter(item => item && test(item));
  return candidates.length === 1 ? candidates[0] : undefined;
}

function prepare(row) {
  const home = row.argHome ? clubName(row.home) : row.home.trim();
  const away = row.argAway ? clubName(row.away) : row.away.trim();
  if (!home || !away || row.date > today) return;
  const key = row.date ? makeKey(row.date, home, away) : [row.season, row.competition, row.stage, normalize(home), normalize(away), row.score?.join('-'), row.archiveKey ?? ''].join('|');
  const item = { ...row, home, away, id: stableId(key) };
  const previous = archive.get(key) ?? (row.source === historicalSource && row.date >= '1985'
    ? nearby(row.date, home, away, candidate => candidate.source === domesticSource &&
      family(item.competition) === family(candidate.competition) && sameScore(item.score, candidate.score))
    : undefined);
  if (!previous) { archive.set(key, item); return; }
  if (!previous.score && item.score) previous.score = item.score;
  previous.stage ||= item.stage;
  previous.venue ||= item.venue;
  previous.replay ||= item.replay;
}

const division = competition => /Primera Divisi[oó]n|Copa de la Liga/.test(competition) ? 'Primera'
  : /Primera Nacional|B Nacional/.test(competition) ? 'Segunda'
    : /Primera B|Federal A|Argentino A/.test(competition) ? 'Tercera'
      : /Primera C|Federal B/.test(competition) ? 'Cuarta' : '';
const domesticName = name => name.replace('Primera Division', 'Primera División');
const intercontinentalPage = 'https://www.rsssf.org/tablest/toyota.html';
const clubWorldPage = 'https://raw.githubusercontent.com/openfootball/worldcup.json/master/2025/clubworldcup.json';

const years = Array.from({ length: Math.max(0, seasonEnd - 1985 + 1) }, (_, index) => 1985 + index);
const [domestic, dated, cups, videoPages, intercontinental, clubWorld] = await Promise.all([
  batch(years, 6, year => request('https://raw.githubusercontent.com/rhinoah/futbol-argentino-data/main/data/partidos-' + year + '.csv', year === seasonEnd)),
  request('https://datina.com.ar/datos/futbol_historial_partidos.csv'),
  batch([
    ['Copa Libertadores', 'openfootball_libertadores_2012_2026'],
    ['Copa Sudamericana', 'openfootball_sudamericana_2012_2025'],
  ], 2, async ([name, table]) => [name, await request('https://redivis.com/api/v1/tables/datapages.irw_competitions%3Av7_3.' + table + '/rows?format=csv')]),
  process.argv.includes('--reuse-replay-index') ? storedVideoIndex() : footballiaIndex(),
  request(intercontinentalPage),
  request(clubWorldPage),
]);

for (const data of domestic) for (const row of csv(data)) {
  const played = date(row.date);
  if (!played || !row.home_team || !row.away_team || row.status === 'no disputado') continue;
  const competition = domesticName(row.tournament);
  clubs.add(normalize(clubName(row.home_team))); clubs.add(normalize(clubName(row.away_team)));
  prepare({ date: played, home: row.home_team, away: row.away_team, score: score(row.home_score, row.away_score),
    penalties: score(row.home_pens, row.away_pens), season: seasonName(row.season), competition, stage: [row.matchday, row.group].filter(Boolean).join(' · '),
    division: division(competition), country: 'Argentina', venue: row.venue, status: row.status,
    kickoff: row.time, argHome: true, argAway: true, source: domesticSource, detail: row.source.split(' + ')[0] });
}
const domesticCount = archive.size;
let undated = 0;
for (const row of csv(dated)) {
  if (!row.local || !row.visitante) continue;
  const played = date(row.fecha);
  const rawYear = Number(row.anio);
  if (row.fecha && !played || !played && rawYear >= 1985) continue;
  const names = { copa_1936: 'Copas de Primera 1936', copa_liga: 'Copa de la Liga', liguilla: 'Liguilla argentina',
    promocion: 'Promoción argentina', promocional: 'Torneo Promocional' };
  const competition = names[row.competencia] ?? 'Primera División';
  clubs.add(normalize(clubName(row.local))); clubs.add(normalize(clubName(row.visitante)));
  prepare({ date: played, home: row.local, away: row.visitante, score: score(row.goles_local, row.goles_visitante),
    season: seasonName(row.temporada || row.anio), competition, stage: row.torneo, division: 'Primera', country: 'Argentina',
    status: row.tipo === 'jugado' ? undefined : row.tipo, argHome: true, argAway: true, source: historicalSource,
    detail: row.fuente, archiveKey: !played ? String(++undated) : undefined });
}
const datinaAdded = archive.size - domesticCount;
for (const [competition, data] of cups) for (const row of csv(data)) {
  const argHome = /\(ARG\)$/i.test(row.agent_a);
  const argAway = /\(ARG\)$/i.test(row.agent_b);
  if (!argHome && !argAway) continue;
  const timestamp = Number(row.date);
  if (!Number.isFinite(timestamp) || timestamp <= 0) continue;
  const played = date(new Date(timestamp * 1000).toISOString().slice(0, 10));
  if (!played) continue;
  const strip = name => name.replace(/\s+\([A-Z]{3}\)$/, '');
  prepare({ date: played, home: strip(row.agent_a), away: strip(row.agent_b), score: score(row.score_a, row.score_b),
    season: row.season, stage: translateStage(row.stage), competition, argHome, argAway, source: cupSource });
}
let olderCup = '';
try { olderCup = await request('https://raw.githubusercontent.com/lolookw/libertadores-api/main/data/matches.csv'); }
catch (error) { console.warn(error.message); }
for (const row of csv(olderCup)) {
  const argHome = row.pais_local === 'Argentina';
  const argAway = row.pais_visitante === 'Argentina';
  const played = date(row.fecha);
  if (!played || (!argHome && !argAway) || Number(row.temporada) >= 2012) continue;
  prepare({ date: played, home: row.equipo_local, away: row.equipo_visitante, score: score(row.goles_local, row.goles_visitante),
    season: row.temporada, stage: translateStage(row.instancia || row.fase), competition: 'Copa Libertadores', argHome, argAway,
    country: row.pais_sede, venue: row.estadio, source: 'https://github.com/lolookw/Libertadores-1996-2024', detail: row.url_fuente });
}
const intercontinentalClubs = new Map([
  ['boca juniors', 'Boca Juniors'], ['river plate', 'River Plate'], ['racing club', 'Racing Club'],
  ['independiente', 'Independiente'], ['estudiantes', 'Estudiantes de La Plata'], ['velez sarsfield', 'Vélez Sarsfield'],
]);
let edition = '';
let fixture;
for (const raw of intercontinental.split(/\r?\n/)) {
  const line = text(raw);
  const dated = line.match(/^(?:(\d{4})\s+)?(\d{1,2})\/\s*(\d{1,2})\/(\d{2})\s+(.+)$/);
  if (dated) {
    if (dated[1]) edition = dated[1];
    fixture = { date: `19${dated[4]}-${dated[3].padStart(2, '0')}-${dated[2].padStart(2, '0')}`, venue: dated[5] };
    if (Number(dated[4]) < 10) fixture.date = '20' + fixture.date.slice(2);
    continue;
  }
  const result = line.match(/^(.+?)\s+(\d+)-(\d+)\s+([^[]+?)(?:\s+\[([^\]]+)\])?$/);
  if (!fixture || !result || !edition) continue;
  const home = intercontinentalClubs.get(normalize(result[1]));
  const away = intercontinentalClubs.get(normalize(result[4]));
  const shootout = result[5]?.match(/(\d+)-(\d+) pen/);
  if (home || away) prepare({
    date: date(fixture.date), venue: fixture.venue, home: home ?? result[1], away: away ?? result[4].trim(),
    score: score(result[2], result[3]), penalties: shootout ? score(shootout[1], shootout[2]) : null,
    season: edition, stage: 'Final', competition: 'Copa Intercontinental', argHome: Boolean(home), argAway: Boolean(away), source: intercontinentalPage,
  });
  fixture = undefined;
}

for (const row of JSON.parse(clubWorld).matches ?? []) {
  const argHome = /\(ARG\)$/i.test(row.team1);
  const argAway = /\(ARG\)$/i.test(row.team2);
  const played = date(row.date);
  if (!played || (!argHome && !argAway) || !Array.isArray(row.score?.ft)) continue;
  prepare({ date: played, home: row.team1.replace(/\s+\([A-Z]{3}\)$/, ''), away: row.team2.replace(/\s+\([A-Z]{3}\)$/, ''),
    score: row.score.ft, competition: 'Mundial de Clubes', season: '2025', stage: translateStage(row.round ?? row.group ?? ''),
    argHome, argAway, venue: row.ground || undefined, country: 'Estados Unidos', source: 'https://github.com/openfootball/worldcup.json' });
}
const cupAdded = archive.size - domesticCount - datinaAdded;
const unmatched = new Map();
const knownVideos = new Set();
const lookup = new Map();
const opponentAliases = new Map([
  ['nacional mtv', 'nacional'], ['nacional asu', 'nacional paraguay'],
  ['liga deportiva universitaria', 'ldu quito'], ['ldu de quito', 'ldu quito'],
  ['cd guadalajara', 'guadalajara'], ['ca junior', 'junior'], ['junior de barranquilla', 'junior'],
  ['csd colo colo', 'colo colo'], ['gremio fbpa', 'gremio'], ['sao paulo fc', 'sao paulo'],
  ['sc internacional', 'internacional'], ['cr vasco da gama', 'vasco da gama'], ['club atletico penarol', 'penarol'],
  ['internazionale', 'inter milan'], ['fc internazionale', 'inter milan'], ['ac milan', 'milan'],
  ['borussia m gladbach', 'borussia monchengladbach'], ['feijenoord', 'feyenoord'],
]);
function comparable(name) {
  const key = normalize(name);
  return opponentAliases.get(key) ?? key.replace(/^(?:ca|cd|csd|sc|cr|se|fc|club) /, '')
    .replace(/ (?:fc|cf|ec|sc|fr|fbpa)$/, '');
}
function videoKey(played, home, away, competition) {
  const league = family(competition).replace(/^club world cup$/, 'mundial de clubes');
  return [played, comparable(home), comparable(away), league].join('|');
}
for (const row of archive.values()) {
  if (!row.date) continue;
  const key = videoKey(row.date, row.home, row.away, row.competition);
  const entries = lookup.get(key) ?? [];
  entries.push(row);
  lookup.set(key, entries);
}
for (const row of videoPages.flat()) {
  const argHome = row.argHome ?? (row.domestic || clubs.has(normalize(clubName(row.home))));
  const argAway = row.argAway ?? (row.domestic || clubs.has(normalize(clubName(row.away))));
  if (!argHome && !argAway) continue;
  if (knownVideos.has(row.url)) continue;
  knownVideos.add(row.url);
  const home = argHome ? clubName(row.home) : row.home;
  const away = argAway ? clubName(row.away) : row.away;
  const exact = archive.get(makeKey(row.date, home, away));
  const direct = lookup.get(videoKey(row.date, home, away, row.competition)) ?? [];
  const adjacent = [-1, 1].flatMap(offset => lookup.get(videoKey(
    new Date((dayOf(row.date) + offset) * 86400000).toISOString().slice(0, 10), home, away, row.competition,
  )) ?? []);
  const reversed = /Intercontinental|Club World Cup/i.test(row.competition)
    ? lookup.get(videoKey(row.date, away, home, row.competition)) ?? [] : [];
  const match = exact ?? (direct.length === 1 ? direct[0] : direct.length === 0 && adjacent.length === 1 ? adjacent[0]
    : direct.length === 0 && adjacent.length === 0 && reversed.length === 1 ? reversed[0] : undefined);
  if (match) { match.replay = row.url; continue; }
  const found = { ...row, argHome, argAway, replay: row.url, source: row.url, score: null,
    competition: row.competition.replace('Primera División - ARG', 'Primera División').replace('Intercontinental Cup', 'Copa Intercontinental'),
    country: row.domestic ? 'Argentina' : '', division: row.domestic ? division(row.competition) : '' };
  unmatched.set(row.url, found);
}
for (const row of unmatched.values()) prepare(row);

const dictionary = [''];
const indices = new Map([['', 0]]);
function intern(value) {
  const text = String(value ?? '').trim();
  if (!indices.has(text)) { indices.set(text, dictionary.length); dictionary.push(text); }
  return indices.get(text);
}
const rows = [...archive.values()].map(row => [
  row.id, row.date, intern(row.home), intern(row.away), row.score, intern(row.competition), intern(row.season), intern(row.stage),
  intern(row.division), intern(row.country), intern(row.venue), intern(row.kickoff), row.penalties ?? null, intern(row.source), intern(row.detail),
  intern(row.replay), intern(row.status), row.argHome ? 1 : 0, row.argAway ? 1 : 0,
]);
const meta = {
  rows: rows.length, dated: rows.filter(row => row[1]).length, scores: rows.filter(row => row[4]).length,
  domesticCount, datinaAdded, cupAdded, replayLinks: rows.filter(row => row[15]).length, replayOnly: rows.filter(row => row[15] && !row[4]).length,
  since: rows.map(row => row[1]).filter(Boolean).sort()[0], until: rows.map(row => row[1]).filter(Boolean).sort().at(-1),
  clubs: new Set(rows.flatMap(row => [...(row[17] ? [row[2]] : []), ...(row[18] ? [row[3]] : [])])).size,
};
if (rows.length < 60000 || meta.replayLinks < 800) throw new Error('Importación incompleta: ' + JSON.stringify(meta));
await mkdir('public/data', { recursive: true });
await writeFile('public/data/argentina.json.tmp', JSON.stringify({ meta, dictionary, rows }) + '\n');
await rename('public/data/argentina.json.tmp', 'public/data/argentina.json');
console.log(JSON.stringify(meta, null, 2));

function translateStage(stage) {
  return stage.replace('Group stage', 'Fase de grupos').replace('Round of 16', 'Octavos').replace('Quarter-finals', 'Cuartos')
    .replace('Semi-finals', 'Semifinal').replace(/^Round (\d+)/, 'Ronda $1');
}

function text(raw) {
  return raw.replace(/<[^>]+>/g, '').replace(/&#(\d+);/g, (_, number) => String.fromCodePoint(Number(number)))
    .replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').trim();
}

function parseVideoPage(html, domestic) {
  const table = html.match(/<table class="table table-striped table-search">[\s\S]*?<\/table>/)?.[0];
  if (!table) return [];
  return [...table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].flatMap(([, row]) => {
    const url = row.match(/href="(\/es\/partidos-completos\/[\w-]+)"/)?.[1];
    const names = [...row.matchAll(/<span itemprop="name">([^<]+)<\/span>/g)].slice(0, 2).map(item => text(item[1]));
    const fields = Object.fromEntries([...row.matchAll(/<td class="([^" ]+)(?: [^"]*)?"[^>]*>([\s\S]*?)<\/td>/g)].map(item => [item[1], text(item[2])]));
    const match = fields.playing_date?.match(/^(\d+) de ([a-z]+) de (\d{4})$/);
    const month = match && months.indexOf(match[2]) + 1;
    const played = month ? date(match[3] + '-' + String(month).padStart(2, '0') + '-' + match[1].padStart(2, '0')) : null;
    if (!played || !url || names.length !== 2 || !fields.competition) return [];
    return [{ date: played, home: names[0], away: names[1], competition: fields.competition, stage: fields.stage,
      season: seasonName(fields.season), url: footballia + url, domestic }];
  });
}

async function footballiaIndex() {
  const domestic = ['primera-division', 'primera-nacional-b', 'copa-argentina', 'supercopa-arg', 'supercopa-internacional', 'copa-de-la-liga-arg'];
  const international = ['copa-libertadores', 'copa-sudamericana', 'recopa-sudamericana', 'supercopa-libertadores', 'copa-conmebol',
    'intercontinental-cup', 'intercontinental-supercup', 'copa-oro-conmebol', 'copa-master-de-supercopa', 'suruga-bank-championship',
    'uefa-conmebol-club-challenge', 'club-world-cup', 'supercopa-euroamericana'];
  const indexes = await batch([...domestic, ...international], 3, async slug => {
    const url = footballia + '/es/competiciones/' + slug;
    const html = await request(url, true);
    if (!html) return { url, html, pages: 0, domestic: domestic.includes(slug) };
    const pageLinks = [...html.matchAll(/href="[^"]+\bpage=(\d+)"[^>]*>(\d+)<\/a>/g)];
    const pages = Math.max(1, ...pageLinks.map(match => Number(match[2])));
    return { url, html, pages, domestic: domestic.includes(slug) };
  });
  const pages = indexes.flatMap(item => Array.from({ length: item.pages }, (_, index) => ({ ...item, index })));
  const results = await batch(pages, 3, async item => {
    if (item.index === 0) return parseVideoPage(item.html, item.domestic);
    await new Promise(resolve => setTimeout(resolve, 180));
    return parseVideoPage(await request(item.url + '?page=' + (item.index + 1)), item.domestic);
  });
  console.log(`Footballia: ${pages.length} páginas de catálogo leídas.`);
  return results;
}

async function storedVideoIndex() {
  const { dictionary, rows } = JSON.parse(await readFile('public/data/argentina.json', 'utf8'));
  return [rows.filter(row => row[15]).map(row => ({
    date: row[1], home: dictionary[row[2]], away: dictionary[row[3]], competition: dictionary[row[5]],
    season: dictionary[row[6]], stage: dictionary[row[7]], url: dictionary[row[15]],
    argHome: Boolean(row[17]), argAway: Boolean(row[18]),
  }))];
}
