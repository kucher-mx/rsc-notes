// constants
import { notes } from './notes';

// types
import type { Api } from '../shared/data-cache/use-request';

export const serverApi: Api = async (path, signal) => {
  signal?.throwIfAborted();

  if (path === '/api/notes') {
    return Response.json(notes, { headers: { 'Cache-Control': 'public, max-age=60' } });
  }

  return new Response('Not Found', { status: 404 });
};
