import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, resolve, sep } from 'node:path';
import { type AllowanceTuning, isAllowed } from '@terrain/shared/biology/allowance.ts';
import { MOST_SAVED_CHARACTERS } from '@terrain/shared/design/limits.ts';
import { parseDesign, saveDesign } from '@terrain/shared/design/save.ts';
import type { CreatureAnswer } from '@terrain/shared/protocol/messages.ts';
import { type SkyLengths, skyAt } from '@terrain/shared/world/sky.ts';
import { newComplaints } from './complaints.ts';
import type { Connections } from './connections.ts';
import type { Gate } from './gate.ts';
import { NOBODY_ELSES, readJson, readPage, setUsualHeaders } from './pages.ts';
import type { Saves } from './saves.ts';
import { WrongLinks } from './wrong-links.ts';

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
  saves: Pick<Saves, 'nicknameOf' | 'creatureOf' | 'saveCreature'>;
  connections: Connections;
  limits: RequestLimits;
  /** What decides which new creatures are allowed. */
  allowance: AllowanceTuning;
}

interface RequestLimits {
  slowestRequestSeconds: number;
  wrongLinksEach: number;
  wrongLinksInAll: number;
}

interface Route {
  /** Who may use it. There is no choice that lets strangers in. */
  for: 'player';
  answer: (asked: {
    elapsedSeconds: number;
    lengths: SkyLengths;
    player: string;
    saves: Pick<Saves, 'creatureOf'>;
    allowance: AllowanceTuning;
  }) => unknown;
}

const CREATURE = '/creature';

export const ROUTES: Record<string, Route> = {
  '/sky': {
    for: 'player',
    answer: ({ elapsedSeconds, lengths }) => skyAt(elapsedSeconds, lengths),
  },
  [CREATURE]: {
    for: 'player',
    answer: ({ player, saves, allowance: { body, growth, organs } }): CreatureAnswer => ({
      whose: createHash('sha256').update(player).digest('base64url'),
      saved: saves.creatureOf(player) ?? null,
      allowance: { body, growth, organs },
    }),
  },
};

/** The game's pages, by address. */
const PAGES: Record<string, string> = { '/': 'index.html', '/create': 'create.html' };

const SIGN_IN = '/sign-in';
/** A request to use a link is far shorter than this. */
const MOST_SIGN_IN_BYTES = 1024;

const signInPage = readPage('sign-in-page.html');
const GAME_RULES = `default-src 'self'; img-src 'self' data: blob:; ${NOBODY_ELSES}`;

