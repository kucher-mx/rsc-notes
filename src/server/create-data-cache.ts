// utils
import { DataCache } from '../shared/data-cache/data-cache';
import { nodeProcessDataCache } from './node-process-data-cache';

function getExpiry(headers: Headers, receivedAt: number) {
  const directives = (headers.get('cache-control') ?? '')
    .toLowerCase()
    .split(',')
    .map(item => item.trim());
  const maxAge = Number(directives.find(item => /^max-age=\d+$/u.test(item))?.slice(8));
  const age = Number(headers.get('age') ?? 0);

  if (
    !directives.includes('public') ||
    directives.some(item => ['private', 'no-store', 'no-cache'].includes(item.split('=')[0])) ||
    !Number.isSafeInteger(maxAge) ||
    !Number.isSafeInteger(age) ||
    age < 0
  )
    return 0;

  return receivedAt + Math.max(0, maxAge - age) * 1000;
}

export function createServerDataCache() {
  return new DataCache({
    executeRequest: async (key, request) => {
      async function load() {
        const deadlines: number[] = [];
        const value = await request(({ headers, receivedAt }) => {
          deadlines.push(getExpiry(headers, receivedAt));
        });

        const freshUntil =
          request.cachePolicy === 'process-cache' && deadlines.length
            ? Math.min(...deadlines)
            : null;

        return { value, freshUntil };
      }

      const cached = nodeProcessDataCache.get(key, load);

      if (cached) return { value: cached.value, cachePolicy: 'process-cache' as const };

      const result = await load();
      const { cachePolicy } = request;

      if (!cachePolicy) throw new Error(`Missing cache policy for ${key}`);

      if (cachePolicy === 'process-cache') nodeProcessDataCache.set(key, result);

      return { value: result.value, cachePolicy };
    },
  });
}
