import { useMemo, useSyncExternalStore } from 'react';

// contexts
import { useCacheContext } from '../cache-context';

// types
import type { DataRequest } from '../use-request';

type DataState<TData> = {
  isLoading: boolean;
} & (
  | { data: TData; error: null; isError: false }
  | { data: undefined; error: null; isError: false }
  | { data: null; error: unknown; isError: true }
);

/**
 * Returns loading and error state without suspending, for UI with local feedback.
 * A null request is disabled. Preload an enabled request before reading it.
 * isLoading covers initial loads and refreshes; data === undefined identifies a first load.
 */
export function useData<TData>(
  request: DataRequest<TData>,
  options: Readonly<{ mode: 'state' }>,
): DataState<TData>;
export function useData<TData>(
  request: DataRequest<TData> | null,
  options: Readonly<{ mode: 'state' }>,
): DataState<TData> | undefined;

/**
 * Reads a previously preloaded request. A first load suspends the nearest
 * Suspense boundary; a failed request throws to the nearest error boundary.
 * This hook does not start a request. Preload the same key first.
 */
export function useData<TData>(request: DataRequest<TData>): TData;

/**
 * `soft` returns a failed request as data for local error UI. It still suspends
 * on the first load; it only changes how an error is returned.
 */
export function useData<TData>(
  request: DataRequest<TData>,
  options: Readonly<{ mode: 'soft' }>,
): { data: TData; error: null; isError: false } | { data: null; error: unknown; isError: true };

// Optional requests return undefined when disabled, including in soft mode.
export function useData<TData>(request: DataRequest<TData> | null): TData | undefined;
export function useData<TData>(
  request: DataRequest<TData> | null,
  options: Readonly<{ mode: 'soft' }>,
):
  | { data: TData; error: null; isError: false }
  | { data: null; error: unknown; isError: true }
  | undefined;

export function useData<TData>(
  request: DataRequest<TData> | null,
  { mode }: Readonly<{ mode?: 'soft' | 'state' }> = {},
) {
  const { dataCache } = useCacheContext();

  const requestCacheKey = request?.cacheKey;

  const observer = useMemo(
    () => ({
      subscribe: (listener: () => void) =>
        requestCacheKey ? dataCache.subscribeToChanges(requestCacheKey, listener) : () => undefined,
      getData: () => (requestCacheKey ? dataCache.getCacheData<TData>(requestCacheKey) : undefined),
    }),
    [dataCache, requestCacheKey],
  );

  // The cache lives outside React, so this hook reads it and updates the component when it changes.
  const entry = useSyncExternalStore(observer.subscribe, observer.getData, observer.getData);

  if (!request) return undefined;

  // The caller must preload this request with (usePreloadData) before reading request
  if (!entry) throw new Error(`Request is not preloaded: ${requestCacheKey}`);

  if (mode === 'state') {
    // Successful entries retain their data while a refresh promise is active.
    const loading = {
      isLoading: Boolean(entry.promise),
    };

    if (entry.status === 'pending') {
      return { ...loading, data: undefined, error: null, isError: false };
    }

    if (entry.status === 'rejected') {
      return { ...loading, data: null, error: entry.error, isError: true };
    }

    return { ...loading, data: entry.data, error: null, isError: false };
  }

  // Suspend render if request is still executing
  if (entry.status === 'pending') throw entry.promise;

  if (entry.status === 'rejected') {
    if (mode === 'soft') return { data: null, error: entry.error, isError: true };

    throw entry.error;
  }

  if (mode === 'soft') return { data: entry.data, error: null, isError: false };

  return entry.data;
}
