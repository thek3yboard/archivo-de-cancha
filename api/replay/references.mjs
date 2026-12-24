import { archiveApi } from '../../server/api.mjs';

const handle = archiveApi();

export default function handler(request, response) {
  return handle(request, response, () => {
    response.statusCode = 404;
    response.end();
  });
}
