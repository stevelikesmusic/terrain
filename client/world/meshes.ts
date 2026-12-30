import type { theValley, Zone } from '@terrain/shared/world/valley.ts';
import water from './water.json' with { type: 'json' };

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
}

type Triple = readonly [number, number, number];

/** Linear color, from red to blue. */
const GROUND: Record<Zone, Triple> = {
  'deep water': [0.07, 0.09, 0.06],
  riverbank: [0.2, 0.24, 0.075],
  'forest floor': [0.11, 0.2, 0.04],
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

/** Points of the grid to each side that are looked at, so that one kind of ground fades into the next. */
const AROUND = [-2, 0, 2];

/** How many points of the grid beyond a patch its colors look. */
const MARGIN = 2;

/**
 * The zone of each point of the grid in and around a patch, worked out when first asked about. Its corners look at
 * many of the same points, and working a zone out takes long.
 */
function zonesAround({ half, spacing, zoneAt }: Valley, patch: Patch) {
  const side = patch.squares + 1 + 2 * MARGIN;
  const known = new Array<Zone | undefined>(side * side);
  return (column: number, row: number): Zone => {
    const i = (row + MARGIN) * side + column + MARGIN;
    known[i] ??= zoneAt(
      (patch.column + column) * spacing - half,
      (patch.row + row) * spacing - half,
    );
    return known[i];
  };
}

/** `column` and `row` count the grid's points from the patch's corner. */
function groundColor(
  zoneOf: ReturnType<typeof zonesAround>,
  { column, row }: { column: number; row: number },
  x: number,
  z: number,
): Triple {
  // Every second point, so 4 metres to each side.
  const near = AROUND.flatMap((east) =>
    AROUND.map((south) => GROUND[zoneOf(column + east, row + south)]),
  );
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
  const zoneOf = zonesAround(valley, patch);
  const corner = (column: number, row: number): Corner => {
    const [x, z] = placeOf(valley, patch, column, row);
    // Taken from the neighbors on both sides, also those in the next patch, so that no seam shows between them.
    const east = (heightAt(x + spacing, z) - heightAt(x - spacing, z)) / (2 * spacing);
    const south = (heightAt(x, z + spacing) - heightAt(x, z - spacing)) / (2 * spacing);
    const length = Math.hypot(east, 1, south);
    return {
      position: [x, heightAt(x, z), z],
      normal: [-east / length, 1 / length, -south / length],
      color: groundColor(zoneOf, { column, row }, x, z),
    };
  };
  return meshOf(patch, corner, () => true);
}

/** Water, with how much of what is behind each corner of it is hidden, from 0 to 1. */
export interface WaterMesh extends Mesh {
  opacities: Float32Array;
}

/** Shallow water can be seen into, and deep water less. */
function opacityOf(depth: number): number {
  const { shallow, deep, deepAtMetres } = water.opacity;
  return shallow + (deep - shallow) * Math.min(1, depth / deepAtMetres);
}

/** The surface over every square with a wet corner. The ground hides what runs into it. */
export function waterMesh(valley: Valley, patch: Patch): WaterMesh {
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
  const opacities = Float32Array.from({ length: mesh.positions.length / 3 }, (_, i) => {
    const [x, z] = [mesh.positions[3 * i] as number, mesh.positions[3 * i + 2] as number];
    return opacityOf(valley.waterAt(x, z)?.depth ?? 0);
  });
  return { ...mesh, opacities };
}

/** A flat sheet of water, where there is no valley under it to ask about. */
export function waterSheet(west: number, east: number, north: number, south: number): WaterMesh {
  const corners: Triple[] = [
    [west, 0, north],
    [east, 0, north],
    [west, 0, south],
    [east, 0, south],
  ];
  return {
    positions: Float32Array.from(corners.flat()),
    normals: Float32Array.from(corners.flatMap(() => UP)),
    colors: Float32Array.from(corners.flatMap(() => WATER)),
    index: [0, 2, 1, 1, 2, 3],
    opacities: new Float32Array(corners.length).fill(water.opacity.deep),
  };
}
