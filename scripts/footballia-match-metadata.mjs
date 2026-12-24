import { parseReplayHtml } from '../server/replays.mjs';

const sides = ['home', 'away'];

export function decode(value) {
  const entities = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
  return value.replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt|nbsp);/gi, (_, entity) => {
    if (entity.startsWith('#x')) return String.fromCodePoint(Number.parseInt(entity.slice(2), 16));
    if (entity.startsWith('#')) return String.fromCodePoint(Number(entity.slice(1)));
    return entities[entity.toLowerCase()];
  }).trim();
}

function rows(html, group) {
  const start = html.indexOf('<tr class="' + group + '">');
  if (start < 0) return [];
  const tables = html.slice(start).matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/g);
  const teams = [];
  for (const [, table] of tables) {
    const players = [];
    for (const [, row] of table.matchAll(/<tr class="player"[^>]*\bitemprop="competitor"[^>]*>([\s\S]*?)<\/tr>/g)) {
      const name = row.match(/<a\b[^>]*\btitle="([^"]+)"[^>]*>/)?.[1]
        ?? row.match(/<span itemprop="name">([^<]+)<\/span>/)?.[1];
      if (!name) continue;
      const number = Number(row.match(/<td class="team_number"[^>]*>\s*(\d+)\s*<\/td>/)?.[1] ?? 0);
      players.push({ name: decode(name), number, starter: group === 'starters' });
    }
    teams.push(players);
    if (teams.length === 2) break;
  }
  return teams;
}

export function matchDetails(html, entry) {
  if (!/itemtype="http:\/\/schema\.org\/SportsEvent"/.test(html)) throw new Error('Sin ficha estructurada');
  const starters = rows(html, 'starters');
  const reserves = rows(html, 'reserves');
  const coaches = rows(html, 'coaches');
  const { references } = parseReplayHtml(html);
  const mediaIds = new Set(entry.parts.map(part => part.id));
  const result = { page: entry.page, schema: 2 };
  const score = html.match(/id="show_result"[^>]*>[^<]*<\/a>\s*<span\b[^>]*>\s*(\d+)\s*:\s*(\d+)/);
  if (score) result.score = (entry.reverse ? [score[2], score[1]] : [score[1], score[2]]).map(Number);
  const venue = html.match(/class="venue"[^>]*>[\s\S]*?<span itemprop="name">([^<]+)<\/span>/)?.[1];
  if (venue) result.venue = decode(venue);
  const goals = [];
  for (const [, side, body] of html.matchAll(/<div class="goal (home|away)">([\s\S]*?)<\/div>/g)) {
    const player = body.match(/<a\b[^>]*>([^<]+)<\/a>/)?.[1] ?? body.match(/<span\b[^>]*>([^<]+)<\/span>/)?.[1];
    const stamp = body.match(/<span>\s*(\d+)(?:\s*\+\s*(\d+))?(?:&#39;|’|')/);
    if (!player || !stamp || Number(stamp[1]) < 1) continue;
    const base = Number(stamp[1]);
    const minute = base + Number(stamp[2] ?? 0);
    const orientedSide = entry.reverse ? (side === 'home' ? 'away' : 'home') : side;
    goals.push({ side: orientedSide, player: decode(player), base, minute });
  }
  if (goals.length) result.goals = goals;
  for (const [index, side] of sides.entries()) {
    const source = entry.reverse ? 1 - index : index;
    const players = starters[source]?.length ? [...starters[source], ...(reserves[source] ?? [])] : [];
    const coach = coaches[source]?.[0]?.name;
    if (players.length || coach) result[side] = { players, coach };
  }
  const refs = references.filter(ref => mediaIds.has(ref.mediaId));
  if (refs.length) result.refs = refs;
  return result;
}
