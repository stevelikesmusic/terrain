import type { Step } from '@terrain/shared/world/paths.ts';
import type { Plant } from '@terrain/shared/world/plants.ts';
import type { theValley } from '@terrain/shared/world/valley.ts';

type Valley = ReturnType<typeof theValley>;

/** A path is bare this far from its middle, and grass again by the second distance, in metres. */
const BARE = 0.6;
const GRASSY = 1.6;
/** How far a tree shades the ground, for a tree of size 1, and how dark it is by the trunk. */
const SHADE_METRES = 3.6;
const DARKEST = 0.55;
/** A wide crown, which is the third or fourth, shades this much further out. */
const WIDE = 1.5;
/** No ground is darker than this, however many crowns are over it. */
const MOST_SHADE = 0.75;

const clamp = (x: number) => Math.min(1, Math.max(0, x));

/**
 * For every square metre of the valley, how much of it is dirt and how much light the trees keep from it. Trees and
 * paths never move, so this is worked out once, when the game opens.
 */
export function groundCover(
  { half, waterAt }: Valley,
  paths: readonly (readonly Step[])[],
  trees: readonly Plant[],
) {
  const side = half * 2 + 1;
  /** Two bytes for each point, row by row: the dirt, then the shade. */
  const data = new Uint8Array(side * side * 2);

  /** Every point of the grid within `reach` of here, with its distance. */
  const near = (
    x: number,
    z: number,
    reach: number,
    each: (i: number, away: number, px: number, pz: number) => void,
  ) => {
    for (let pz = Math.ceil(z - reach); pz <= z + reach; pz++)
      for (let px = Math.ceil(x - reach); px <= x + reach; px++) {
        const away = Math.hypot(px - x, pz - z);
        if (away <= reach && Math.abs(px) <= half && Math.abs(pz) <= half)
          each(((pz + half) * side + px + half) * 2, away, px, pz);
      }
  };

  for (const path of paths)
    for (const { x, z } of path)
      near(x, z, GRASSY, (i, away, px, pz) => {
        const dirt = Math.round(255 * clamp((GRASSY - away) / (GRASSY - BARE)));
        if (dirt > (data[i] as number) && !waterAt(px, pz)) data[i] = dirt;
      });

  for (const { x, z, size, crown } of trees) {
    const reach = SHADE_METRES * size * (crown > 1 ? WIDE : 1);
    near(x, z, reach, (i, away) => {
      const shade = DARKEST * (1 - (away / reach) ** 2);
      const lit = 1 - (data[i + 1] as number) / 255;
      data[i + 1] = Math.round(255 * Math.min(MOST_SHADE, 1 - lit * (1 - shade)));
    });
  }

  return {
    side,
    data,
    at(x: number, z: number) {
      const i = ((Math.round(z) + half) * side + Math.round(x) + half) * 2;
      return { dirt: (data[i] as number) / 255, shade: (data[i + 1] as number) / 255 };
    },
  };
}
