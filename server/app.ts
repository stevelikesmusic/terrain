import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, resolve, sep } from 'node:path';
import { type SkyLengths, skyAt } from '@terrain/shared/world/sky.ts';
import { newComplaints } from './complaints.ts';
import type { Gate } from './gate.ts';
import { isOurName } from './our-name.ts';
import type { Saves } from './saves.ts';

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
  gate: Gate;
  saves: Pick<Saves, 'nicknameOf'>;
}

interface Route {
  /** Who may use it. There is no choice that lets strangers in. */
  for: 'player';
  answer: (world: { elapsedSeconds: number; lengths: SkyLengths }) => unknown;
}

export const ROUTES: Record<string, Route> = {
  '/sky': {
    for: 'player',
    answer: ({ elapsedSeconds, lengths }) => skyAt(elapsedSeconds, lengths),
  },
};

const SIGN_IN = '/sign-in';
/** A request to use a link is far shorter than this. */
const MOST_SIGN_IN_BYTES = 1024;

const signInPage = readFileSync(new URL('sign-in-page.html', import.meta.url), 'utf8');
const hashOf = (tag: string) => {
  const [, content = ''] = new RegExp(`<${tag}>(.*?)</${tag}>`, 's').exec(signInPage) ?? [];
  return `'sha256-${createHash('sha256').update(content).digest('base64')}'`;
};
const NOBODY_ELSES = "base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const SIGN_IN_RULES = `default-src 'none'; script-src ${hashOf('script')}; style-src ${hashOf('style')}; connect-src 'self'; ${NOBODY_ELSES}`;
const GAME_RULES = `default-src 'self'; img-src 'self' data: blob:; ${NOBODY_ELSES}`;

export function createApp({ clientFolder, lengths, now, gate, saves }: AppOptions): Server {
  const root = resolve(clientFolder);
  const startedAt = now();
  const complain = newComplaints('A request failed. The game goes on:');

  return createServer((request, response) => {
    answer(request, response).catch((error) => {
      // Such as a full disk. One request must never end the game for everyone.
      complain(error);
      if (response.headersSent) response.destroy();
      else send(response, 500, 'That did not work just now. Try again later.');
    });
  });

  async function answer(request: IncomingMessage, response: ServerResponse) {
    response.setHeader('content-security-policy', GAME_RULES);
    response.setHeader('cache-control', 'no-store');
    response.setHeader('referrer-policy', 'no-referrer');
    response.setHeader('x-content-type-options', 'nosniff');
    if (!isOurName(request.headers.host)) {
      send(response, 403, 'Forbidden');
      return;
    }

    // The gate. The only thing a stranger can do is use a link. Whatever else they ask for, they get the page for that.
    if (request.method === 'POST' && request.url === SIGN_IN) {
      await useLink(request, response);
      return;
    }
    if (!gate.deviceOf(request)) {
      showSignIn(response, 401);
      return;
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      send(response, 405, 'Not allowed');
      return;
    }
    const path = pathOf(request.url);
    if (path === SIGN_IN) {
      showSignIn(response, 200);
      return;
    }
    const route = path && Object.hasOwn(ROUTES, path) ? ROUTES[path] : undefined;
    if (route) {
      const world = { elapsedSeconds: (now() - startedAt) / 1000, lengths };
      sendJson(response, route.answer(world));
      return;
    }
    const file = path && (await readInside(root, path === '/' ? 'index.html' : path));
    if (!file) {
      send(response, 404, 'Not found');
      return;
    }
    const cookie = path === '/' && gate.renewedCookie(request);
    if (cookie) response.setHeader('set-cookie', cookie);
    response.setHeader('content-type', file.contentType);
    response.end(file.content);
  }

  async function useLink(request: IncomingMessage, response: ServerResponse) {
    const link = gate.isFromOurPage(request) && (await readLink(request));
    const device = link && gate.useLink(request, link);
    if (!device) {
      showSignIn(response, 401);
      return;
    }
    response.setHeader('set-cookie', device.cookie);
    sendJson(response, { nickname: saves.nicknameOf(device.player) });
  }
}

function showSignIn(response: ServerResponse, status: 200 | 401) {
  response.setHeader('content-security-policy', SIGN_IN_RULES);
  response.setHeader('content-type', 'text/html; charset=utf-8');
  // Whatever else a stranger is still sending is not waited for.
  if (status === 401) response.setHeader('connection', 'close');
  send(response, status, signInPage);
}

function sendJson(response: ServerResponse, content: unknown) {
  response.setHeader('content-type', 'application/json');
  response.end(JSON.stringify(content));
}

function send(response: ServerResponse, status: number, text: string) {
  response.statusCode = status;
  response.end(text);
}

/** The secret of the link in a request, or undefined when it holds anything else. */
async function readLink(request: IncomingMessage): Promise<string | undefined> {
  const chunks: Buffer[] = [];
  let bytes = 0;
  try {
    for await (const chunk of request) {
      bytes += chunk.length;
      if (bytes > MOST_SIGN_IN_BYTES) return undefined;
      chunks.push(chunk);
    }
    const link = JSON.parse(Buffer.concat(chunks).toString())?.link;
    return typeof link === 'string' ? link : undefined;
  } catch {
    // It was not JSON, or whoever sent it hung up.
    return undefined;
  }
}

/** Starts the server for this computer only, until it can limit connections. Returns its address. */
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
