import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import type { Duplex } from 'node:stream';
import type { Design } from '@terrain/shared/design/format.ts';
import { saveDesign } from '@terrain/shared/design/save.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import type { BodySize } from '@terrain/shared/movement/body-size.ts';
import type { Pace, Place } from '@terrain/shared/movement/walk.ts';
import {
  CLOSED_BECAUSE,
  type Friend,
  MOST_MESSAGE_BYTES,
  readDeviceMessage,
  type ServerMessage,
} from '@terrain/shared/protocol/messages.ts';
import type { SkyLengths } from '@terrain/shared/world/sky.ts';
import { type WebSocket, WebSocketServer } from 'ws';
import type { Animals } from './animals/animals.ts';
import { newComplaints } from './complaints.ts';
import type { Gate } from './gate.ts';
import type { Living, SavedFood, SavedWater } from './needs/living.ts';
import { placesToSave } from './places-to-save.ts';
import type { Saves } from './saves.ts';
import type { Device, SignIn } from './sign-in.ts';
import { Turns } from './turns.ts';
import { World, type WorldSettings } from './world.ts';

export interface SocketOptions extends Omit<WorldSettings, 'pace' | 'onLost'> {
  /** How fast a body is. */
  paceOf: (design: Design) => Pace;
  /** A device that has not answered for this long is taken out of the world. */
  silentAfterSeconds: number;
  saveEverySeconds: number;
  mostPlayers: number;
  friendsBehindSeconds: number;
  sky: SkyLengths;
  saves: Saves;
  signIn: SignIn;
  gate: Gate;
  /** Those who live here. Time only passes for them while someone plays. */
  animals?: Animals;
  /** What players' creatures need. Without it, nobody gets hungry or thirsty. */
  living?: Living;
}

interface Connection {
  /** The player's number in the world. */
  id: number;
  device: Device;
  /** The body they are in the world as, and the ground it takes up. */
  creature: Design;
  size: BodySize | undefined;
  /** Sent with the last check, and undefined once it has come back. Only a device that reads can send it back. */
  unanswered?: string | undefined;
}

/** What the saved game knows of someone who joins. */
interface Saved {
  design: Design;
  place: Place | undefined;
  water: SavedWater | undefined;
  food: SavedFood | undefined;
}

/** After a longer stop than this, such as a laptop asleep, the world carries on from where it was. */
const MOST_SECONDS_TO_CATCH_UP = 1;
/** A device that is told to leave and does not is cut off after this long. */
const MOST_GOODBYE_MS = 1000;
export const {
  playingElsewhere: PLAYING_ELSEWHERE,
  worldFull: WORLD_FULL,
  signedOut: SIGNED_OUT,
} = CLOSED_BECAUSE;
/** What a page calls itself is remembered, so it can't be long. */
const MOST_PAGE_NAME = 64;
/** The standard code for closing on a message that breaks the rules. */
const BROKE_THE_RULES = 1008;

/**
 * Opens the world to devices at /world, and keeps it moving and saved until the server closes.
 * Returns a function that saves everyone now.
 */