export function createApp({
  clientFolder,
  lengths,
  now,
  gate,
  saves,
  connections,
  limits,
  allowance,
}: AppOptions): Server {
  const root = resolve(clientFolder);
  const startedAt = now();
  const wrongLinks = new WrongLinks(limits);
  const slowest = limits.slowestRequestSeconds * 1000;
  const complain = newComplaints('A request failed. The game goes on:');

  const server = createServer(timeLimits(slowest), (request, response) => {
    answer(request, response).catch((error) => {
      // Such as a full disk. One request must never end the game for everyone.
      complain(error);
      if (response.headersSent) response.destroy();
      else send(response, 500, 'That did not work just now. Try again later.');
    });
  });
  // Someone who takes nothing in for this long is cut off, even in the middle of an answer.
  server.setTimeout(slowest);
  connections.watch(server);
  return server;

  async function answer(request: IncomingMessage, response: ServerResponse) {
    setUsualHeaders(response, GAME_RULES);
    if (!gate.isForUs(request)) {
      send(response, 403, 'Forbidden');
      return;
    }

    // The gate. The only thing a stranger can do is use a link. Whatever else they ask for, they get the page for that.
    if (request.method === 'POST' && request.url === SIGN_IN) {
      await useLink(request, response);
      return;
    }
    const device = gate.deviceOf(request);
    if (!device) {
      showSignIn(response, 401);
      return;
    }

    if (request.method === 'PUT' && request.url === CREATURE) {
      await saveCreature(request, response, device.player);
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
      const elapsedSeconds = (now() - startedAt) / 1000;
      const { player } = device;
      sendJson(response, route.answer({ elapsedSeconds, lengths, player, saves, allowance }));
      return;
    }
    const page = path && Object.hasOwn(PAGES, path) ? PAGES[path] : undefined;
    const file = path && (await readInside(root, page ?? path));
    if (!file) {
      send(response, 404, 'Not found');
      return;
    }
    const cookie = path === '/' && gate.renewedCookie(request);
    if (cookie) response.setHeader('set-cookie', cookie);
    response.setHeader('content-type', file.contentType);
    response.end(file.content);
  }

  /** A browser can send anything, so whatever it says is checked here again. */
  async function saveCreature(request: IncomingMessage, response: ServerResponse, player: string) {
    if (!gate.isFromOurPage(request)) {
      send(response, 403, 'Forbidden');
      return;
    }
    const read = parseDesign(await readJson(request, MOST_SAVED_CHARACTERS));
    // It may have been paused or removed while that arrived. From here on, nothing waits.
    if (gate.deviceOf(request)?.player !== player) {
      showSignIn(response, 401);
      return;
    }
    // One that is saved already stays allowed, even when the numbers have changed since.
    const isSame = (saved = saves.creatureOf(player)) =>
      read.ok && saved && saveDesign(saved) === saveDesign(read.design);
    if (!read.ok || !(isAllowed(read.design, allowance) || isSame())) {
      send(response, 422, 'Not a creature that can be made here');
      return;
    }
    // Nobody is there any more when the player was deleted while this arrived.
    if (saves.saveCreature(player, read.design)) sendJson(response, {});
    else showSignIn(response, 401);
  }

  async function useLink(request: IncomingMessage, response: ServerResponse) {
    const link = gate.isFromOurPage(request) && (await readJson(request, MOST_SIGN_IN_BYTES))?.link;
    const device = typeof link === 'string' && gate.useLink(request, link);
    if (!device) {
      // Only links that do not work are limited, so that nobody can use up the tries of someone with a real one.
      if (link && wrongLinks.isOneTooMany(request.socket.remoteAddress ?? '', now())) {
        response.setHeader('connection', 'close');
        send(response, 429, 'Too many links that do not work. Try again later.');
        return;
      }
      showSignIn(response, 401);
      return;
    }
    response.setHeader('set-cookie', device.cookie);
    sendJson(response, { nickname: saves.nicknameOf(device.player) });
  }
}

function showSignIn(response: ServerResponse, status: 200 | 401) {
  response.setHeader('content-security-policy', signInPage.rules);
  response.setHeader('content-type', 'text/html; charset=utf-8');
  // Whatever else a stranger is still sending is not waited for.
  if (status === 401) response.setHeader('connection', 'close');
  send(response, status, signInPage.html);
}

function sendJson(response: ServerResponse, content: unknown) {
  response.setHeader('content-type', 'application/json');
  response.end(JSON.stringify(content));
}

function send(response: ServerResponse, status: number, text: string) {
  response.statusCode = status;
  response.end(text);
}

/** Cuts off requests that take longer than this to arrive. By itself, Node looks only twice a minute. */
export const timeLimits = (slowestMs: number) => ({
  headersTimeout: slowestMs,
  requestTimeout: slowestMs,
  connectionsCheckingInterval: 500,
});

/** Starts the server for this computer only, unless it is given an address on the home network. Returns its address. */
export async function listen(app: Server, port: number, at = '127.0.0.1'): Promise<string> {
  await new Promise<void>((ready, failed) => {
    app.once('error', failed);
    app.listen(port, at, () => {
      app.off('error', failed);
      ready();
    });
  });
  return `http://${at}:${(app.address() as AddressInfo).port}`;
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
