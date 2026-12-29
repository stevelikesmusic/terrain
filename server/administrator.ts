import { createHash, randomBytes } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { encode } from 'uqr';
import { timeLimits } from './app.ts';
import { newComplaints } from './complaints.ts';
import { SavesProblem } from './database.ts';
import { deletePlayer } from './deletion.ts';
import { readJson, readPage, setUsualHeaders } from './pages.ts';
import type { Saves } from './saves.ts';
import type { SignIn } from './sign-in.ts';

export interface AdministratorOptions {
  saves: Saves;
  signIn: SignIn;
  /** Milliseconds, such as Date.now. */
  now: () => number;
  /** Where players open the game. */
  gameAddress: string;
  slowestRequestSeconds: number;
}

export interface Administrator {
  server: Server;
  /** Makes a link that lets one browser in as the administrator, and returns its secret. Earlier links stop working. */
  makeLink(): string;
}

const MINUTE = 60_000;
const LINK_LASTS = 10 * MINUTE;
const MOST_IDLE = 15 * MINUTE;
const LONGEST_VISIT = 4 * 60 * MINUTE;
const MOST_REQUEST_BYTES = 1024;
const MOST_LABEL_LETTERS = 40;

type Asked = Record<string, string>;
interface Action {
  /** What must be in the request, each as text. */
  needs: readonly string[];
  does: (asked: Asked) => unknown;
}

const FAILED =
  'That failed, and nothing was changed. The window where the server runs says why. Try again later.';

const page = readPage('administrator-page.html');

/**
 * The administrator's page. It has a port of its own that is only ever for this computer, so nothing that passes the
 * game on to others can pass this on by accident.
 *
 * The page keeps its secret in storage that only this address and port can read, and sends it in a header. A cookie
 * would go to every other program that serves pages on this computer.
 */
