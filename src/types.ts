export type Side = 'home' | 'away';
export type EventType = 'goal' | 'shot' | 'yellow' | 'red' | 'substitution';
export type Point = [number, number];

export interface Team {
  name: string;
  flag: string;
  coach?: string;
  formation?: number;
  players: Player[];
}

export interface Player {
  name: string;
  number: number;
  position?: number;
  starter?: boolean;
}

export interface MatchEvent {
  id: string;
  side: Side;
  type: EventType;
  player: string;
  minute: number;
  second: number;
  period: number;
  time: number;
  outcome?: string;
  detail?: string;
  assist?: string;
  location?: Point;
  end?: Point;
  xg?: number;
}

export interface Stat {
  label: string;
  home: number;
  away: number;
  format?: 'decimal' | 'percent';
}

export interface Match {
  id: string;
  competition: string;
  season: string;
  stage: string;
  scope: string;
  category: string;
  format: string;
  venue?: string;
  country?: string;
  division?: string;
  referee?: string;
  date?: string;
  home: Team;
  away: Team;
  score: [number, number] | null;
  events: MatchEvent[];
  stats: Record<string, Stat[]>;
  source: 'statsbomb' | 'video' | 'results';
  sourceUrl?: string;
  sourceDetail?: string;
  lineupSource?: string;
  eventsSource?: string;
  kickoff?: string;
  status?: string;
  penalties?: [number, number];
  videoUrl?: string;
  replayPage?: string;
  replay?: VideoSource;
  publishedGoals?: boolean;
}

export type Anchors = Partial<Record<number, number>>;
export interface VideoPart {
  id: string;
  kind: 'url' | 'file';
  url?: string;
  fileName?: string;
  label?: string;
  mediaId?: string;
  duration?: number;
  continuous?: boolean;
}

export interface VideoPoint {
  partId: string;
  seconds: number;
}

export interface VideoAnchor extends VideoPoint {
  period: number;
  clock: number;
  estimated?: boolean;
}

export interface VideoSource {
  parts: VideoPart[];
  anchors: VideoAnchor[];
  cues?: Record<string, VideoPoint>;
}

export interface ReplayReference {
  mediaId: string;
  seconds: number;
  side?: Side;
  player?: string;
  minute?: number;
}

export type HistoryKind = 'player' | 'team';
export type HistoryMetric = 'played' | 'goals' | 'assists' | 'yellow' | 'red' | 'wins' | 'draws' | 'losses' | 'conceded';
export type HistoryTotals = Partial<Record<HistoryMetric, number>>;
export interface HistoryCandidate {
  id: string;
  name: string;
  detail?: string;
}
export interface HistoryRecord {
  name: string;
  kind: HistoryKind;
  source: string;
  sourceUrl: string;
  coverage: string;
  partial?: boolean;
  totals: HistoryTotals;
  rows: Array<{ name: string; totals: HistoryTotals }>;
  metricCoverage?: Partial<Record<HistoryMetric, { rows: number; total: number }>>;
}
