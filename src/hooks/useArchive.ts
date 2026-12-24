import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { getMatches } from '../services/archiveService';
import { listSavedVideoIds } from '../services/videoService';
import type { Match } from '../types';
import { emptyFilters, matchesFilters, sortMatches } from '../utils/filters';
import type { FilterKey, SortMode } from '../utils/filters';

export function useArchive() {
  const [matches, setMatches] = useState<Match[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState(emptyFilters);
  const [sort, setSort] = useState<SortMode>('featured');
  const [videoVersion, setVideoVersion] = useState(0);
  const deferred = useDeferredValue(filters);
  useEffect(() => {
    const controller = new AbortController();
    getMatches(controller.signal).then(data => {
      setMatches(data);
      setLoading(false);
    }).catch((error: Error) => {
      if (!controller.signal.aborted) {
        setError(error.message);
        setLoading(false);
      }
    });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    const refresh = () => setVideoVersion(version => version + 1);
    window.addEventListener('storage', refresh);
    window.addEventListener('archive-video-change', refresh);
    return () => {
      window.removeEventListener('storage', refresh);
      window.removeEventListener('archive-video-change', refresh);
    };
  }, []);
  const internalVideoIds = useMemo(() => {
    // Re-read when another player window saves a source.
    void videoVersion;
    const saved = listSavedVideoIds();
    return new Set(matches.filter(match => match.videoUrl || match.replay?.parts.length || saved.has(match.id)).map(match => match.id));
  }, [matches, videoVersion]);
  const videoIds = useMemo(() => new Set(matches.filter(match => internalVideoIds.has(match.id) || match.replayPage).map(match => match.id)),
    [matches, internalVideoIds]);
  const orderedMatches = useMemo(() => sortMatches(matches, sort), [matches, sort]);
  const results = useMemo(() => deferred === emptyFilters || !Object.values(deferred).some(Boolean) ? orderedMatches
    : orderedMatches.filter(match => matchesFilters(match, deferred, videoIds.has(match.id))), [orderedMatches, deferred, videoIds]);
  const options = useMemo(() => {
    const unique = (items: string[]) => [...new Set(items.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
    return {
      teams: unique(matches.flatMap(match => [match.home.name, match.away.name])),
      players: unique(matches.flatMap(match => [...match.home.players, ...match.away.players].map(player => player.name))),
      coaches: unique(matches.flatMap(match => [match.home.coach ?? '', match.away.coach ?? ''])),
      referees: unique(matches.map(match => match.referee ?? '')),
      venues: unique(matches.map(match => match.venue ?? '')),
      competition: unique(matches.map(match => match.competition)),
      season: unique(matches.map(match => match.season)).reverse(),
      stage: unique(matches.map(match => match.stage)),
      scope: unique(matches.map(match => match.scope)),
      category: unique(matches.map(match => match.category)),
      format: unique(matches.map(match => match.format)),
      country: unique(matches.map(match => match.country ?? '')),
      division: unique(matches.map(match => match.division ?? 'Sin división')),
    };
  }, [matches]);
  const changeFilter = (key: FilterKey, value: string) => setFilters(previous => ({ ...previous, [key]: value }));
  const clear = () => setFilters(emptyFilters);
  return { matches, results, options, filters, videoIds, internalVideoIds, loading, error, sort, setSort, changeFilter, clear };
}

export type ArchiveOptions = ReturnType<typeof useArchive>['options'];
