import { add, type Point } from '@terrain/shared/movement/point.ts';
import { cross, unit } from './point.ts';

/** A whole body as one surface, ready to draw at once. Colors are linear, from 0 to 1. */
export interface Shape {
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  /** Three corners for each triangle. The same list as long as a surface is drawn on with the same rings. */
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

/** The corners of one tube: which is its first, and how they lie in rows. */
interface Net {
  first: number;
  rings: number;
  around: number;
}

/**
 * Everything drawn so far. This runs in every frame for every body, so its loops make no objects, and a surface that is
 * cleared keeps its room for the next time.
 */
export class Surface {
  #positions = new Float32Array(3 * 4096);
  #normals = new Float32Array(3 * 4096);
  #colors = new Float32Array(3 * 4096);
  #count = 0;
  #nets: Net[] = [];
  /** The triangles of the nets that were drawn last. A body that only moves keeps them. */
  #last: { nets: Net[]; index: number[] } = { nets: [], index: [] };

  /** Starts anew. What `shape` gave before is drawn over. */
  clear() {
    this.#count = 0;
    this.#nets = [];
  }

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
    this.#nets.push({ first, rings: rings.length, around });
    this.#count += rings.length * around;
    const [positions, normals, colors] = [this.#positions, this.#normals, this.#colors];
    const points = circle(around);
    let p = first * 3;
    for (const { at, side, up, radius, tall } of rings)
      for (let i = 0; i < around; i++) {
        const { cos, sin } = points[i] as { cos: number; sin: number };
        const across = cos * radius;
        const high = sin * radius * tall;
        positions[p++] = at.x + side.x * across + up.x * high;
        positions[p++] = at.y + side.y * across + up.y * high;
        positions[p++] = at.z + side.z * across + up.z * high;
      }

    const last = rings.length - 1;
    const row = around * 3;
    for (let r = 0; r <= last; r++) {
      const { at, side, up } = rings[r] as Ring;
      const isEnd = r === 0 || r === last;
      const ahead = cross(side, up);
      const way = r === 0 ? -1 : 1;
      const start = (first + r * around) * 3;
      for (let i = 0; i < around; i++) {
        // Where the numbers of this corner begin, and those of its neighbors.
        const n = start + i * 3;
        let x = ahead.x * way;
        let y = ahead.y * way;
        let z = ahead.z * way;
        if (!isEnd) {
          const next = i === around - 1 ? start : n + 3;
          const before = i === 0 ? start + row - 3 : n - 3;
          const ax = (positions[next] as number) - (positions[before] as number);
          const ay = (positions[next + 1] as number) - (positions[before + 1] as number);
          const az = (positions[next + 2] as number) - (positions[before + 2] as number);
          const bx = (positions[n + row] as number) - (positions[n - row] as number);
          const by = (positions[n + row + 1] as number) - (positions[n - row + 1] as number);
          const bz = (positions[n + row + 2] as number) - (positions[n - row + 2] as number);
          x = ay * bz - az * by;
          y = az * bx - ax * bz;
          z = ax * by - ay * bx;
          const outX = (positions[n] as number) - at.x;
          const outY = (positions[n + 1] as number) - at.y;
          const outZ = (positions[n + 2] as number) - at.z;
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
          const spot = {
            x: positions[n] as number,
            y: positions[n + 1] as number,
            z: positions[n + 2] as number,
          };
          ({ x, y, z } = bend(spot, { x, y, z }, r));
        }
        const color = paint(y, r);
        colors[n] = color[0];
        colors[n + 1] = color[1];
        colors[n + 2] = color[2];
        normals[n] = x;
        normals[n + 1] = y;
        normals[n + 2] = z;
      }
    }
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
    const { nets } = this.#last;
    const isSame =
      nets.length === this.#nets.length &&
      nets.every((net, i) => {
        const now = this.#nets[i] as Net;
        return net.rings === now.rings && net.around === now.around;
      });
    if (!isSame) this.#last = { nets: this.#nets, index: this.#nets.flatMap(triangles) };
    return {
      positions: this.#positions.subarray(0, used),
      normals: this.#normals.subarray(0, used),
      colors: this.#colors.subarray(0, used),
      index: this.#last.index,
    };
  }
}

/** Three corners for each triangle of a tube. */
function triangles({ first, rings, around }: Net): number[] {
  const index: number[] = [];
  const last = rings - 1;
  for (let r = 0; r < last; r++)
    for (let i = 0; i < around; i++) {
      const next = (i + 1) % around;
      const [a, b] = [first + r * around + i, first + r * around + next];
      const [c, d] = [a + around, b + around];
      // The ends are points, so half of their triangles have nothing to show.
      if (r > 0) index.push(a, b, c);
      if (r < last - 1) index.push(b, d, c);
    }
  return index;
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
