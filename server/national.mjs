import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const file = resolve('server/data/national-history.json');
let dataset;
const load = () => dataset ??= readFile(file, 'utf8').then(JSON.parse);
const normalize = value => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
const aliases = {
  France: 'Francia', Brazil: 'Brasil', Germany: 'Alemania', Italy: 'Italia', England: 'Inglaterra', Spain: 'España',
  Netherlands: 'Países Bajos', Morocco: 'Marruecos', Croatia: 'Croacia', Switzerland: 'Suiza', Japan: 'Japón',
  'United States': 'Estados Unidos', 'South Korea': 'Corea del Sur', 'Czech Republic': 'República Checa',
  Belgium: 'Bélgica', Denmark: 'Dinamarca', Sweden: 'Suecia', Scotland: 'Escocia', Poland: 'Polonia',
  Wales: 'Gales', Greece: 'Grecia', Austria: 'Austria', Egypt: 'Egipto', Russia: 'Rusia', 'Qatar': 'Catar',
  'Saudi Arabia': 'Arabia Saudita', Tunisia: 'Túnez', Cameroon: 'Camerún', 'Ivory Coast': 'Costa de Marfil',
  'South Africa': 'Sudáfrica', 'New Zealand': 'Nueva Zelanda', Finland: 'Finlandia', Norway: 'Noruega',
};

export async function searchNational(query) {
  const text = normalize(query);
  if (text.length < 3) return [];
  const teams = await load();
  return Object.keys(teams).filter(name => normalize(name).includes(text) || normalize(aliases[name] ?? '').includes(text))
    .sort((left, right) => Number([right, aliases[right]].some(name => name && normalize(name) === text)) -
      Number([left, aliases[left]].some(name => name && normalize(name) === text)))
    .slice(0, 40).map(name => ({ id: 'national:' + name, name: aliases[name] ?? name, detail: 'Selección mayor masculina · resultados históricos' }));
}

export async function nationalHistory(id) {
  const teams = await load();
  const name = id.slice('national:'.length);
  const team = Object.hasOwn(teams, name) ? teams[name] : undefined;
  if (!team) return undefined;
  const keys = ['played', 'wins', 'draws', 'losses', 'goals', 'conceded'];
  const metrics = counts => Object.fromEntries(keys.map((key, index) => [key, counts[index]]));
  const totals = keys.map((_, index) => Object.values(team.rows).reduce((sum, counts) => sum + counts[index], 0));
  const rows = Object.entries(team.rows).map(([name, counts]) => ({ name, totals: metrics(counts) }))
    .sort((a, b) => b.totals.played - a.totals.played);
  return {
    name: aliases[name] ?? name, kind: 'team', source: 'Mart Jürisoo · International football results',
    sourceUrl: 'https://github.com/martj42/international_results',
    coverage: `Selección mayor masculina, incluidos amistosos internacionales. Resultados del ${team.first} al ${team.last}. Las tandas conservan el empate del partido.`,
    totals: metrics(totals), rows,
  };
}
