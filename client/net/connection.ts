import {
  CLOSED_BECAUSE,
  type ServerMessage,
  type StepsMessage,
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

/** Joins the world, and joins it again whenever the connection is lost. Returns how to send a message. */
export function joinWorld({ onMessage, onState }: ConnectionEvents) {
  let socket: WebSocket | undefined;
  let retryMs = FIRST_RETRY_MS;

  const join = () => {
    const current = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/world`);
    socket = current;
    let silence = setTimeout(() => end(), MOST_SILENT_MS);
    let ended = false;
    /** The browser may take minutes to notice by itself, so this doesn't wait for it. */
    const end = (code?: number) => {
      if (ended) return;
      ended = true;
      clearTimeout(silence);
      current.close();
      log('connection closed', code ?? 'after a silence');
      if (code === CLOSED_BECAUSE.playingElsewhere) onState('elsewhere');
      else if (code === CLOSED_BECAUSE.signedOut) onState('signed out');
      else {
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
      retryMs = FIRST_RETRY_MS;
      onState('playing');
    });
    current.addEventListener('close', ({ code }) => end(code));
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

  return (message: StepsMessage) => {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
  };
}
