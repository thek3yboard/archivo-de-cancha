import { mkdir, writeFile } from 'node:fs/promises';

const sourceUrl = 'https://raw.githubusercontent.com/martj42/international_results/master/results.csv';
const response = await fetch(sourceUrl, { signal: AbortSignal.timeout(25000) });
if (!response.ok) throw new Error('No se pudo descargar el archivo de resultados: ' + response.status);
const csv = await response.text();
const teams = new Map();
let matchCount = 0;
for (const line of csv.trim().split(/\r?\n/).slice(1)) {
  const fields = [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map(match => (match[1] ?? match[2]).replaceAll('""', '"'));
  const [date, home, away, homeGoals, awayGoals, competition] = fields;
  if (!homeGoals || !awayGoals || !home || !away || !date || !competition) continue;
  matchCount++;
  for (const [name, scored, against] of [[home, Number(homeGoals), Number(awayGoals)], [away, Number(awayGoals), Number(homeGoals)]]) {
    const team = teams.get(name) ?? { first: date, last: date, rows: {} };
    if (date < team.first) team.first = date;
    if (date > team.last) team.last = date;
    const stats = team.rows[competition] ?? [0, 0, 0, 0, 0, 0];
    stats[0]++;
    stats[1] += Number(scored > against);
    stats[2] += Number(scored === against);
    stats[3] += Number(scored < against);
    stats[4] += scored;
    stats[5] += against;
    team.rows[competition] = stats;
    teams.set(name, team);
  }
}
await mkdir('server/data', { recursive: true });
await writeFile('server/data/national-history.json', JSON.stringify(Object.fromEntries(teams)) + '\n');
console.log(`${matchCount} partidos y ${teams.size} selecciones procesados.`);
