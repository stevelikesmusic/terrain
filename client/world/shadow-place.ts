type Point = { x: number; y: number; z: number };

const UP = [0, 1, 0] as const;
const NORTH = [0, 0, -1] as const;

const cross = (a: readonly number[], b: readonly number[]) => {
  const [ax = 0, ay = 0, az = 0] = a;
  const [bx = 0, by = 0, bz = 0] = b;
  const c = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
  const length = Math.hypot(...c);
  return c.map((v) => v / length);
};

/**
 * The place near the focus that the light's picture is centred on. It moves across that picture by whole pixels of
 * it only: by parts of one, the edge of every shadow would shimmer as you walk.
 */
export function shadowCentre(focus: Point, toLight: Point, texel: number): Point {
  const light = [toLight.x, toLight.y, toLight.z];
  // The same way up as the light's camera holds it, which cannot be up itself when the light is straight above.
  const right = cross(Math.abs(toLight.y) > 0.999 ? NORTH : UP, light);
  const up = cross(light, right);
  const at = [focus.x, focus.y, focus.z];
  const centre = [...at];
  for (const axis of [right, up]) {
    const along = at.reduce((sum, v, i) => sum + v * (axis[i] as number), 0);
    const off = Math.round(along / texel) * texel - along;
    for (const i of [0, 1, 2]) centre[i] = (centre[i] as number) + (axis[i] as number) * off;
  }
  const [x = 0, y = 0, z = 0] = centre;
  return { x, y, z };
}

/** The layer for what casts shadows but is not itself drawn. */
export const SHADOWS_ONLY = 1;
