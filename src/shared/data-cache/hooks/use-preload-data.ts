import { useEffect } from 'react';

// contexts
import { useCacheContext } from '../cache-context';

// constants
import { IS_NODE } from '../env';

// types
import type { DataCachePolicy } from '../data-cache';
import type { DataRequest } from '../use-request';

/**
 * Starts a page request, or reuses its cached result. Call it before `useData`.
 * Call all preloads before the first read so independent requests start in
 * parallel. `null` skips loading. After commit, the hook keeps this key in the
 * browser cache until the key changes or the component unmounts.
 *
 * `onError` runs once for a newly started failed preload in the browser. A cache
 * hit does not report the error again. Handle action and refresh errors in the
 * action's own `catch` instead.
 */
export function usePreloadData<TData>(
  request: DataRequest<TData, DataCachePolicy> | null,
  options: Readonly<{
    keepRecentRequests?: 2 | 3 | 4 | 5;
    onError?: (error: Error) => void;
  }> = {},
) {
  const { dataCache } = useCacheContext();

  const requestCacheKey = request?.cacheKey;

  // Start the request during render so `useData` can pass its Promise to Suspense in the same render.
  if (request)
    void dataCache.load(request, {
      keepRecentRequests: options.keepRecentRequests,
      onError: IS_NODE ? undefined : options.onError,
    });

  // Claim ownership after commit so abandoned renders do not retain data.
  // Release it when the key changes or the component unmounts.
  useEffect(
    () => (requestCacheKey ? dataCache.registerOwner(requestCacheKey) : undefined),
    [dataCache, requestCacheKey],
  );
}
