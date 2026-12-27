import { useCallback } from 'react';

// contexts
import { useCacheContext } from './cache-context';

// utils
import { getCacheKey } from './cache-key';

// types
import type { DataCachePolicy } from './data-cache';

export type Api = (path: string, signal?: AbortSignal) => Promise<Response>;
type HeadersHandler = (info: { headers: Headers; receivedAt: number }) => void;

export type DataRequest<
  T = unknown,
  P extends DataCachePolicy | undefined = DataCachePolicy | undefined,
> = {
  (onHeaders?: HeadersHandler, signal?: AbortSignal): Promise<T>;
  readonly cacheKey: string;
  readonly methodKey: string;
  readonly cachePolicy?: P;
  fireAndForget: () => void;
};

type MethodLoader<A extends unknown[], T, P extends DataCachePolicy | undefined> = () => Promise<{
  default: ((api: Api) => (...args: A) => Promise<T>) & { cachePolicy?: P };
}>;

export function useRequest<A extends unknown[], T, P extends DataCachePolicy | undefined>(
  loadMethod: MethodLoader<A, T, P>,
) {
  const { api } = useCacheContext();
  const methodKey = loadMethod.name;

  if (!methodKey) throw new Error('Method loader must be named');

  return useCallback(
    (...args: A): DataRequest<T, P> => {
      let policy: P | undefined;

      async function execute(onHeaders?: HeadersHandler, signal?: AbortSignal) {
        const { default: createMethod } = await loadMethod();
        policy = createMethod.cachePolicy;

        const callApi: Api = async (path, requestSignal) => {
          const response = await api(path, signal ?? requestSignal);
          onHeaders?.({ headers: response.headers, receivedAt: Date.now() });

          return response;
        };

        return createMethod(callApi)(...args);
      }

      return Object.defineProperty(
        Object.assign(execute, {
          methodKey,
          cacheKey: getCacheKey(methodKey, args),
          fireAndForget: () => {
            void Promise.allSettled([execute()]);
          },
        }),
        'cachePolicy',
        { get: () => policy },
      );
    },
    [api, loadMethod, methodKey],
  );
}