export function openWorld(server: Server, options: SocketOptions): () => void {
  const { saves, signIn, gate, paceOf, animals, living } = options;
  const complainOfLost = newComplaints('Someone keeps their last good place. The game goes on:');
  // Never says who, or where.
  const onLost = () => complainOfLost('a step led to a place that is not a number');
  const world = new World({
    ...options,
    onLost,
    pace: paceOf(starter),
    ...(animals && { bodiesAt: (tick) => animals.bodiesAt(tick) }),
  });
  const turns = new Turns(Date.now);
  // What was picked before a restart has not grown back for that.
  living?.restore(saves.picked());
  living?.restoreBrowsed(saves.browsed());
  const sockets = new WebSocketServer({
    noServer: true,
    maxPayload: MOST_MESSAGE_BYTES,
  });
  /** Everyone who is playing. A connection that is not in here is on its way out, and nobody listens to it. */
  const connections = new Map<WebSocket, Connection>();
  const send = (socket: WebSocket, message: ServerMessage) => socket.send(JSON.stringify(message));

  /** What these have of something, by their player, to be saved. */
  const byPlayer = <T>(playing: Iterable<Connection>, of: (id: number) => T | undefined) => {
    const found = new Map<string, T>();
    for (const { id, device } of playing) {
      const saved = of(id);
      if (saved) found.set(device.player, saved);
    }
    return found;
  };
  let failing = false;
  const save = (playing: Iterable<Connection>) => {
    const everyone = [...playing];
    const places = placesToSave(
      everyone.map(({ id, device }) => [device.player, world.placeOf(id)] as const),
      onLost,
    );
    if (places.size === 0) return;
    try {
      saves.savePlaces(places);
      saves.saveWater(byPlayer<SavedWater>(everyone, (id) => living?.saved(id)));
      saves.saveFood(byPlayer<SavedFood>(everyone, (id) => living?.savedFood(id)));
      if (living) {
        saves.savePicked(living.pickedFruit());
        saves.saveBrowsed(living.browsed());
      }
      failing = false;
    } catch (error) {
      // A full disk should not end everyone's game. The next save tries again.
      if (failing) return;
      failing = true;
      console.error('Saving failed. The game goes on, but new progress is not safe:', error);
    }
  };
  const saveAll = () => save(connections.values());
  const takeOut = (socket: WebSocket, saving = true) => {
    const connection = connections.get(socket);
    if (!connection) return;
    connections.delete(socket);
    if (saving) save([connection]);
    world.leave(connection.id);
    living?.leave(connection.id);
  };
  const sendAway = (socket: WebSocket, code: number, reason?: string) => {
    socket.close(code, reason);
    setTimeout(() => socket.terminate(), MOST_GOODBYE_MS);
  };
  /** Everyone else who is playing. */
  const othersThan = (id: number) => [...connections].filter(([, other]) => other.id !== id);
  /** What the others are told of a player when they first hear of them. */
  const asFriend = ({ id, creature, size }: Connection): Friend => ({
    ...{ id, creature },
    ...(living && { eatReach: living.eatReachOf(id) }),
    ...(size && { size }),
  });
  /** Shows everyone else what this player's creature looks like, before they hear where it is. */
  const introduce = (connection: Connection) => {
    const friend = asFriend(connection);
    for (const [socket] of othersThan(connection.id)) send(socket, { type: 'friend', ...friend });
  };
  /** Puts a player in the world, or lets this connection take over from the one they had. */
  const letIn = (socket: WebSocket, device: Device, { design, place, water, food }: Saved) => {
    const pace = paceOf(design);
    for (const [old, connection] of connections) {
      if (connection.device.player !== device.player) continue;
      connections.delete(old);
      const here = { id: connection.id, device, creature: design, size: pace.size };
      connections.set(socket, here);
      sendAway(old, PLAYING_ELSEWHERE);
      living?.join(connection.id, design);
      if (saveDesign(connection.creature) !== saveDesign(design)) introduce(here);
      return world.joinAgain(connection.id, pace);
    }
    const welcome = world.join(place, pace);
    const here = { id: welcome.you, device, creature: design, size: pace.size };
    connections.set(socket, here);
    living?.join(welcome.you, design, water, food);
    introduce(here);
    return welcome;
  };
  signIn.onRefused(() => {
    for (const [socket, { device }] of connections) {
      if (signIn.mayStay(device)) continue;
      // Someone who was deleted must not come back by being saved once more.
      takeOut(socket, signIn.isKnown(device.player));
      sendAway(socket, SIGNED_OUT);
    }
  });

  const complain = newComplaints('Someone could not join. The game goes on:');
  server.on('upgrade', (request, connection, head) => {
    // Without this, one visitor hanging up at the wrong moment would stop the whole server.
    connection.on('error', () => connection.destroy());
    let device: Device | undefined;
    const saved: Saved = { design: starter, place: undefined, water: undefined, food: undefined };
    try {
      if (gate.isFromOurPage(request)) device = gate.deviceOf(request);
      if (device) {
        saved.place = saves.placeOf(device.player);
        saved.design = saves.creatureOf(device.player) ?? starter;
        saved.water = saves.waterOf(device.player);
        saved.food = saves.foodOf(device.player);
      }
    } catch (error) {
      complain(error);
      refuse(connection, '500 Internal Server Error');
      return;
    }
    // Taken apart by hand, since `URL` throws on some of the odd things that strangers send.
    const [address, query] = (request.url ?? '').split('?');
    if (!device || address !== '/world') {
      refuse(connection, '403 Forbidden');
      return;
    }
    const { player } = device;
    const isPlaying = [...connections.values()].some((playing) => playing.device.player === player);
    const { page, turn: shown, openedMsAgo } = readTicket(query);
    const isAgain = shown !== undefined || openedMsAgo !== undefined;
    const turn = isAgain
      ? (shown ?? turns.missedBy(player, page, openedMsAgo ?? Number.NaN))
      : turns.open(player, page);
    const isOld = isAgain && !turns.mayComeBack(player, turn, page);
    sockets.handleUpgrade(request, connection, head, (socket) => {
      if (isOld) {
        socket.on('error', () => socket.terminate());
        sendAway(socket, PLAYING_ELSEWHERE);
        return;
      }
      if (!isPlaying && connections.size >= options.mostPlayers) {
        socket.on('error', () => socket.terminate());
        sendAway(socket, WORLD_FULL, String(turn));
        return;
      }
      const { friendsBehindSeconds, sky } = options;
      const welcome = letIn(socket, device, saved);
      send(socket, {
        ...{ ...welcome, turn, friendsBehindSeconds, sky, creature: saved.design },
        ...(living && {
          drinkReach: living.reachOf(welcome.you),
          drinkSeconds: living.drinkSeconds,
          eatReach: living.eatReachOf(welcome.you),
          eatSeconds: living.eatSeconds,
          mouthTop: living.mouthTopOf(welcome.you),
        }),
        ...(animals && { animals: animals.looks }),
        friends: othersThan(welcome.you).map(([, other]) => asFriend(other)),
      });
      socket.on('message', (data) => {
        const playing = connections.get(socket);
        if (!playing) return;
        const message = readDeviceMessage(String(data));
        if (message?.type === 'steps') world.receive(playing.id, message);
        if (message?.type === 'drink') living?.drink(playing.id, message.after);
        if (message?.type === 'eat') living?.eat(playing.id, message.after);
        if (message) return;
        takeOut(socket);
        sendAway(socket, BROKE_THE_RULES);
      });
      socket.on('pong', (data) => {
        const playing = connections.get(socket);
        if (playing && String(data) === playing.unanswered) playing.unanswered = undefined;
      });
      // A message that is too big arrives as an error. The connection is closed for us right after.
      socket.on('error', () => socket.terminate());
      socket.on('close', () => takeOut(socket));
    });
  });

  const moving = everyTick(options.ticksPerSecond, () => {
    world.tick();
    if (connections.size === 0) return;
    animals?.tick(1 / options.ticksPerSecond, world.numberedBodies());
    animals?.remember(world.now);
    living?.tick(1 / options.ticksPerSecond, (id) => {
      const place = world.placeOf(id);
      return place && { place, confirmed: world.confirmedOf(id) };
    });
    const doing = living && ((id: number) => living.doing(id));
    const seen = animals && { animals: animals.seen() };
    for (const [socket, { id }] of connections) {
      if (living) world.slow(id, living.paceShare(id));
      send(socket, { ...world.seenBy(id, doing), ...seen, ...living?.seen(id) });
    }
  });
  const listening = setInterval(() => {
    for (const [socket, connection] of connections) {
      if (connection.unanswered) {
        socket.terminate();
        continue;
      }
      connection.unanswered = randomUUID();
      socket.ping(connection.unanswered);
    }
  }, options.silentAfterSeconds * 1000);
  const saving = setInterval(saveAll, options.saveEverySeconds * 1000);
  server.on('close', () => {
    clearInterval(saving);
    // Devices report that they have gone only after this, when the saved game may be closed already.
    saveAll();
    connections.clear();
    clearInterval(moving);
    clearInterval(listening);
  });
  return saveAll;
}

/** What a page says about itself when it joins. It shows a turn, or how long ago it was opened, only when it joins again. */
function readTicket(query: string | undefined) {
  const asked = new URLSearchParams(query);
  const number = (name: string) => {
    const text = asked.get(name);
    return text === null ? undefined : text === '' ? Number.NaN : Number(text);
  };
  return {
    page: asked.get('page')?.slice(0, MOST_PAGE_NAME) || undefined,
    turn: number('turn'),
    openedMsAgo: number('again'),
  };
}

/** Answers a visitor who may not join, and cuts them off soon after, since they may never hang up themselves. */
function refuse(connection: Duplex, status: string) {
  connection.end(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`);
  setTimeout(() => connection.destroy(), MOST_GOODBYE_MS);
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
