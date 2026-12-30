import { nearestTrunk } from '../world/trunks.ts';
import map from '../world/valley.json' with { type: 'json' };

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

export interface Pace {
  walkMetresPerSecond: number;
  runMetresPerSecond: number;
  /** Creatures stop this far short of where the ground ends. */
  stopShortOfEdgeMetres?: number;
  /** How far round its middle this body needs, for tree trunks. Without it, nothing stands in the way. */
  roomMetres?: number;
  /** A creature walking at a trunk starts to go round it this far off. */
  turnAsideMetres?: number;
}

/** A tick is walked in pieces no longer than this, so that no speed carries a creature through a trunk. */
const LONGEST_PIECE = 0.1;
/** As much of the push as has to point at a trunk for the creature to turn fully aside. */
const AT_IT = 0.3;

/** One tick of movement. The server and the client both use this, so the client can predict what the server will say. */
export function walk(from: Place, push: Push, pace: Pace, seconds: number): Place {
  // A push longer than 1 in one direction is cut down first, or a huge one would have no length to measure.
  const most = Math.max(1, Math.abs(push.x), Math.abs(push.z));
  const [east, south] = [push.x / most, push.z / most];
  const size = Math.hypot(east, south);
  if (size === 0) return from;
  const metresPerSecond = push.run ? pace.runMetresPerSecond : pace.walkMetresPerSecond;
  const distance = (metresPerSecond * seconds) / Math.max(1, size);
  const length = distance * size;
  const pieces = pace.roomMetres === undefined ? 1 : Math.ceil(length / LONGEST_PIECE) || 1;
  let place = from;
  for (let i = 0; i < pieces; i++) {
    const way = roundTrunks(place, { x: east / size, z: south / size }, pace);
    place = inside(
      {
        x: place.x + (way.x * length) / pieces,
        z: place.z + (way.z * length) / pieces,
        heading: Math.atan2(way.x, way.z),
      },
      pace,
    );
  }
  return place;
}

/** From 0 at `from` to 1 at `to`, without a corner at either end. */
function smooth(from: number, to: number, value: number) {
  const share = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return share * share * (3 - 2 * share);
}

/**
 * Which way to go when this is the way asked for. A trunk ahead turns the creature along its side, so that it walks
 * round it instead of being shoved by it, and is never held by one that it walks straight at.
 */
function roundTrunks(
  from: Place,
  way: { x: number; z: number },
  { roomMetres, turnAsideMetres = 0 }: Pace,
) {
  if (roomMetres === undefined) return way;
  const trunk = nearestTrunk(from.x, from.z, roomMetres);
  if (!trunk) return way;
  const far = Math.hypot(trunk.x - from.x, trunk.z - from.z) || 1;
  const [ox, oz] = [(trunk.x - from.x) / far, (trunk.z - from.z) / far];
  const near = smooth(turnAsideMetres, 0, far - trunk.keep);
  const turned = near * smooth(0, AT_IT, way.x * ox + way.z * oz);
  if (turned === 0) return way;
  // Round the side that the push already leans to. Going that way only makes it lean further, so it never wavers.
  const side = way.x * oz - way.z * ox < -1e-9 ? -1 : 1;
  const x = way.x + (oz * side - way.x) * turned;
  const z = way.z + (-ox * side - way.z) * turned;
  const size = Math.hypot(x, z) || 1;
  return { x: x / size, z: z / size };
}

/**
 * The nearest place to this one that a creature may stand. Each direction is limited by itself, so that a creature
 * pushing at an edge at a slant slides along it.
 */
export function inside(place: Place, { stopShortOfEdgeMetres = 0, roomMetres }: Pace): Place {
  const limit = map.half - stopShortOfEdgeMetres;
  const held = (metres: number) => Math.max(-limit, Math.min(limit, metres));
  const within = { ...place, x: held(place.x), z: held(place.z) };
  if (roomMetres === undefined) return within;
  const trunk = nearestTrunk(within.x, within.z, roomMetres);
  if (!trunk) return within;
  const [east, south] = [within.x - trunk.x, within.z - trunk.z];
  const far = Math.hypot(east, south);
  if (far >= trunk.keep) return within;
  // Straight out from the middle of the trunk, or back the way it faces from the very middle.
  const [ux, uz] =
    far > 0 ? [east / far, south / far] : [-Math.sin(place.heading), -Math.cos(place.heading)];
  const out = { ...place, x: trunk.x + ux * trunk.keep, z: trunk.z + uz * trunk.keep };
  // Where that is beyond the edge of the valley, it goes round the trunk along the edge instead.
  const beside = (off: number) => Math.sqrt(Math.max(0, trunk.keep ** 2 - off ** 2));
  if (Math.abs(out.x) > limit) {
    const x = held(out.x);
    return { ...out, x, z: trunk.z + Math.sign(south || 1) * beside(x - trunk.x) };
  }
  if (Math.abs(out.z) > limit) {
    const z = held(out.z);
    return { ...out, z, x: trunk.x + Math.sign(east || 1) * beside(z - trunk.z) };
  }
  return out;
}
