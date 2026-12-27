import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';

// utils
import { requestHandler, serveStatic } from '../dist/server/index.js';

const manifest = JSON.parse(await readFile('dist/client/manifest.json', 'utf8'));
const getManifest = () => manifest;

const server = createServer(async (req, res) => {
  try {
    const pathname = req.url.split('?')[0];

    if (req.method === 'GET' && pathname.startsWith('/static/')) {
      const served = await serveStatic(pathname, res);

      if (served) return;
    }

    await requestHandler(req, res, { getManifest });
  } catch (error) {
    console.error(error);

    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Internal Server Error');
  }
});

server.listen(3333, () => {
  console.log('Server is running on http://localhost:3333');
});
