import type { theValley, Zone } from '@terrain/shared/world/valley.ts';

type Valley = ReturnType<typeof theValley>;

/** A square of the valley's grid to draw by itself, so that what is out of sight can be left out. */
export interface Patch {
  /** Its north-western corner, counted in squares of the grid. */
  column: number;
  row: number;
  squares: number;
}

export interface Mesh {
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  /** Three corners for each triangle. */
  index: number[];
  /** For water: how far its surface is above the ground at each corner. Nothing or less is dry land. */
  depths?: Float32Array;
}

type Triple = readonly [number, number, number];

/** Linear color, from red to blue. */
const GROUND: Record<Zone, Triple> = {
  'deep water': [0.07, 0.09, 0.06],
  riverbank: [0.35, 0.28, 0.13],
  'forest floor': [0.1, 0.22, 0.05],
  ridge: [0.2, 0.19, 0.15],
};
const WATER: Triple = [0.05, 0.2, 0.33];
const UP: Triple = [0, 1, 0];

interface Corner {
  position: Triple;
  normal: Triple;
  color: Triple;
}

/** A number from 0 to 1 for a whole-numbered place, the same every time. */
function speckle(x: number, z: number): number {
  let n = Math.imul((x * 374761393 + z * 668265263) | 0, 1274126177);
  n ^= n >>> 15;
  return ((Math.imul(n, 2246822519) >>> 0) % 4096) / 4095;
}

/** Smoothly changing from 0 to 1 and back over about this many metres. */
function mottle(x: number, z: number, metres: number): number {
  const [u, w] = [x / metres, z / metres];
  const [i, j] = [Math.floor(u), Math.floor(w)];
  const ease = (t: number) => t * t * (3 - 2 * t);
  const [s, t] = [ease(u - i), ease(w - j)];
  const north = speckle(i, j) * (1 - s) + speckle(i + 1, j) * s;
  const south = speckle(i, j + 1) * (1 - s) + speckle(i + 1, j + 1) * s;
  return north * (1 - t) + south * t;
}

/** Metres to each side that are looked at, so that one kind of ground fades into the next. */
const AROUND = [-4, 0, 4];

function groundColor({ zoneAt }: Valley, x: number, z: number): Triple {
  const near = AROUND.flatMap((east) => AROUND.map((south) => GROUND[zoneAt(x + east, z + south)]));
  // Broad patches and small ones over them, some lighter and some a little yellower.
  const shade = 0.64 + 0.5 * mottle(x, z, 23) + 0.26 * mottle(x + 500, z, 7);
  const dry = 0.36 * (mottle(x, z + 500, 41) - 0.5);
  const part = (i: 0 | 1 | 2) => near.reduce((sum, color) => sum + color[i], 0) / near.length;
  return [part(0) * (shade + dry), part(1) * shade, part(2) * (shade - dry)];
}

/**
 * The corners of a patch, row by row, and two triangles for each square that is wanted. Each square is split from
 * its north-east corner to its south-west one, as the ground that creatures stand on is.
 */
function meshOf(
  { squares }: Patch,
  corner: (column: number, row: number) => Corner,
  wanted: (column: number, row: number) => boolean,
): Mesh {
  const side = squares + 1;
  const corners = Array.from({ length: side * side }, (_, i) =>
    corner(i % side, Math.floor(i / side)),
  );
  const index: number[] = [];
  for (let row = 0; row < squares; row++)
    for (let column = 0; column < squares; column++) {
      if (!wanted(column, row)) continue;
      const northWest = row * side + column;
      const [northEast, southWest] = [northWest + 1, northWest + side];
      index.push(northWest, southWest, northEast, northEast, southWest, southWest + 1);
    }
  const flat = (part: keyof Corner) => Float32Array.from(corners.flatMap((c) => c[part]));
  return { positions: flat('position'), normals: flat('normal'), colors: flat('color'), index };
}

/** Where a corner of the patch is in the world. */
const placeOf = ({ half, spacing }: Valley, patch: Patch, column: number, row: number) =>
  [(patch.column + column) * spacing - half, (patch.row + row) * spacing - half] as const;

export function groundMesh(valley: Valley, patch: Patch): Mesh {
  const { spacing, groundAt } = valley;
  const heightAt = (x: number, z: number) => groundAt(x, z).height;
  const corner = (column: number, row: number): Corner => {
    const [x, z] = placeOf(valley, patch, column, row);
    // Taken from the neighbors on both sides, also those in the next patch, so that no seam shows between them.
    const east = (heightAt(x + spacing, z) - heightAt(x - spacing, z)) / (2 * spacing);
    const south = (heightAt(x, z + spacing) - heightAt(x, z - spacing)) / (2 * spacing);
    const length = Math.hypot(east, 1, south);
    return {
      position: [x, heightAt(x, z), z],
      normal: [-east / length, 1 / length, -south / length],
      color: groundColor(valley, x, z),
    };
  };
  return meshOf(patch, corner, () => true);
}

