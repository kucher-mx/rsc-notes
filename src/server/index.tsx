import { text } from 'node:stream/consumers';
import { prerenderToNodeStream } from 'react-dom/static';
import { Router } from 'wouter';

// contexts
import { DataCacheContext } from '../shared/data-cache/cache-context';

// utils
import { serverApi } from './api';
import { createServerDataCache } from './create-data-cache';
import { renderDocument } from './render-document';

// types
import type { ManifestData } from '@rsbuild/core';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { SsrContext } from 'wouter';

// components
import { App } from '../shared/components/app/app';

export { serveStatic } from './serve-static';

type Dependencies = {
  getManifest: () => ManifestData;
};

export async function requestHandler(
  req: IncomingMessage,
  res: ServerResponse,
  { getManifest }: Dependencies,
) {
  if (req.method !== 'GET' || req.url?.startsWith('/static/')) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');

    return;
  }

  const pathname = req.url?.split('?')[0] ?? '/';

  if (pathname.startsWith('/api/')) {
    const response = await serverApi(pathname);

    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(await response.text());

    return;
  }

  const ssrContext: SsrContext = {};
  const dataCache = createServerDataCache();

  const { prelude } = await prerenderToNodeStream(
    <DataCacheContext.Provider value={{ api: serverApi, dataCache }}>
      <Router ssrPath={req.url} ssrContext={ssrContext}>
        <App />
      </Router>
    </DataCacheContext.Provider>,
  );

  const html = await text(prelude);
  await dataCache.waitForPendingRequests();

  const document = renderDocument(html, getManifest(), dataCache.getCacheSnapshot());

  res.writeHead(ssrContext.statusCode ?? 200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(document);
}
