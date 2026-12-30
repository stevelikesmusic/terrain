import { add, type Point } from '@terrain/shared/movement/point.ts';
import { cross, unit } from './point.ts';

/** A whole body as one surface, ready to draw at once. Colors are linear, from 0 to 1. */
export interface Shape {
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  /** Three corners for each triangle. */
  index: number[];
}

export type Paint = [number, number, number];
/** One slice through a piece: a circle, or an oval when it is not as tall as it is wide. */
export interface Ring {
  at: Point;
  side: Point;
  up: Point;
  radius: number;
  tall: number;
}

/** The sines and cosines for this many points around a ring. */
const circles = new Map<number, { cos: number; sin: number }[]>();
function circle(points: number) {
  const known = circles.get(points);
  if (known) return known;
  const made = Array.from({ length: points }, (_, i) => {
    const angle = (i / points) * 2 * Math.PI;
    return { cos: Math.cos(angle), sin: Math.sin(angle) };
  });
  circles.set(points, made);
  return made;
}

/** Everything drawn so far. This runs in every frame while a finger moves, so its loops make no objects. */
export class Surface {
  #positions = new Float32Array(3 * 4096);
  #normals = new Float32Array(3 * 4096);
  #colors = new Float32Array(3 * 4096);
  #count = 0;
  readonly #index: number[] = [];

  /**
   * A closed skin over these rings. The first and last ring have no size, so nothing is left open. `paint` gets the
   * direction of the skin and the number of the ring, and `bend` may turn that direction.
   */
  tube(
    rings: Ring[],
    around: number,
    paint: (up: number, ring: number) => Paint,
    bend?: (at: Point, normal: Point, ring: number) => Point,
  ) {
    const first = this.#count;
    this.#makeRoom(rings.length * around);
    const [positions, normals, colors] = [this.#positions, this.#normals, this.#colors];
    const points = circle(around);
    let p = first * 3;
    for (const { at, side, up, radius, tall } of rings)
      for (const { cos, sin } of points) {
        const across = cos * radius;
        const high = sin * radius * tall;
        positions[p++] = at.x + side.x * across + up.x * high;
        positions[p++] = at.y + side.y * across + up.y * high;
        positions[p++] = at.z + side.z * across + up.z * high;
      }

    const last = rings.length - 1;
    const place = (corner: number, axis: number) => positions[corner * 3 + axis] as number;
    for (let r = 0; r <= last; r++) {
      const { at, side, up } = rings[r] as Ring;
      const isEnd = r === 0 || r === last;
      const ahead = cross(side, up);
      const way = r === 0 ? -1 : 1;
      const row = first + r * around;
      for (let i = 0; i < around; i++) {
        const corner = row + i;
        let x = ahead.x * way;
        let y = ahead.y * way;
        let z = ahead.z * way;
        if (!isEnd) {
          const next = row + ((i + 1) % around);
          const before = row + ((i + around - 1) % around);
          const ax = place(next, 0) - place(before, 0);
          const ay = place(next, 1) - place(before, 1);
          const az = place(next, 2) - place(before, 2);
          const bx = place(corner + around, 0) - place(corner - around, 0);
          const by = place(corner + around, 1) - place(corner - around, 1);
          const bz = place(corner + around, 2) - place(corner - around, 2);
          x = ay * bz - az * by;
          y = az * bx - ax * bz;
          z = ax * by - ay * bx;
          const outX = place(corner, 0) - at.x;
          const outY = place(corner, 1) - at.y;
          const outZ = place(corner, 2) - at.z;
          // Where a sharp bend folds the skin over itself, its direction is of no use.
          if (x * outX + y * outY + z * outZ <= 0) {
            x = outX;
            y = outY;
            z = outZ;
          }
        }
        const long = Math.sqrt(x * x + y * y + z * z) || 1;
        x /= long;
        y /= long;
        z /= long;
        if (bend) {
          const spot = { x: place(corner, 0), y: place(corner, 1), z: place(corner, 2) };
          ({ x, y, z } = bend(spot, { x, y, z }, r));
        }
        const color = paint(y, r);
        const n = corner * 3;
        for (let axis = 0; axis < 3; axis++) colors[n + axis] = color[axis] as number;
        normals[n] = x;
        normals[n + 1] = y;
        normals[n + 2] = z;
      }
    }
    for (let r = 0; r < last; r++)
      for (let i = 0; i < around; i++) {
        const next = (i + 1) % around;
        const [a, b] = [first + r * around + i, first + r * around + next];
        const [c, d] = [a + around, b + around];
        // The ends are points, so half of their triangles have nothing to show.
        if (r > 0) this.#index.push(a, b, c);
        if (r < last - 1) this.#index.push(b, d, c);
      }
    this.#count += rings.length * around;
  }

  #makeRoom(corners: number) {
    const needed = (this.#count + corners) * 3;
    if (needed <= this.#positions.length) return;
    const larger = (old: Float32Array<ArrayBuffer>) => {
      const next = new Float32Array(Math.max(needed, old.length * 2));
      next.set(old);
      return next;
    };
    this.#positions = larger(this.#positions);
    this.#normals = larger(this.#normals);
    this.#colors = larger(this.#colors);
  }

  /** A ball whose first ring lies towards `looks`. `paint` gets the angle away from that, in radians. */
  ball(
    at: Point,
    radius: number,
    looks: Point,
    { along, around }: { along: number; around: number },
    paint: (angle: number) => Paint,
    /** Where the color changes, for a clean edge. */
    edge?: number,
  ) {
    const angles = Array.from({ length: along + 1 }, (_, i) => (i / along) * Math.PI);
    if (edge !== undefined) angles.push(edge - 0.02, edge + 0.02);
    angles.sort((a, b) => a - b);
    const side = unit(cross({ x: 0, y: 1, z: 0 }, looks));
    const rings = angles.toReversed().map((angle, i): Ring => {
      const isEnd = i === 0 || i === angles.length - 1;
      return {
        at: add(at, looks, Math.cos(angle) * radius),
        side,
        up: cross(looks, side),
        radius: isEnd ? 0 : Math.sin(angle) * radius,
        tall: 1,
      };
    });
    const paints = angles.toReversed().map(paint);
    this.tube(rings, around, (_, ring) => paints[ring] as Paint);
  }

  shape(): Shape {
    const used = this.#count * 3;
    return {
      positions: this.#positions.subarray(0, used),
      normals: this.#normals.subarray(0, used),
      colors: this.#colors.subarray(0, used),
      index: this.#index,
    };
  }
}

/** Adds rounded ends to a row of rings. */
export function capped(rings: Ring[], steps: number): Ring[] {
  const end = (ring: Ring, way: 1 | -1) =>
    Array.from({ length: steps }, (_, i): Ring => {
      const angle = ((i + 1) / steps) * (Math.PI / 2);
      const ahead = cross(ring.side, ring.up);
      return {
        ...ring,
        at: add(ring.at, ahead, way * Math.sin(angle) * ring.radius),
        radius: i === steps - 1 ? 0 : Math.cos(angle) * ring.radius,
      };
    });
  const [first, last] = [rings[0] as Ring, rings.at(-1) as Ring];
  return [...end(first, -1).toReversed(), ...rings, ...end(last, 1)];
}