/** The surface over every square with a wet corner. The ground hides what runs into it. */
export function waterMesh(valley: Valley, patch: Patch): Mesh {
  const at = (column: number, row: number) =>
    valley.waterAt(...placeOf(valley, patch, column, row))?.level;
  const around = (column: number, row: number) =>
    [at(column, row), at(column + 1, row), at(column, row + 1), at(column + 1, row + 1)].filter(
      (level) => level !== undefined,
    );
  const corner = (column: number, row: number): Corner => {
    const [x, z] = placeOf(valley, patch, column, row);
    // A dry corner takes its height from the water beside it, and so runs level into the bank.
    const beside = [-1, 0].flatMap((u) => [-1, 0].flatMap((w) => around(column + u, row + w)));
    const level =
      at(column, row) ?? beside.reduce((sum, b) => sum + b, 0) / Math.max(1, beside.length);
    return { position: [x, level, z], normal: UP, color: WATER };
  };
  const mesh = meshOf(patch, corner, (column, row) => around(column, row).length > 0);
  const depths = Float32Array.from({ length: mesh.positions.length / 3 }, (_, i) => {
    const [x = 0, y = 0, z = 0] = mesh.positions.subarray(3 * i, 3 * i + 3);
    return y - valley.groundAt(x, z).height;
  });
  return { ...mesh, depths };
}

/** How far beyond the edge each ring of the surrounding hills lies, in metres. */
const RINGS = [0, 10, 30, 70, 140, 240, 380];
const HILL_METRES = 34;

/**
 * Hills all around the valley, from the last corners of its ground outwards, so that nobody sees the world end. No
 * creature ever gets there, so they are only drawn, and are coarse further out.
 */
export function surroundMesh(valley: Valley): Mesh {
  const { half, spacing, groundAt } = valley;
  const along = (half * 2) / spacing;
  /** Every corner along the edge of the ground, once round. */
  const edge = [
    [-1, -1, 0, 1],
    [-1, 1, 1, 0],
    [1, 1, 0, -1],
    [1, -1, -1, 0],
  ].flatMap(([x = 0, z = 0, east = 0, south = 0]) =>
    Array.from({ length: along }, (_, i) => [
      x * half + east * i * spacing,
      z * half + south * i * spacing,
    ]),
  );
  const rows = RINGS.map((beyond) =>
    edge.map(([atX = 0, atZ = 0]): Triple => {
      const x = (atX * (half + beyond)) / half;
      const z = (atZ * (half + beyond)) / half;
      const up = Math.min(1, beyond / 200);
      const lumps = 0.45 + 0.8 * mottle(x, z, 170) + 0.3 * mottle(x + 300, z, 55);
      return [x, groundAt(atX, atZ).height + HILL_METRES * up * up * (3 - 2 * up) * lumps, z];
    }),
  );
  const count = edge.length;
  const index: number[] = [];
  for (let ring = 0; ring + 1 < RINGS.length; ring++)
    for (let i = 0; i < count; i++) {
      const [a, b] = [ring * count + i, ring * count + ((i + 1) % count)];
      index.push(a, a + count, b, b, a + count, b + count);
    }
  const places = rows.flat();
  const positions = Float32Array.from(places.flat());
  // Each corner leans as the triangles that meet there do, by their size.
  const leans = new Float32Array(positions.length);
  for (let t = 0; t < index.length; t += 3) {
    const at = index.slice(t, t + 3);
    const [a, b, c] = at.map((i) => places[i] ?? UP);
    const [u, v] = [b, c].map((p) => [0, 1, 2].map((k) => (p?.[k] ?? 0) - (a?.[k] ?? 0)));
    const [ux = 0, uy = 0, uz = 0] = u ?? [];
    const [vx = 0, vy = 0, vz = 0] = v ?? [];
    const face = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (const i of at)
      face.forEach((part, k) => {
        leans[3 * i + k] = (leans[3 * i + k] ?? 0) + part;
      });
  }
  const normals = leans.map((part, i) => {
    const first = i - (i % 3);
    return part / Math.hypot(...leans.subarray(first, first + 3));
  });
  const colors = Float32Array.from(
    places.flatMap(([x, , z], i) => {
      const [atX = 0, atZ = 0] = edge[i % count] ?? [];
      // The edge's own color, giving way to forest.
      const share = Math.min(1, (RINGS[Math.floor(i / count)] ?? 0) / 30);
      const near = groundColor(valley, atX, atZ);
      const shade = 0.7 + 0.6 * mottle(x, z, 40);
      return near.map(
        (part, k) => part + ((GROUND['forest floor'][k] ?? 0) * shade - part) * share,
      );
    }),
  );
  return { positions, normals, colors, index };
}
