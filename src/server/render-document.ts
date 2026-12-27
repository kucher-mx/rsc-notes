// types
import type { ManifestData } from '@rsbuild/core';
import type { DataCacheSnapshot } from '../shared/data-cache/data-cache';

export function renderDocument(html: string, manifest: ManifestData, snapshot: DataCacheSnapshot) {
  const state = JSON.stringify(snapshot).replaceAll('<', '\\u003c');
  const initial = manifest.entries.index?.initial;

  if (!initial?.js?.length) {
    throw new Error('Missing initial scripts for the client entry "index"');
  }

  const styles = (initial.css ?? [])
    .map(href => `<link rel="stylesheet" href="${href}">`)
    .join('\n');

  const scripts = initial.js.map(src => `<script type="module" src="${src}"></script>`).join('\n');

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Notes</title>
    ${styles}
  </head>

  <body>
    <div id="root">${html}</div>

    <script>window.__INITIAL_STATE__ = ${state};</script>
    ${scripts}
  </body>
</html>`;
}
