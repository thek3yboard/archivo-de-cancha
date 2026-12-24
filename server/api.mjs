import { ServiceError } from './history.mjs';
import { getReplayReferences } from './replays.mjs';

export function archiveApi() {
  return async (request, response, next) => {
    const url = new URL(request.url ?? '/', 'http://localhost');
    const replay = url.pathname === '/api/replay/references';
    if (!replay && !url.pathname.startsWith('/api/history/')) return next();
    response.setHeader('Content-Type', 'application/json; charset=utf-8');
    response.setHeader('Cache-Control', 'no-store');
    try {
      if (!replay) throw new ServiceError(404, 'El historial externo está desactivado.');
      if (request.method !== 'GET') throw new ServiceError(405, 'Método no permitido.');
      response.end(JSON.stringify(await getReplayReferences(url.searchParams.get('page'))));
    } catch (error) {
      response.statusCode = error instanceof ServiceError ? error.status : 500;
      response.end(JSON.stringify({ error: error instanceof ServiceError ? error.message : 'No se pudo completar la consulta.' }));
    }
  };
}
