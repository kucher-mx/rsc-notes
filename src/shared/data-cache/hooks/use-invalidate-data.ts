import { useCallback } from 'react';

// contexts
import { useCacheContext } from '../cache-context';

/**
 * Marks every cached variant of a method stale. This does not start a request.
 * The next `usePreloadData` for any variant loads it again and may suspend its reader.
 * Use it when a change makes all cached variants of a method obsolete. Use
 * `useRefreshData` when one specific request needs a fresh result while its
 * previous successful result stays readable.
 */
export function useInvalidateData() {
  const { dataCache } = useCacheContext();

  return useCallback(
    (...methods: Array<() => Promise<unknown>>) => {
      dataCache.invalidateMethods(...methods.map(method => method.name));
    },
    [dataCache],
  );
}
