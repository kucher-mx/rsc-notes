import { createRsbuild, loadConfig } from '@rsbuild/core';
import { createServer } from 'node:http';

const { content } = await loadConfig();

const rsbuild = await createRsbuild({ rsbuildConfig: content });
const devServer = await rsbuild.createDevServer();

const { client, server } = devServer.environments;
const getManifest = () => client.context.manifest;

const httpServer = createServer((req, res) => {
  devServer.middlewares(req, res, async error => {
    try {
      if (error) throw error;

      // Wait for the current client compilation before reading its manifest.
      await client.getStats();

      const { requestHandler } = await server.loadBundle('index');

      await requestHandler(req, res, { getManifest });
    } catch (error) {
      console.error(error);

      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Internal Server Error');
    }
  });
});

devServer.connectWebSocket({ server: httpServer });

httpServer.listen(devServer.port, () => {
  devServer.afterListen();
});
