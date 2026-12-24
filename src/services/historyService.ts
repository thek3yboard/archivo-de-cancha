import type { HistoryCandidate, HistoryKind, HistoryRecord, ReplayReference } from '../types';
import { normalize } from '../utils/matches';

export async function fetchArchiveApi<T>(path: string, params: Record<string, string>, signal?: AbortSignal): Promise<T> {
  const response = await fetch(import.meta.env.BASE_URL + 'api/' + path + '?' + new URLSearchParams(params), { signal });
  const data = await response.json();
  if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'No se pudo completar la consulta.');
  return data as T;
}

const example: HistoryRecord = {
  name: 'Juan Román Riquelme', kind: 'player', source: 'BallerBase',
  sourceUrl: 'https://theballerbase.com/players/juan-roman-riquelme/',
  coverage: 'Registro sénior de clubes y selección mayor publicado por BallerBase con corte al 4/11/2026. Su cobertura histórica puede ser incompleta.',
  totals: { played: 629, goals: 163, assists: 172, yellow: 73, red: 4 },
  rows: [
    { name: 'Boca Juniors', totals: { played: 374, goals: 90, assists: 114 } },
    { name: 'Villarreal', totals: { played: 144, goals: 45, assists: 28 } },
    { name: 'Argentina', totals: { played: 51, goals: 17, assists: 20 } },
    { name: 'Barcelona', totals: { played: 42, goals: 6, assists: 10 } },
    { name: 'Argentinos Juniors', totals: { played: 18, goals: 5, assists: 0 } },
  ],
};

export async function searchHistory(kind: HistoryKind, query: string, signal?: AbortSignal) {
  const hasExample = kind === 'player' && normalize(query).length >= 4 && normalize(example.name).includes(normalize(query));
  const hint: HistoryCandidate[] = hasExample ? [{ id: 'archive-riquelme', name: example.name, detail: 'Ficha histórica de referencia' }] : [];
  try {
    return { options: [...hint, ...await fetchArchiveApi<HistoryCandidate[]>('history/search', { kind, q: query }, signal)] };
  } catch (error) {
    if (signal?.aborted) throw error;
    if (!hint.length) throw error;
    return { options: hint, note: error instanceof Error ? error.message : undefined };
  }
}

export function getHistory(kind: HistoryKind, id: string, signal?: AbortSignal): Promise<HistoryRecord> {
  if (kind === 'player' && id === 'archive-riquelme') return Promise.resolve(example);
  return fetchArchiveApi('history/details', { kind, id }, signal);
}

export function getReplayReferences(page: string) {
  return fetchArchiveApi<{ references: ReplayReference[]; partCount?: number }>('replay/references', { page });
}
