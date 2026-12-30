import type { Press } from './presses.ts';

/*
 * A small map of the ground round you, of where creatures have just been. Each of its squares says which way it was
 * pushed, how hard and how long ago. The graphics card reads it where each plant stands, and each kind of plant makes
 * of it what it will.
 *
 * The map repeats over the world, so that nothing has to be moved as you walk: the square for a place is always the
 * same one, and what falls out of reach is rubbed out.
 */

export interface MapSize {
  /** How long each side is. */
  metres: number;
  /** How many squares along each side. */
  texels: number;
  /** After this long, a mark is forgotten. */
  memorySeconds: number;
}

export interface Mark {
  /** Which way it was pushed, each from -1 to 1. */
  east: number;
  south: number;
  /** From 0 to 1. */
  strength: number;
  /** Seconds since. */
  age: number;
}

type Layer = Press['layer'];

const NONE: Mark = { east: 0, south: 0, strength: 0, age: 0 };
/** A direction of no push, as a byte. */
const STILL = 128;

class Sheet {
  /** For each square: east, south, strength and age, as the graphics card reads them. */
  readonly data: Uint8Array;
  /** The square of the world that each square of the map holds a mark for. */
  readonly columns: Int32Array;
  readonly rows: Int32Array;
  readonly ages: Float32Array;
  readonly marked = new Set<number>();

  constructor(texels: number) {
    const squares = texels * texels;
    this.data = new Uint8Array(squares * 4);
    this.columns = new Int32Array(squares);
    this.rows = new Int32Array(squares);
    this.ages = new Float32Array(squares);
    for (let i = 0; i < squares; i++) this.rub(i);
  }

  rub(i: number) {
    this.data.set([STILL, STILL, 0, 255], i * 4);
    this.marked.delete(i);
  }
}

const wrap = (value: number, within: number) => ((value % within) + within) % within;

export class TouchMap {
  readonly #size: MapSize;
  readonly #sheets: Record<Layer, Sheet>;
  #column = 0;
  #row = 0;
  /** Goes up whenever the data changes. */
  version = 0;

  constructor(size: MapSize) {
    this.#size = size;
    this.#sheets = { ground: new Sheet(size.texels), body: new Sheet(size.texels) };
  }

  data(layer: Layer): Uint8Array {
    return this.#sheets[layer].data;
  }

  /** Lets time pass, and moves the middle of the map to here. */
  pass(seconds: number, around: { x: number; z: number }) {
    const { memorySeconds } = this.#size;
    this.#column = this.#square(around.x);
    this.#row = this.#square(around.z);
    for (const sheet of Object.values(this.#sheets))
      for (const i of sheet.marked) {
        const age = (sheet.ages[i] as number) + seconds;
        sheet.ages[i] = age;
        const held = sheet.columns[i] as number;
        if (age >= memorySeconds || !this.#reaches(held, sheet.rows[i] as number)) sheet.rub(i);
        else {
          const shown = Math.floor((age / memorySeconds) * 255);
          if (sheet.data[i * 4 + 3] === shown) continue;
          sheet.data[i * 4 + 3] = shown;
        }
        this.version++;
      }
  }

  press({ layer, from, to, fromRadius, toRadius, weight }: Press) {
    const sheet = this.#sheets[layer];
    const { metres, texels, memorySeconds } = this.#size;
    const side = metres / texels;
    const widest = Math.max(fromRadius, toRadius);
    const [along, across] = [to.x - from.x, to.z - from.z];
    const long = along * along + across * across;
    const first = (a: number, b: number) => this.#square(Math.min(a, b) - widest);
    const last = (a: number, b: number) => this.#square(Math.max(a, b) + widest);
    for (let row = first(from.z, to.z); row <= last(from.z, to.z); row++)
      for (let column = first(from.x, to.x); column <= last(from.x, to.x); column++) {
        if (!this.#reaches(column, row)) continue;
        const x = (column + 0.5) * side;
        const z = (row + 0.5) * side;
        // The nearest point of the stroke, and how thick it is there.
        const share = long
          ? Math.min(1, Math.max(0, ((x - from.x) * along + (z - from.z) * across) / long))
          : 0;
        const [east, south] = [x - from.x - along * share, z - from.z - across * share];
        const away = Math.hypot(east, south);
        const radius = fromRadius + (toRadius - fromRadius) * share;
        if (away > radius) continue;
        const i = wrap(row, texels) * texels + wrap(column, texels);
        const fresh = 1 - (sheet.ages[i] as number) / memorySeconds;
        const there = sheet.marked.has(i) ? ((sheet.data[i * 4 + 2] as number) / 255) * fresh : 0;
        // Right in the middle it is pressed straight down.
        const out = Math.min(1, away / side) / (away || 1);
        sheet.data.set(
          [
            STILL + Math.round(east * out * 127),
            STILL + Math.round(south * out * 127),
            // A lighter step takes nothing from a heavier mark that is still there, and keeps it down.
            Math.round(Math.max(weight, there) * 255),
            0,
          ],
          i * 4,
        );
        sheet.columns[i] = column;
        sheet.rows[i] = row;
        sheet.ages[i] = 0;
        sheet.marked.add(i);
        this.version++;
      }
  }

  /** What the map holds for this place. */
  at(x: number, z: number, layer: Layer): Mark {
    const sheet = this.#sheets[layer];
    const { texels } = this.#size;
    const [column, row] = [this.#square(x), this.#square(z)];
    const i = wrap(row, texels) * texels + wrap(column, texels);
    if (!sheet.marked.has(i) || sheet.columns[i] !== column || sheet.rows[i] !== row) return NONE;
    const [east, south, strength] = sheet.data.subarray(i * 4, i * 4 + 3);
    return {
      east: ((east as number) - STILL) / 127,
      south: ((south as number) - STILL) / 127,
      strength: (strength as number) / 255,
      age: sheet.ages[i] as number,
    };
  }

  #square(metres: number) {
    return Math.floor(metres / (this.#size.metres / this.#size.texels));
  }

  /** Whether this square of the world is near enough to the middle to be on the map. */
  #reaches(column: number, row: number) {
    const half = this.#size.texels / 2;
    return (
      column - this.#column < half &&
      this.#column - column <= half &&
      row - this.#row < half &&
      this.#row - row <= half
    );
  }
}
