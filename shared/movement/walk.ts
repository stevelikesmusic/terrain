import { nearestTrunk } from '../world/trunks.ts';
import map from '../world/valley.json' with { type: 'json' };
import { besideBodies, bodiesNear, entersBody, roundBodies, wayOut } from './around-bodies.ts';
import { outOfTrunk } from './around-trunks.ts';
import type { PassingRules } from './among-players.ts';
import type { Body } from './bodies-apart.ts';
import type { BodySize } from './body-size.ts';
import { inWater } from './in-water.ts';

/** Where a creature stands, in metres, and which way it faces, in radians. Heading 0 looks along +z. */
export interface Place {
  x: number;
  z: number;
  heading: number;
}

/** What the player asks for during one tick: a direction no longer than 1, and whether to run. */
export interface Push {
  x: number;
  z: number;
  run: boolean;
}

/** What water does to a body. */
export interface Swimming {
  metresPerSecond: number;
  /** Water this deep carries it. */
  draughtMetres: number;
}

export interface Pace {
  walkMetresPerSecond: number;
  runMetresPerSecond: number;
  /** Creatures stop this far short of where the ground ends. */
  stopShortOfEdgeMetres?: number;
  /** How far round its middle this body needs, for tree trunks. Without it, nothing stands in the way. */
  roomMetres?: number;
  /** A creature walking at a trunk starts to go round it this far off. */
  turnAsideMetres?: number;
  /** The ground that this body takes up, for others who go round it. Without it, only its middle counts. */
  size?: BodySize;
  /** Without it, a body goes through water as if there were none. */
  swimming?: Swimming;
  /** For players: how one who keeps pushing gets through others. Without it, nobody does. */
  passing?: PassingRules;
}

/** A tick is walked in pieces no longer than this, so that no speed carries a creature through a trunk. */
const LONGEST_PIECE = 0.1;

/**
 * One tick of movement. The server and the client both use this, so the client can predict what the server will say.
 * It goes round these bodies as it goes round a trunk.
 */
export function walk(
  from: Place,
  push: Push,
  pace: Pace,
  seconds: number,
  bodies?: readonly Body[],
): Place {
  // A push longer than 1 in one direction is cut down first, or a huge one would have no length to measure.
  const most = Math.max(1, Math.abs(push.x), Math.abs(push.z));
  const [east, south] = [push.x / most, push.z / most];
  const size = Math.hypot(east, south);
  if (size === 0) return from;
  const distance = (speedAt(from, push.run, pace) * seconds) / Math.max(1, size);
  const length = distance * size;
  const straight = { x: east / size, z: south / size };
  const pieces = pace.roomMetres === undefined ? 1 : Math.ceil(length / LONGEST_PIECE);
  const { roomMetres: room = 0, turnAsideMetres = LONGEST_PIECE } = pace;
  const near = bodies ? bodiesNear(from, bodies, room, length + turnAsideMetres) : [];
  let place = from;
  for (let i = 0; i < pieces; i++) {
    const trunk = trunkBy(place, pace);
    const way = roundBodies(place, straight, near, trunk, { room, turnAsideMetres });
    const at = place;
    const stepTo = ({ x, z }: { x: number; z: number }) => {
      const next = {
        x: at.x + (x * length) / pieces,
        z: at.z + (z * length) / pieces,
        heading: Math.atan2(x, z),
      };
      return inside(besideBodies(at, next, near, room, limitOf(pace)), pace);
    };
    const free = stepTo(way);
    const moved = (Math.hypot(free.x - at.x, free.z - at.z) * pieces) / length;
    // Something behind it, such as a trunk, may hold it in a body that has walked into it. Then it gets less than half as
    // far as it would, or only deeper in.
    const isStuck = Math.round(moved) === 0 || entersBody(at, free, near, room);
    const next = isStuck ? (wayOut(at, near, room, stepTo) ?? free) : free;
    // Between things that leave no way through, it waits.
    if (entersBody(at, next, near, room)) return at;
    place = next;
  }
  return place;
}

/** The deeper the water is on this body, the slower it goes, until it swims. No push is stronger in water than on land. */
function speedAt(place: Place, run: boolean, pace: Pace): number {
  const land = run ? pace.runMetresPerSecond : pace.walkMetresPerSecond;
  if (!pace.swimming) return land;
  const { metresPerSecond, draughtMetres } = pace.swimming;
  const wading = Math.min(1, inWater(place, draughtMetres).deep);
  return land + (Math.min(land, metresPerSecond) - land) * wading;
}

/** How far from the middle of the valley it may go in each direction. */
const limitOf = ({ stopShortOfEdgeMetres = 0 }: Pace) => map.half - stopShortOfEdgeMetres;

/** The trunk that could be in this body's way here. */
const trunkBy = ({ x, z }: Place, { roomMetres }: Pace) =>
  roomMetres === undefined ? undefined : nearestTrunk(x, z, roomMetres);

/**
 * The nearest place to this one that a creature may stand. Each direction is limited by itself, so that a creature
 * pushing at an edge at a slant slides along it.
 */
export function inside(place: Place, pace: Pace): Place {
  const limit = limitOf(pace);
  const held = (metres: number) => Math.max(-limit, Math.min(limit, metres));
  const within = { ...place, x: held(place.x), z: held(place.z) };
  const trunk = trunkBy(within, pace);
  return trunk ? outOfTrunk(within, trunk, limit) : within;
}
