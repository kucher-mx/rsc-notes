import { useCallback } from 'react';

// contexts
import { useCacheContext } from '../cache-context';

// constants
import { IS_NODE } from '../env';

// types
import type { DataCachePolicy } from '../data-cache';
import type { DataRequest } from '../use-request';

/**
 * Each call waits for any active request with the same key to finish, then
 * starts its own request even if the previous one failed. Old successful data
 * stays visible while loading and after a failed refresh. Handle the error
 * in the action that called `refresh`. A successful preceding write stays applied.
 * Available only in the browser. Use `useInvalidateData` when all cached
 * variants of a method are obsolete and the next preload should reload them.
 */
export function useRefreshData() {
  const { dataCache } = useCacheContext();

  return useCallback(
    async <TData>(request: DataRequest<TData, DataCachePolicy>): Promise<TData> => {
      if (IS_NODE) throw new Error('Refetch is unavailable during SSR');

      const result = await dataCache.load(request, { bypassCache: true });

      if ('error' in result) throw result.error;

      return result.value;
    },
    [dataCache],
  );
}
