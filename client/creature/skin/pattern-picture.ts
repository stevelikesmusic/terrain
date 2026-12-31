/**
 * The patterns that skins can have, as one small picture that is laid over a body again and again. Each point says how
 * far inside a spot, a stripe and a band it is, from 0 to 255, so that how much skin they take is up to whoever paints.
 * The last number makes plain skin a little lighter and darker.
 */

/** So many spots, or stripes, lie side by side in the picture. There are half as many bands. */
export const PATTERN_REPEATS = 4;

/** From how far inside a spot, a stripe or a band on it is painted, where the pattern shows in full. */
export const PAINTED_FROM = { plain: 1, spots: 0.36, stripes: 0.56, bands: 0.56 };
/** Nothing is this far inside, so there the pattern is gone. */
export const GONE = 1.08;

/** How large a spot is, as a share of the way from the back to the belly, for the smallest pattern and the largest. */
const SPOT = { least: 0.13, most: 0.62 };
export const spotSize = (patternSize: number) =>
  SPOT.least + (SPOT.most - SPOT.least) * (patternSize / 100) ** 1.3;

const TURN = 2 * Math.PI;
const wrapped = (n: number) => ((n % PATTERN_REPEATS) + PATTERN_REPEATS) % PATTERN_REPEATS;

/** Always the same number from 0 to 1 for the same three. */
function chance(a: number, b: number, which: number) {
  const mixed = Math.sin(a * 127.1 + b * 311.7 + which * 74.7) * 43758.5453;
  return mixed - Math.floor(mixed);
}
const about = (middle: number, by: number, share: number) => middle + by * (share * 2 - 1);

/** Round spots of several sizes in shifted rows. The first row lies right along the back. */
function spots(along: number, round: number) {
  let most = 0;
  for (let row = Math.floor(round) - 1; row <= Math.floor(round) + 2; row++) {
    const r = wrapped(row);
    const shift = r % 2 === 0 ? 0 : 0.5;
    for (let n = Math.floor(along) - 2; n <= Math.floor(along) + 2; n++) {
      const c = wrapped(n);
      const x = n + shift + about(0, 0.16, chance(c, r, 1));
      const y = row + (r === 0 ? 0 : about(0, 0.13, chance(c, r, 2)));
      const size = about(0.6, 0.14, chance(c, r, 3));
      most = Math.max(most, 1 - Math.hypot(along - x, round - y) / size);
    }
  }
  return most;
}

/** Lines across the back that wander a little, some stronger than others. */
function stripes(along: number, round: number) {
  let most = 0;
  for (let n = Math.floor(along) - 1; n <= Math.floor(along) + 2; n++) {
    const c = wrapped(n);
    const [wide, narrow] = [chance(c, 0, 4), chance(c, 0, 5)].map((share) => about(0, 0.16, share));
    const angle = (round / PATTERN_REPEATS) * TURN;
    const x = n + (wide as number) * Math.cos(angle) + (narrow as number) * Math.cos(angle * 3);
    most = Math.max(most, about(0.92, 0.08, chance(c, 0, 6)) - Math.abs(along - x) / 0.55);
  }
  return most;
}

const bands = (along: number, round: number) =>
  0.5 + 0.5 * Math.cos((along / 2 + 0.03 * Math.cos((round / PATTERN_REPEATS) * TURN * 2)) * TURN);

/** Soft clouds, of two sizes. */
function shades(along: number, round: number) {
  const clouds = (each: number, which: number) => {
    const [x, y] = [along * each, round * each];
    const [left, low] = [Math.floor(x), Math.floor(y)];
    const many = PATTERN_REPEATS * each;
    const spot = (a: number, b: number) => chance(a % many, b % many, which);
    const soft = (t: number) => t * t * (3 - 2 * t);
    const [right, high] = [soft(x - left), soft(y - low)];
    const mix = (a: number, b: number, share: number) => a + (b - a) * share;
    return mix(
      mix(spot(left, low), spot(left + 1, low), right),
      mix(spot(left, low + 1), spot(left + 1, low + 1), right),
      high,
    );
  };
  return clouds(2, 7) * 0.65 + clouds(4, 8) * 0.35;
}

const LAYERS = [spots, stripes, bands, shades];

/** How far this place is inside a spot, a stripe and a band, and how light its skin is, from 0 to 1 each. */
export const patternAt = (along: number, round: number) =>
  LAYERS.map((layer) => Math.max(0, Math.min(1, layer(along, round))));

export function patternPicture(size: number): Uint8Array<ArrayBuffer> {
  const picture = new Uint8Array(size * size * 4);
  const each = PATTERN_REPEATS / size;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++)
      picture.set(
        patternAt((x + 0.5) * each, (y + 0.5) * each).map((value) => Math.round(value * 255)),
        (y * size + x) * 4,
      );
  return picture;
}
