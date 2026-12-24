import type { Match, ReplayReference, VideoSource } from '../types';
import { synchronizeFromGoals } from '../utils/video';

const page = 'https://footballia.eu/matches/argentina-france-world-cup';

const playlist: VideoSource = {
  parts: [
    { id: '50313', kind: 'url', mediaId: '50313', url: 'https://videos.footballia.net/uploads/video/source_file/50313/2022_Argentina_-_France_-_1.mp4' },
    { id: '50314', kind: 'url', mediaId: '50314', url: 'https://videos.footballia.net/uploads/video/source_file/50314/2022_Argentina_-_France_-_2.mp4' },
    { id: '50315', kind: 'url', mediaId: '50315', url: 'https://videos.footballia.net/uploads/video/source_file/50315/2022_Argentina_-_France_-_3.mp4' },
    { id: '50316', kind: 'url', mediaId: '50316', url: 'https://videos.footballia.net/uploads/video/source_file/50316/2022_Argentina_-_France_-_4.mp4' },
    { id: '50317', kind: 'url', mediaId: '50317', url: 'https://videos.footballia.net/uploads/video/source_file/50317/2022_Argentina_-_France_-_5.mp4' },
    { id: '50318', kind: 'url', mediaId: '50318', url: 'https://videos.footballia.net/uploads/video/source_file/50318/2022_Argentina_-_France_-_6.mp4' },
  ],
  anchors: [],
};

const references: ReplayReference[] = [
  { mediaId: '50313', seconds: 1946, side: 'home', player: 'Messi', minute: 23 },
  { mediaId: '50313', seconds: 2718, side: 'home', player: 'Di María', minute: 36 },
  { mediaId: '50314', seconds: 2180, side: 'away', player: 'Mbappé', minute: 80 },
  { mediaId: '50314', seconds: 2263, side: 'away', player: 'Mbappé', minute: 81 },
  { mediaId: '50315', seconds: 1382, side: 'home', player: 'Messi', minute: 109 },
  { mediaId: '50315', seconds: 1937, side: 'away', player: 'Mbappé', minute: 118 },
  { mediaId: '50316', seconds: 111 },
];

export function withFinalReplay(match: Match): Match {
  return { ...match, replayPage: page, replay: synchronizeFromGoals(playlist, match.events, references).source };
}
