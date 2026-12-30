import type { Trunk } from '@terrain/shared/movement/around-trunks.ts';
import { inside, type Pace } from '@terrain/shared/movement/walk.ts';
import { nearestTrunk } from '@terrain/shared/world/trunks.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { apart, type Spot } from './animal.ts';

/** Where an animal may put its feet. */
export interface Footing {
  /** On dry ground, inside the valley and out of everything that stops a creature. */
  isFirm(spot: Spot): boolean;
  /** Whether all of the straight way there is dry. It can go round what is in between. */
  isDryTo(from: Spot, to: Spot): boolean;
  /** How many metres it can go this way, up to so many, before water or the edge of the valley. Trees can be passed. */
  dryMetres(from: Spot, way: Spot, metres: number): number;
  /** The tree trunks that are closest to the first few metres of this way. */
  trunksBy(from: Spot, way: Spot, metres: number): Trunk[];
}

/** Metres between the places that are looked at along a way. */
const LOOKS_EVERY = 0.5;
/** Trees stand further apart than this. */
const LOOKS_FOR_TRUNKS_EVERY = 2;
/** Its feet are this far from its middle, and they stay dry too. */
const FEET = 0.6;
const ROUND = [
  { x: 0, z: 0 },
  { x: FEET, z: 0 },
  { x: -FEET, z: 0 },
  { x: 0, z: FEET },
  { x: 0, z: -FEET },
];

export function footingFor(pace: Pace): Footing {
  const valley = theValley();
  const { roomMetres: _, ...unhindered } = pace;
  const isDry = ({ x, z }: Spot) =>
    ROUND.every((foot) => valley.waterAt(x + foot.x, z + foot.z) === undefined);
  return {
    isFirm(spot) {
      const held = inside({ ...spot, heading: 0 }, pace);
      return held.x === spot.x && held.z === spot.z && isDry(spot);
    },
    isDryTo(from, to) {
      const pieces = Math.ceil(apart(from, to) / LOOKS_EVERY);
      return Array.from({ length: pieces }, (_, i) => (i + 1) / pieces).every((share) =>
        isDry({ x: from.x + (to.x - from.x) * share, z: from.z + (to.z - from.z) * share }),
      );
    },
    dryMetres(from, way, metres) {
      for (let far = LOOKS_EVERY; far <= metres; far += LOOKS_EVERY) {
        const spot = { x: from.x + way.x * far, z: from.z + way.z * far, heading: 0 };
        const held = inside(spot, unhindered);
        if (held.x !== spot.x || held.z !== spot.z || !isDry(spot)) return far - LOOKS_EVERY;
      }
      return metres;
    },
    trunksBy(from, way, metres) {
      const found = new Map<string, Trunk>();
      for (let far = 0; far <= metres; far += LOOKS_FOR_TRUNKS_EVERY) {
        const [x, z] = [from.x + way.x * far, from.z + way.z * far];
        const trunk = nearestTrunk(x, z, pace.roomMetres ?? 0);
        if (trunk) found.set(`${trunk.x},${trunk.z}`, trunk);
      }
      return [...found.values()];
    },
  };
}
