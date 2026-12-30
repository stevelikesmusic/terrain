import { theValley } from '../world/valley.ts';

/** How a body is held where it is. */
export interface Held {
  /** Of its feet, or of its belly without legs to stand on: the ground, or higher where water carries it. In metres. */
  height: number;
  /** How deep the water is, as a share of what it takes to carry this body. 0 is dry, and from 1 on it floats. */
  deep: number;
}

/**
 * How water holds a body that is carried by this much of it. The server and every device work it out from the place alone,
 * so nobody has to send or save how high a creature is.
 */
export function inWater({ x, z }: { x: number; z: number }, draughtMetres: number): Held {
  const { groundAt, surfaceAt } = theValley();
  return heldBy(groundAt(x, z).height, surfaceAt(x, z), draughtMetres);
}

/** The same for ground of this height, and water whose surface is at this level. */
export function heldBy(height: number, level: number | undefined, draughtMetres: number): Held {
  if (level === undefined) return { height, deep: 0 };
  return {
    height: Math.max(height, level - draughtMetres),
    deep: Math.max(0, level - height) / draughtMetres,
  };
}
