import { createHistoryService, ServiceError } from './history.mjs';
import { getReplayReferences } from './replays.mjs';
import { nationalHistory, searchNational } from './national.mjs';

export function archiveApi(token) {
  const history = createHistoryService(token);
  return async (request, response, next) => {
    const url = new URL(request.url ?? '/', 'http://localhost');
    if (!['/api/history/search', '/api/history/details', '/api/replay/references'].includes(url.pathname)) return next();
    response.setHeader('Content-Type', 'application/json; charset=utf-8');
    response.setHeader('Cache-Control', 'no-store');
    try {
      if (request.method !== 'GET') throw new ServiceError(405, 'Método no permitido.');
      const kind = url.searchParams.get('kind');
      let payload;
      if (url.pathname === '/api/replay/references') {
        payload = await getReplayReferences(url.searchParams.get('page'));
      } else {
        if (!['player', 'team'].includes(kind)) throw new ServiceError(400, 'Tipo de búsqueda inválido.');
        if (url.pathname.endsWith('/search')) {
          const query = url.searchParams.get('q') ?? '';
          const national = kind === 'team' ? await searchNational(query) : [];
          if (!token && national.length) payload = national;
          else {
            try { payload = [...national, ...await history.search(kind, query)]; }
            catch (error) {
              if (!national.length) throw error;
              payload = national;
            }
          }
        }
        else {
          const id = url.searchParams.get('id') ?? '';
          if (kind === 'team' && id.startsWith('national:')) {
            payload = await nationalHistory(id);
            if (!payload) throw new ServiceError(404, 'La selección no figura en el registro histórico.');
          } else {
            if (!/^\d{1,12}$/.test(id)) throw new ServiceError(400, 'Identificador inválido.');
            payload = await history.details(kind, id);
          }
        }
      }
      response.end(JSON.stringify(payload));
    } catch (error) {
      response.statusCode = error instanceof ServiceError ? error.status : 500;
      response.end(JSON.stringify({ error: error instanceof ServiceError ? error.message : 'No se pudo completar la consulta.' }));
    }
  };
}
