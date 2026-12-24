import type { Match, MatchEvent, ReplayReference, Side, VideoPoint, VideoSource } from '../types';
import { synchronizeFromGoals } from '../utils/video';

export interface PilotReference extends ReplayReference {
  base?: number;
}

export interface FootballiaReplayMatch {
  id: string;
  group?: 'Argentina' | 'Boca' | 'River';
  page: string;
  reverse: boolean;
  expected: number;
  parts: Array<{ id: string; url: string }>;
  refs: PilotReference[];
  fixture?: {
    date: string;
    season: string;
    stage: string;
    home: string;
    away: string;
  };
}

export interface FootballiaCatalog {
  matches: FootballiaReplayMatch[];
}

const opposite = (side: Side): Side => side === 'home' ? 'away' : 'home';

function publishedGoals(references: PilotReference[], source: VideoSource) {
  const cues: Record<string, VideoPoint> = {};
  const events: MatchEvent[] = [];
  for (const [index, reference] of references.entries()) {
    const part = source.parts.find(item => item.mediaId === reference.mediaId);
    if (!part || !reference.side || !reference.player || !reference.minute) continue;
    const base = reference.base ?? reference.minute;
    const period = base <= 45 ? 1 : base <= 90 ? 2 : base <= 105 ? 3 : 4;
    const relativeMinute = Math.max(0, reference.minute - 1 - [0, 0, 45, 90, 105][period]);
    const id = 'footballia-gol-' + index;
    events.push({
      id, side: reference.side, type: 'goal', player: reference.player, period,
      minute: reference.minute - 1, second: 0, time: relativeMinute * 60, outcome: 'Gol',
    });
    cues[id] = { partId: part.id, seconds: reference.seconds };
  }
  return { events, replay: { ...source, cues } };
}

export function withFootballiaReplay(match: Match, pilot: FootballiaReplayMatch): Match {
  const source: VideoSource = {
    parts: pilot.parts.map(part => ({ ...part, kind: 'url', mediaId: part.id })),
    anchors: [],
  };
  const references = pilot.refs.map(reference => pilot.reverse && reference.side
    ? { ...reference, side: opposite(reference.side) }
    : reference);
  const detail = match.source === 'statsbomb'
    ? { events: match.events, replay: synchronizeFromGoals(source, match.events, references).source }
    : publishedGoals(references, source);
  return {
    ...match, ...detail, replayPage: pilot.page,
    stage: match.id === '3889149' ? 'Final' : match.stage,
    publishedGoals: match.source !== 'statsbomb' && detail.events.length > 0,
  };
}
