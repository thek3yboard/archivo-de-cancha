import type { Match, Player, Team } from '../types';
import { footballiaGoalEvent } from './footballiaPilot';
import { normalize } from '../utils/matches';
import type { PilotReference, PublishedGoal } from './footballiaPilot';

const starters = (entries: [number, string][]): Player[] => entries.map(([number, name]) => ({ number, name, starter: true }));

const superclasico2026 = {
  source: 'https://superclasico.com.ar/partido/boca-1-river-0-torneo-clausura-2026-11-01/',
  home: {
    coach: 'Rodolfo Arruabarrena',
    players: starters([
      [1, 'Álvaro Montero'], [17, 'Leandro Lozano'], [2, 'Lautaro Di Lollo'], [42, 'Facundo Herrera'],
      [3, 'Lautaro Blanco'], [25, 'Santiago Ascacíbar'], [5, 'Leandro Paredes'], [18, 'Milton Delgado'],
      [19, 'Leonel Flores'], [16, 'Miguel Merentiel'], [22, 'Sebastián Villa'],
    ]),
  },
  away: {
    coach: 'Leonardo Ponzio',
    players: starters([
      [41, 'Santiago Beltrán'], [29, 'Gonzalo Montiel'], [28, 'Lucas Martínez Quarta'], [30, 'Nicolás Otamendi'],
      [21, 'Marcos Acuña'], [50, 'Tobías Andrada'], [44, 'Lucas Silva'], [26, 'Tomás Galván'],
      [23, 'Thiago Almada'], [10, 'Ángel Correa'], [18, 'Lucas Beltrán'],
    ]),
  },
};

export function withCatalogLineup(match: Match): Match {
  if (match.id !== 'arg-84dcee765a4e1df4d825' || match.home.players.length || match.away.players.length) return match;
  return {
    ...match,
    home: { ...match.home, ...superclasico2026.home },
    away: { ...match.away, ...superclasico2026.away },
    lineupSource: superclasico2026.source,
  };
}

type PublishedTeam = Pick<Team, 'players' | 'coach'>;

export interface PublishedMatchDetail {
  page: string;
  home?: PublishedTeam;
  away?: PublishedTeam;
  refs?: PilotReference[];
  score?: [number, number];
  venue?: string;
  goals?: PublishedGoal[];
}

export function withPublishedMatchDetail(match: Match, detail?: PublishedMatchDetail): Match {
  if (!detail) return match;
  const hasNewLineup = (!match.home.players.length && detail.home?.players.length) ||
    (!match.away.players.length && detail.away?.players.length);
  const withTeam = (team: Team, published?: PublishedTeam): Team => ({
    ...team,
    coach: team.coach ?? published?.coach,
    players: team.players.length ? team.players : published?.players ?? team.players,
  });
  const recordedGoals = new Set(match.events.filter(event => event.type === 'goal').map(event =>
    [event.side, event.player, event.minute, event.period].join('|')));
  const extraGoals = match.source === 'statsbomb' ? [] : (detail.goals ?? [])
    .map((goal, index) => footballiaGoalEvent(goal, 'footballia-event-' + index, match.format))
    .filter(event => !recordedGoals.has([event.side, event.player, event.minute, event.period].join('|')));
  const teams = { home: withTeam(match.home, detail.home), away: withTeam(match.away, detail.away) };
  const events = extraGoals.length ? [...match.events, ...extraGoals].sort((a, b) => a.period - b.period || a.time - b.time) : match.events;
  return {
    ...match,
    score: match.score ?? detail.score ?? null,
    venue: match.venue ?? detail.venue,
    events: match.source === 'statsbomb' ? events : events.map(event => {
      if (event.type !== 'goal' || !event.player) return event;
      const label = ' ' + normalize(event.player) + ' ';
      const candidates = teams[event.side].players.filter(player => (' ' + normalize(player.name) + ' ').includes(label));
      return candidates.length === 1 ? { ...event, player: candidates[0].name } : event;
    }),
    ...teams,

    lineupSource: match.lineupSource ?? (hasNewLineup ? detail.page : undefined),
  };
}
