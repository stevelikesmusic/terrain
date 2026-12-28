import { randomUUID } from 'node:crypto';
import type { IncomingMessage, Server } from 'node:http';
import type { Place } from '@terrain/shared/movement/walk.ts';
import {
  MOST_MESSAGE_BYTES,
  readDeviceMessage,
  type ServerMessage,
} from '@terrain/shared/protocol/messages.ts';
import { type WebSocket, WebSocketServer } from 'ws';
import type { Gate } from './gate.ts';
import { isOurName } from './our-name.ts';
import type { Saves } from './saves.ts';
import type { SignIn } from './sign-in.ts';
import { World, type WorldSettings } from './world.ts';

export interface SocketOptions extends WorldSettings {
  /** A device that has not answered for this long is taken out of the world. */
  silentAfterSeconds: number;
  saveEverySeconds: number;
  saves: Saves;
  signIn: SignIn;
  gate: Gate;
}

interface Device {
  id: number;
  /** Sent with the last check, and undefined once it has come back. Only a device that reads can send it back. */
  unanswered?: string | undefined;
}

/** After a longer stop than this, such as a laptop asleep, the world carries on from where it was. */
const MOST_SECONDS_TO_CATCH_UP = 1;
/** Until there is sign-in, everyone on this computer is the same player to the saved game. */
const ONLY_PLAYER = 'only-player';
/** A device that is told to leave and does not is cut off after this long. */
const MOST_GOODBYE_MS = 1000;
/** Told to a device whose player went on playing on another. */
export const PLAYING_ELSEWHERE = 4001;
/** Told to a device that may no longer play. */
export const SIGNED_OUT = 4003;
/** The standard code for closing on a message that breaks the rules. */
const BROKE_THE_RULES = 1008;

/**
 * Opens the world to devices at /world, and keeps it moving and saved until the server closes.
 * Returns a function that saves everyone now.
 */
export function openWorld(server: Server, options: SocketOptions): () => void {
  const { saves } = options;
  const world = new World(options);
  const sockets = new WebSocketServer({
    noServer: true,
    maxPayload: MOST_MESSAGE_BYTES,
  });
  const devices = new Map<WebSocket, Device>();
  const send = (socket: WebSocket, message: ServerMessage) => socket.send(JSON.stringify(message));

  let failing = false;
  const save = (ids: Iterable<number>) => {
    const places = new Map<string, Place>();
    for (const id of ids) {
      const place = world.placeOf(id);
      if (place) places.set(ONLY_PLAYER, place);
    }
    if (places.size === 0) return;
    try {
      saves.savePlaces(places);
      failing = false;
    } catch (error) {
      // A full disk should not end everyone's game. The next save tries again.
      if (failing) return;
      failing = true;
      console.error('Saving failed. The game goes on, but new progress is not safe:', error);
    }
  };
  const saveAll = () => save([...devices.values()].map(({ id }) => id));

  server.on('upgrade', (request, connection, head) => {
    // Without this, one visitor hanging up at the wrong moment would stop the whole server.
    connection.on('error', () => connection.destroy());
    if (request.url !== '/world' || !isFromOurPage(request)) {
      connection.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      return;
    }
    sockets.handleUpgrade(request, connection, head, (socket) => {
      const welcome = world.join(saves.placeOf(ONLY_PLAYER));
      const device: Device = { id: welcome.you };
      devices.set(socket, device);
      send(socket, welcome);
      const takeOut = () => {
        devices.delete(socket);
        save([device.id]);
        world.leave(device.id);
      };
      socket.on('message', (data) => {
        // A device that was sent away can go on talking until it is cut off. Nobody listens.
        if (!devices.has(socket)) return;
        const message = readDeviceMessage(String(data));
        if (message) {
          world.receive(device.id, message);
          return;
        }
        takeOut();
        socket.close(BROKE_THE_RULES);
        setTimeout(() => socket.terminate(), MOST_GOODBYE_MS);
      });
      socket.on('pong', (data) => {
        if (String(data) === device.unanswered) device.unanswered = undefined;
      });
      // A message that is too big arrives as an error. The connection is closed for us right after.
      socket.on('error', () => socket.terminate());
      socket.on('close', takeOut);
    });
  });

  const moving = everyTick(options.ticksPerSecond, () => {
    world.tick();
    for (const [socket, { id }] of devices) send(socket, world.seenBy(id));
  });
  const listening = setInterval(() => {
    for (const [socket, device] of devices) {
      if (device.unanswered) {
        socket.terminate();
        continue;
      }
      device.unanswered = randomUUID();
      socket.ping(device.unanswered);
    }
  }, options.silentAfterSeconds * 1000);
  const saving = setInterval(saveAll, options.saveEverySeconds * 1000);
  server.on('close', () => {
    clearInterval(saving);
    // Devices report that they have gone only after this, when the saved game may be closed already.
    saveAll();
    for (const { id } of devices.values()) world.leave(id);
    clearInterval(moving);
    clearInterval(listening);
  });
  return saveAll;
}

/** Any website open in a player's browser can try to connect here. Only our own page may. */
function isFromOurPage({ headers }: IncomingMessage): boolean {
  return isOurName(headers.host) && URL.parse(headers.origin ?? '')?.host === headers.host;
}

/** Timers run late when the computer is busy, so this counts the ticks that are due instead of trusting them. */
function everyTick(ticksPerSecond: number, tick: () => void) {
  let from = performance.now();
  return setInterval(() => {
    const now = performance.now();
    from = Math.max(from, now - MOST_SECONDS_TO_CATCH_UP * 1000);
    for (; now - from >= 1000 / ticksPerSecond; from += 1000 / ticksPerSecond) tick();
  }, 500 / ticksPerSecond);
}
