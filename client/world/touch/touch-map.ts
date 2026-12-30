import type { Press } from './presses.ts';
import touch from './touch.json' with { type: 'json' };

/*
 * A small map of the ground round you, of where creatures have just been. Each of its squares says which way what
 * stands there is pushed over, and how far. A square goes to where it is pressed, and back again, the way a branch
 * does, so that no plant ever jumps. The graphics card reads it where each plant stands, and each kind of plant makes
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
  /** Which way it is pushed, each from -1 to 1. */
  east: number;
  south: number;
  /** How far over it is, from 0 to 1. Below 0 it has swung back past upright. */
  strength: number;
}

type Layer = Press['layer'];

const NONE: Mark = { east: 0, south: 0, strength: 0 };
/** The bytes that stand for no push and for upright. */
const STILL = 128;
const UPRIGHT = 64;
/** A push that is fainter than this keeps the way it had, as right under the middle of a creature. */
const FAINT = 0.3;
/** Time is stepped through no more coarsely than this, or a spring would fly apart. */
const STEP_SECONDS = 1 / 60;

class Sheet {
  /** For each square: east, south and how far over, as the graphics card reads them. */
  readonly data: Uint8Array;
  /** The square of the world that each square of the map holds a mark for. */
  readonly columns: Int32Array;
  readonly rows: Int32Array;
  /** Seconds since it was last pressed, and how hard that was. */
  readonly ages: Float32Array;
  readonly weights: Float32Array;
  /** How far over it is, and how fast that changes. */
  readonly leans: Float32Array;
  readonly speeds: Float32Array;
  /** Which way it is pushed now, and which way it is on its way to. */
  readonly ways: Float32Array;
  readonly goals: Float32Array;
  readonly marked = new Set<number>();

  constructor(texels: number) {
    const squares = texels * texels;
    this.data = new Uint8Array(squares * 4);
    this.columns = new Int32Array(squares);
    this.rows = new Int32Array(squares);
    this.ages = new Float32Array(squares);
    this.weights = new Float32Array(squares);
    this.leans = new Float32Array(squares);
    this.speeds = new Float32Array(squares);
    this.ways = new Float32Array(squares * 2);
    this.goals = new Float32Array(squares * 2);
    for (let i = 0; i < squares; i++) this.rub(i);
  }

  rub(i: number) {
    this.data.set([STILL, STILL, UPRIGHT, 255], i * 4);
    this.weights[i] = this.leans[i] = this.speeds[i] = 0;
    this.ways.fill(0, i * 2, i * 2 + 2);
    this.goals.fill(0, i * 2, i * 2 + 2);
    this.marked.delete(i);
  }

  /** Writes the square's bytes. True when they differ from before. */
  write(i: number) {
    const bytes = [
      STILL + Math.round((this.ways[i * 2] as number) * 127),
      STILL + Math.round((this.ways[i * 2 + 1] as number) * 127),
      Math.min(255, Math.max(0, UPRIGHT + Math.round((this.leans[i] as number) * 128))),
    ];
    let changed = false;
    for (const [part, byte] of bytes.entries()) {
      changed ||= this.data[i * 4 + part] !== byte;
      this.data[i * 4 + part] = byte;
    }
    return changed;
  }
}

const wrap = (value: number, within: number) => ((value % within) + within) % within;

/** How hard the square is still held, this long after it was pressed. */
function held(layer: Layer, weight: number, age: number) {
  const { holdSeconds, fallSeconds } = touch.give[layer];
  if (age <= holdSeconds) return weight;
  if (!fallSeconds) return 0;
  return weight * Math.max(0, 1 - (age - holdSeconds) / fallSeconds);
}

export class TouchMap {
  readonly #size: MapSize;
  readonly #calm: boolean;
  readonly #sheets: Record<Layer, Sheet>;
  #column = 0;
  #row = 0;
  /** Goes up whenever the data changes. */
  version = 0;

