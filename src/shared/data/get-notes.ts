// types
import type { Api } from '../data-cache/use-request';
import type { Note } from './notes';

function getNotes(api: Api) {
  return async (): Promise<Note[]> => {
    const response = await api('/api/notes');

    if (!response.ok) throw new Error('Unable to load notes');

    return response.json();
  };
}

export default Object.assign(getNotes, { cachePolicy: 'process-cache' as const });
