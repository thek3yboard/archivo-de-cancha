import type { Match } from '../types';

export const recordingStatuses = ['linked', 'footballia', 'missing'] as const;
export type RecordingStatus = typeof recordingStatuses[number];

type CoverageCounts = Record<RecordingStatus, number>;

export interface EditionCoverage {
  season: string;
  total: number;
  matches: Record<RecordingStatus, Match[]>;
}

interface CompetitionCoverage {
  name: string;
  total: number;
  counts: CoverageCounts;
  editions: Map<string, EditionCoverage>;
}

export function groupCatalogCoverage(matches: Match[], videoIds: ReadonlySet<string>) {
  const counts: CoverageCounts = { linked: 0, footballia: 0, missing: 0 };
  const competitions = new Map<string, CompetitionCoverage>();
  for (const match of matches) {
    let competition = competitions.get(match.competition);
    if (!competition) {
      competition = {
        name: match.competition, total: 0, counts: { linked: 0, footballia: 0, missing: 0 }, editions: new Map(),
      };
      competitions.set(match.competition, competition);
    }
    const season = match.season || 'Sin edición';
    let edition = competition.editions.get(season);
    if (!edition) {
      edition = { season, total: 0, matches: { linked: [], footballia: [], missing: [] } };
      competition.editions.set(season, edition);
    }
    const status = videoIds.has(match.id) ? 'linked' : match.replayPage ? 'footballia' : 'missing';
    counts[status]++;
    competition.counts[status]++;
    competition.total++;
    edition.total++;
    edition.matches[status].push(match);
  }

  return {
    total: matches.length,
    counts,
    competitions: [...competitions.values()].sort((a, b) => a.name.localeCompare(b.name, 'es')),
  };
}