  /** With `calm`, nothing swings past where it is going. */
  constructor(size: MapSize, calm = false) {
    this.#size = size;
    this.#calm = calm;
    this.#sheets = { ground: new Sheet(size.texels), body: new Sheet(size.texels) };
  }

  data(layer: Layer): Uint8Array {
    return this.#sheets[layer].data;
  }

  /** Lets time pass, and moves the middle of the map to here. */
  pass(seconds: number, around: { x: number; z: number }) {
    this.#column = this.#square(around.x);
    this.#row = this.#square(around.z);
    const steps = Math.ceil(Math.min(seconds, this.#size.memorySeconds) / STEP_SECONDS);
    for (const layer of ['ground', 'body'] as const) {
      const sheet = this.#sheets[layer];
      for (const i of sheet.marked) {
        const gone = !this.#reaches(sheet.columns[i] as number, sheet.rows[i] as number);
        for (let step = 0; step < steps && !gone; step++) this.#move(layer, i, seconds / steps);
        const rested =
          (sheet.ages[i] as number) >= this.#size.memorySeconds &&
          Math.abs(sheet.leans[i] as number) < 0.02 &&
          Math.abs(sheet.speeds[i] as number) < 0.1;
        if (gone || rested) {
          sheet.rub(i);
          this.version++;
        } else if (sheet.write(i)) this.version++;
      }
    }
  }

  press({ layer, from, to, fromRadius, toRadius, weight, going }: Press) {
    const sheet = this.#sheets[layer];
    const { metres, texels } = this.#size;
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
        if (sheet.columns[i] !== column || sheet.rows[i] !== row) sheet.rub(i);
        const there = held(layer, sheet.weights[i] as number, sheet.ages[i] as number);
        // Outwards from the creature, and along with it, so that what it walks through goes over one way.
        const out = Math.min(1, away / side) / (away || 1);
        let wayEast = east * out + (going?.x ?? 0) * 1.5;
        let waySouth = south * out + (going?.z ?? 0) * 1.5;
        const length = Math.hypot(wayEast, waySouth);
        if (length > 1) {
          wayEast /= length;
          waySouth /= length;
        }
        if (length >= FAINT) sheet.goals.set([wayEast, waySouth], i * 2);
        // A lighter step takes nothing from a heavier mark that is still there, and keeps it down.
        sheet.weights[i] = Math.max(weight, there);
        sheet.columns[i] = column;
        sheet.rows[i] = row;
        sheet.ages[i] = 0;
        // Upright, it has no way to turn from.
        if (!sheet.marked.has(i)) sheet.ways.set(sheet.goals.subarray(i * 2, i * 2 + 2), i * 2);
        sheet.marked.add(i);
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
      strength: ((strength as number) - UPRIGHT) / 128,
    };
  }

  /** One short moment of a square's way to where it is pressed, or back. */
  #move(layer: Layer, i: number, seconds: number) {
    const sheet = this.#sheets[layer];
    const { quickness, damping } = touch.give[layer];
    const goal = held(layer, sheet.weights[i] as number, sheet.ages[i] as number);
    sheet.ages[i] = (sheet.ages[i] as number) + seconds;
    // It goes over without a bounce, and only swings once it is let go.
    const damped = goal > 0 || this.#calm ? 1 : damping;
    const lean = sheet.leans[i] as number;
    const speed =
      (sheet.speeds[i] as number) +
      (quickness * quickness * (goal - lean) -
        2 * damped * quickness * (sheet.speeds[i] as number)) *
        seconds;
    sheet.speeds[i] = speed;
    sheet.leans[i] = lean + speed * seconds;
    const turn = 1 - Math.exp(-quickness * seconds);
    for (const part of [i * 2, i * 2 + 1])
      sheet.ways[part] =
        (sheet.ways[part] as number) +
        ((sheet.goals[part] as number) - (sheet.ways[part] as number)) * turn;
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
