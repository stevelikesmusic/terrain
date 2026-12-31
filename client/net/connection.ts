import {
  CLOSED_BECAUSE,
  type DeviceMessage,
  type ServerMessage,
} from '@terrain/shared/protocol/messages.ts';
import { log } from '../log.ts';

export type ConnectionState =
  | 'playing'
  /** It keeps trying by itself. */
  | 'lost'
  /** The world is full. It keeps trying by itself. */
  | 'full'
  /** The player went on on another device. */
  | 'elsewhere'
  | 'signed out';

interface ConnectionEvents {
  onMessage(message: ServerMessage): void;
  onState(state: ConnectionState): void;
}

const FIRST_RETRY_MS = 500;
const LAST_RETRY_MS = 5000;
/** The server speaks many times a second, so a longer silence means that the connection is gone. */
const MOST_SILENT_MS = 4000;

/** Tells the server which page this is, so that only one that somebody opened takes the game from other devices. */
export interface Ticket {
  /** What the page calls itself. */
  page: string;
  /** When somebody opened it, by this device's clock. */
  openedAt: number;
  /** What the server gave it for being opened, once that has arrived. */
  turn: string | null;
}

/**
 * Joins the world, and joins it again whenever the connection is lost. `before` is only for a page that opened itself
 * again: the ticket it had then. Without one, the player goes on here instead of on any other device.
 */
export function joinWorld({ onMessage, onState }: ConnectionEvents, before?: Ticket) {
  const ticket: Ticket = before ?? { page: randomName(), openedAt: Date.now(), turn: null };
  let isAgain = before !== undefined;
  let socket: WebSocket | undefined;
  let retryMs = FIRST_RETRY_MS;

  const join = () => {
    const asked = new URLSearchParams({ page: ticket.page });
    if (isAgain) asked.set('again', String(openedMsAgo(ticket)));
    if (isAgain && ticket.turn !== null) asked.set('turn', ticket.turn);
    isAgain = true;
    const current = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/world?${asked}`);
    socket = current;
    let silence = setTimeout(() => end(), MOST_SILENT_MS);
    let ended = false;
    /** The browser may take minutes to notice by itself, so this doesn't wait for it. */
    const end = (code?: number, reason = '') => {
      if (ended) return;
      ended = true;
      clearTimeout(silence);
      current.close();
      log('connection closed', code ?? 'after a silence');
      if (code === CLOSED_BECAUSE.playingElsewhere) onState('elsewhere');
      else if (code === CLOSED_BECAUSE.signedOut) onState('signed out');
      else {
        if (code === CLOSED_BECAUSE.worldFull) ticket.turn = reason;
        onState(code === CLOSED_BECAUSE.worldFull ? 'full' : 'lost');
        setTimeout(again, retryMs);
        retryMs = Math.min(LAST_RETRY_MS, retryMs * 2);
      }
    };
    current.addEventListener('message', ({ data }) => {
      if (ended) return;
      clearTimeout(silence);
      silence = setTimeout(() => end(), MOST_SILENT_MS);
      const message: ServerMessage = JSON.parse(data);
      onMessage(message);
      if (message.type !== 'welcome') return;
      log('joined the world');
      ticket.turn = String(message.turn);
      retryMs = FIRST_RETRY_MS;
      onState('playing');
    });
    current.addEventListener('close', ({ code, reason }) => end(code, reason));
  };
  /** A browser does not say why a connection was refused, so this asks first. */
  const again = async () => {
    const status = await fetch('/sky', { signal: AbortSignal.timeout(MOST_SILENT_MS) }).then(
      (answer) => answer.status,
      () => undefined,
    );
    if (status === 401) onState('signed out');
    else join();
  };
  join();

  return {
    send(message: DeviceMessage) {
      if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
    },
    ticket,
  };
}

/**
 * Only a length of time, so it doesn't matter which time this device thinks it is. One clock may stand still while the
 * device sleeps, and the other may be put back. The longer time is the safe one: a page that seems too new could take
 * the game over.
 */
const openedMsAgo = ({ openedAt }: Ticket) =>
  Math.round(Math.max(performance.now(), Date.now() - openedAt));

/** Different for every page. `randomUUID` is missing on a home network without https. */
const randomName = () => crypto.getRandomValues(new Uint32Array(3)).join('-');
