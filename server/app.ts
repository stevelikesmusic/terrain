import { readFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, resolve, sep } from 'node:path';
import { type SkyLengths, skyAt } from '@terrain/shared/world/sky.ts';
import { isOurName } from './our-name.ts';

const contentTypes: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
};

interface AppOptions {
  /** The built game. Nothing outside this folder is ever served. */
  clientFolder: string;
  lengths: SkyLengths;
  /** Milliseconds, such as Date.now. */
  now: () => number;
}

export function createApp({ clientFolder, lengths, now }: AppOptions): Server {
  const root = resolve(clientFolder);
  const startedAt = now();

  return createServer(async (request, response) => {
    if (!isOurName(request.headers.host)) {
      response.statusCode = 403;
      response.end('Forbidden');
      return;
    }
    const path = pathOf(request.url);

    if (path === '/sky') {
      const sky = skyAt((now() - startedAt) / 1000, lengths);
      response.setHeader('content-type', 'application/json');
      response.end(JSON.stringify(sky));
      return;
    }

    const file = path && (await readInside(root, path === '/' ? 'index.html' : path));
    if (!file) {
      response.statusCode = 404;
      response.end('Not found');
      return;
    }
    response.setHeader('content-type', file.contentType);
    response.end(file.content);
  });
}

/** Starts the server for this computer only, because there is no sign-in yet. Returns its address. */
export async function listenLocally(app: Server, port: number): Promise<string> {
  await new Promise<void>((ready) => app.listen(port, '127.0.0.1', ready));
  return `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
}

/** The decoded path of a request, or undefined when it is malformed. */
function pathOf(url = '/'): string | undefined {
  try {
    return decodeURIComponent(new URL(url, 'http://localhost').pathname);
  } catch {
    return undefined;
  }
}

async function readInside(root: string, path: string) {
  const file = resolve(join(root, path));
  if (!file.startsWith(root + sep)) return undefined;
  try {
    const contentType = contentTypes[extname(file)] ?? 'application/octet-stream';
    return { content: await readFile(file), contentType };
  } catch {
    return undefined;
  }
}