export function createAdministrator(options: AdministratorOptions): Administrator {
  const { signIn, now } = options;
  // Known only by their hashes and never written down, so stopping the server signs the administrator out.
  let link: { hash: string; ends: number } | undefined;
  let visit: { hash: string; began: number; lastBusy: number } | undefined;

  const enter = (secret: unknown) => {
    if (typeof secret !== 'string' || !link || hash(secret) !== link.hash) return undefined;
    const { ends } = link;
    link = undefined;
    if (now() > ends) return undefined;
    const own = newSecret();
    visit = { hash: hash(own), began: now(), lastBusy: now() };
    return own;
  };
  const isSignedIn = ({ headers }: IncomingMessage) => {
    const [, secret = ''] = /^Bearer (.+)$/.exec(headers.authorization ?? '') ?? [];
    if (!visit || hash(secret) !== visit.hash) return false;
    if (now() - visit.lastBusy <= MOST_IDLE && now() - visit.began <= LONGEST_VISIT) return true;
    visit = undefined;
    return false;
  };

  const complain = newComplaints("The administrator's page asked for something that failed:");
  const actions: Record<string, Action> = {
    ...actionsFor(options),
    leave: {
      needs: [],
      does: () => {
        visit = undefined;
        return {};
      },
    },
  };

  const server = createServer(
    timeLimits(options.slowestRequestSeconds * 1000),
    async (request, response) => {
      setUsualHeaders(response, page.rules);
      if (request.method !== 'POST') {
        response.setHeader('content-type', 'text/html; charset=utf-8');
        response.end(page.html);
        return;
      }
      const name = request.url?.slice(1) ?? '';
      const isOurs = isFromOurPage(request, server);
      if (!isOurs || (name !== 'enter' && !isSignedIn(request))) {
        refuse(response, 401);
        return;
      }
      const asked = await readJson(request, MOST_REQUEST_BYTES);
      // The rest of the request may have taken a while, and the administrator may have left since.
      if (name !== 'enter' && !isSignedIn(request)) {
        refuse(response, 401);
        return;
      }
      if (name === 'enter') {
        const secret = enter(asked?.link);
        if (secret) sendJson(response, { secret });
        else refuse(response, 401);
        return;
      }
      const action = Object.hasOwn(actions, name) ? actions[name] : undefined;
      if (!action || !asked || action.needs.some((need) => typeof asked[need] !== 'string')) {
        refuse(response, 400);
        return;
      }
      // The page asks for the list by itself every few seconds, so that says nothing about anyone being there.
      if (visit && name !== 'list') visit.lastBusy = now();
      let answer: unknown;
      try {
        answer = action.does(asked as Asked);
      } catch (error) {
        const isExplained = error instanceof SavesProblem;
        if (!isExplained || error.cause) complain(error);
        answer = { problem: isExplained ? error.message : FAILED };
      }
      sendJson(response, answer);
    },
  );

  return {
    server,
    makeLink() {
      const secret = newSecret();
      link = { hash: hash(secret), ends: now() + LINK_LASTS };
      return secret;
    },
  };

  function actionsFor({ saves, gameAddress }: AdministratorOptions): Record<string, Action> {
    const existing = (player = '') => {
      if (!signIn.isKnown(player)) throw new SavesProblem('This player does not exist any more.');
      return player;
    };
    const changePlayer = (change: (player: string) => void): Action => ({
      needs: ['player'],
      does: ({ player }) => {
        change(existing(player));
        return {};
      },
    });
    const changeDevice = (change: (device: string) => void): Action => ({
      needs: ['device'],
      does: ({ device = '' }) => {
        change(device);
        return {};
      },
    });
    return {
      list: {
        needs: [],
        does: () => {
          const devices = signIn.devices();
          return {
            players: saves.players().map(({ id, nickname }) => ({
              id,
              nickname,
              paused: signIn.isPaused(id),
              devices: devices
                .filter((device) => device.player === id)
                .map(({ player, added, lastUsed, ...device }) => ({
                  ...device,
                  added: added.getTime(),
                  lastUsed: lastUsed.getTime(),
                })),
            })),
          };
        },
      },
      add: {
        needs: ['nickname'],
        does: ({ nickname = '' }) => ({ player: saves.addPlayer(nickname) }),
      },
      link: {
        needs: ['player', 'label'],
        does: ({ player, label = '' }) => {
          const called = label.trim().slice(0, MOST_LABEL_LETTERS);
          const secret = signIn.makeLink(existing(player), called, new Date(now()));
          const address = `${gameAddress}/sign-in#${secret}`;
          return { link: address, code: qrCode(address) };
        },
      },
      pause: changePlayer(signIn.pause),
      resume: changePlayer(signIn.resume),
      remove: changeDevice(signIn.remove),
      seen: changeDevice(signIn.markSeen),
      delete: {
        needs: ['player'],
        does: ({ player, nickname }) => {
          if (saves.nicknameOf(existing(player)) !== nickname?.trim())
            throw new SavesProblem('That is not the nickname of this player. Nothing was deleted.');
          return deletePlayer({ saves, signIn }, player ?? '');
        },
      },
    };
  }
}

/** Only this exact address counts: no other name, and no other program on this computer. */
function isFromOurPage({ headers }: IncomingMessage, server: Server): boolean {
  const { port } = server.address() as AddressInfo;
  const address = `127.0.0.1:${port}`;
  return headers.host === address && headers.origin === `http://${address}`;
}

/** The squares of a QR code, row by row, with 1 for dark. */
const qrCode = (text: string): string[] =>
  encode(text).data.map((row) => row.map((dark) => (dark ? '1' : '0')).join(''));

function sendJson(response: ServerResponse, content: unknown) {
  response.setHeader('content-type', 'application/json');
  response.end(JSON.stringify(content));
}

function refuse(response: ServerResponse, status: 400 | 401) {
  response.statusCode = status;
  // Whatever else is still being sent is not waited for.
  response.setHeader('connection', 'close');
  response.end();
}

const newSecret = () => randomBytes(32).toString('base64url');
const hash = (secret: string) => createHash('sha256').update(secret).digest('base64url');
