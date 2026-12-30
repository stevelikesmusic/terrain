/*
 * How a creature gets about a round thing that stands in its way. It knows nothing of the valley or of what the thing
 * is: it is given where it is and how near to its middle the middle of the creature may come.
 */
import { clamp } from './point.ts';
import type { Place } from './walk.ts';

export interface Trunk {
  x: number;
  z: number;
  /** How near to its middle the middle of the creature can come, in metres. */
  keep: number;
}

/** As much of the push as has to point at a trunk for the creature to turn fully aside. */
const AT_IT = 0.3;

const share = (value: number) => Math.max(0, Math.min(1, value));

/**
 * The side of a round thing that a push leans to: below nothing, it is to the right of the push, and above it to the
 * left. The bigger, the more it leans.
 */
export function leanOf(from: Place, way: { x: number; z: number }, to: { x: number; z: number }) {
  const [east, south] = [to.x - from.x, to.z - from.z];
  return (way.x * south - way.z * east) / (Math.hypot(east, south) || 1);
}

/**
 * Which way to go when this is the way asked for, 1 long. A trunk ahead turns the creature along its side, so that it
 * walks round it instead of being shoved by it, and is never held by one that it walks straight at. It begins to turn
 * `turnAsideMetres` short of touching. It goes round the side that the push already leans to, unless it is told another.
 */
export function roundTrunk(
  from: Place,
  way: { x: number; z: number },
  trunk: Trunk,
  turnAsideMetres: number,
  side = leanOf(from, way, trunk),
) {
  const far = Math.hypot(trunk.x - from.x, trunk.z - from.z) || 1;
  const [ox, oz] = [(trunk.x - from.x) / far, (trunk.z - from.z) / far];
  const near = share(1 - (far - trunk.keep) / turnAsideMetres);
  const turned = near * share((way.x * ox + way.z * oz) / AT_IT);
  // Going to the side that it leans to only makes it lean further, so it never wavers.
  const [tx, tz] = side < 0 ? [-oz, ox] : [oz, -ox];
  const x = way.x + (tx - way.x) * turned;
  const z = way.z + (tz - way.z) * turned;
  const size = Math.hypot(x, z) || 1;
  return { x: x / size, z: z / size };
}

/**
 * The nearest place clear of the trunk, for a creature that may be at most `limit` metres from the middle of the valley
 * in each direction. A place beyond that is taken back to the edge first.
 */
export function outOfTrunk(asked: Place, trunk: Trunk, limit: number): Place {
  const held = (metres: number) => clamp(metres, -limit, limit);
  const place = { ...asked, x: held(asked.x), z: held(asked.z) };
  const [east, south] = [place.x - trunk.x, place.z - trunk.z];
  const far = Math.hypot(east, south);
  // Straight out from the middle of the trunk, or back the way it faces from the very middle.
  const [ux, uz] =
    far > 0 ? [east / far, south / far] : [-Math.sin(place.heading), -Math.cos(place.heading)];
  const deeper = Math.max(0, trunk.keep - far);
  const out = { ...place, x: place.x + ux * deeper, z: place.z + uz * deeper };
  // Where that is beyond the edge of the valley, it goes round the trunk along the edge instead.
  // Right at the edge, rounding can put the edge a hair further from the trunk than it keeps.
  const beside = (off: number) => Math.sqrt(Math.max(0, trunk.keep ** 2 - off ** 2));
  if (Math.abs(out.x) > limit) {
    const x = Math.sign(out.x) * limit;
    return { ...out, x, z: trunk.z + (Math.sign(south) || 1) * beside(x - trunk.x) };
  }
  if (Math.abs(out.z) > limit) {
    const z = Math.sign(out.z) * limit;
    return { ...out, z, x: trunk.x + (Math.sign(east) || 1) * beside(z - trunk.z) };
  }
  return out;
}
