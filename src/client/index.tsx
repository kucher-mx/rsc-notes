import { StrictMode } from 'react';
import { hydrateRoot } from 'react-dom/client';

// contexts
import { DataCacheContext } from '../shared/data-cache/cache-context';

// utils
import { DataCache } from '../shared/data-cache/data-cache';

// types
import type { DataCacheSnapshot } from '../shared/data-cache/data-cache';
import type { Api } from '../shared/data-cache/use-request';

// components
import { App } from '../shared/components/app/app';

declare global {
  interface Window {
    __INITIAL_STATE__?: DataCacheSnapshot;
  }
}

const container = document.getElementById('root');

if (!container) throw new Error('Root element not found');

const api: Api = (path, signal) => fetch(path, { signal });
const dataCache = new DataCache({
  unusedDataRetentionMs: 15_000,
  executeRequest: async (key, request) => {
    const value = await request();
    const { cachePolicy } = request;

    if (!cachePolicy) throw new Error(`Missing cache policy for ${key}`);

    return { value, cachePolicy };
  },
});

dataCache.restoreCacheSnapshot(window.__INITIAL_STATE__ ?? null);
delete window.__INITIAL_STATE__;

hydrateRoot(
  container,
  <StrictMode>
    <DataCacheContext.Provider value={{ api, dataCache }}>
      <App />
    </DataCacheContext.Provider>
  </StrictMode>,
);
