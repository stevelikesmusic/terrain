import tuningFile from '@terrain/shared/tuning/tuning.json' with { type: 'json' };
import { GRASS_METRES } from '@terrain/shared/world/grass-squares.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { texture } from 'three/tsl';
import {
  DataTexture,
  LinearFilter,
  type Node,
  RedFormat,
  RepeatWrapping,
  UnsignedByteType,
} from 'three/webgpu';

/* Where grass is eaten, it is shorter until it grows back. */

/** Squares of grass to a side of the map, which repeats. It is wider than twice what the server tells of. */
const SIDE = 128;
/** How much of its height a bare square of grass loses. */
const SHORTER = 0.9;

/** For each square of the map, how much of its grass is gone, from 0 to 255. */
export function eatenMap(bites: ReadonlyMap<string, number>): Uint8Array {
  const data = new Uint8Array(SIDE * SIDE);
  const { half } = theValley();
  const across = (half * 2) / GRASS_METRES;
  const wrap = (metres: number) => ((Math.floor(metres / GRASS_METRES) % SIDE) + SIDE) % SIDE;
  for (const [key, left] of bites) {
    const [of, at] = key.split(' ');
    if (of !== 'grass') continue;
    const x = -half + ((Number(at) % across) + 0.5) * GRASS_METRES;
    const z = -half + (Math.floor(Number(at) / across) + 0.5) * GRASS_METRES;
    const gone = 1 - left / tuningFile.browsing.grassBites.value;
    data[wrap(z) * SIDE + wrap(x)] = Math.round(255 * Math.max(0, Math.min(1, gone)));
  }
  return data;
}

export function newGrazed() {
  const data = new Uint8Array(SIDE * SIDE);
  const sheet = new DataTexture(data, SIDE, SIDE, RedFormat, UnsignedByteType);
  sheet.wrapS = sheet.wrapT = RepeatWrapping;
  sheet.minFilter = sheet.magFilter = LinearFilter;
  sheet.needsUpdate = true;
  let shown: ReadonlyMap<string, number> | undefined;
  return {
    sheet,
    /** Hands what has changed to the graphics card. */
    show(bites: ReadonlyMap<string, number>) {
      if (bites === shown) return;
      shown = bites;
      const next = eatenMap(bites);
      if (next.every((gone, i) => gone === data[i])) return;
      data.set(next);
      sheet.needsUpdate = true;
    },
  };
}

export type Grazed = ReturnType<typeof newGrazed>;

/** The share of its height that a tuft of grass standing here keeps. */
export function keptHeight({ sheet }: Grazed, spot: Node<'vec2'>) {
  // The valley starts a whole number of squares from the middle, so squares line up with the map.
  return texture(sheet, spot.div(SIDE * GRASS_METRES), 0)
    .r.mul(SHORTER)
    .oneMinus();
}
