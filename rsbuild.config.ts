import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';

const isDev = process.env.NODE_ENV === 'development';

export default defineConfig({
  plugins: [pluginReact()],

  server: {
    port: 3333,
    strictPort: true,
    htmlFallback: false,
  },

  dev: {
    lazyCompilation: false,
    watchFiles: { paths: 'src/server', type: 'reload-page' },
  },

  output: {
    minify: false,
    module: true,
  },

  environments: {
    client: {
      tools: { htmlPlugin: false },
      source: { entry: { index: './src/client/index' } },
      output: {
        target: 'web',
        manifest: {
          filename: isDev ? 'manifest.dev.json' : 'manifest.json',
        },
        distPath: { root: 'dist/client' },
      },
    },

    server: {
      source: { entry: { index: './src/server/index.tsx' } },
      output: {
        target: 'node',
        // loadBundle can run CommonJS without Node's experimental VM modules.
        module: !isDev,
        distPath: { root: 'dist/server', js: '' },
        filename: { js: '[name].js' },
      },
    },
  },
});
