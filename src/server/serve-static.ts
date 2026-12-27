import { readFile, realpath } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';

// types
import type { ServerResponse } from 'node:http';

const staticDir = resolve('dist/client/static');

const contentTypes: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
};

export async function serveStatic(pathname: string, res: ServerResponse) {
  const file = resolve(staticDir, pathname.slice('/static/'.length));
  const contentType = contentTypes[extname(file)];

  if (!contentType || !file.startsWith(staticDir + sep)) return false;

  try {
    const path = await realpath(file);

    if (!path.startsWith(staticDir + sep)) return false;

    const content = await readFile(path);

    res.writeHead(200, { 'Content-Type': contentType });
    res.end(content);

    return true;
  } catch (error) {
    if (error instanceof Error && 'code' in error) {
      if (error.code === 'ENOENT' || error.code === 'ENOTDIR' || error.code === 'EISDIR') {
        return false;
      }
    }

    throw error;
  }
}
