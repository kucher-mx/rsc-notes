import { createContext, useContext } from 'react';

// types
import type { DataCache } from './data-cache';
import type { Api } from './use-request';

type CacheContext = {
  dataCache: DataCache;
  api: Api;
};

export const DataCacheContext = createContext<CacheContext | null>(null);

export function useCacheContext() {
  const context = useContext(DataCacheContext);

  if (!context) throw new Error('Data cache is missing');

  return context;
}
