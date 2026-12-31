import { PATTERNS } from '@terrain/shared/design/format.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import type { AgedBody } from '../at-age.ts';
import type { LitPart } from '../backbone.ts';
import { bodyShape } from '../body-shape.ts';
import type { Detail } from '../fineness.ts';
import { linear } from '../paint.ts';
import { PATTERN_REPEATS } from './pattern-picture.ts';
import { restPose } from './rest-pose.ts';

/**
 * All that a body wears: what each corner of it looks like, whatever the body does. It is made once for a design, and
 * again only when that changes, so a creature that moves takes its skin along.
 */
export interface Dress {
  color: Float32Array;
  /** The color of the pattern, and which one it is, by its number among `PATTERNS`. */
  accent: Float32Array;
  /** Where in the picture of patterns each corner is, on the body and on the leg. */
  chart: Float32Array;
  /** How much of the pattern shows, how much it is a leg, how much its grain stands out, and how coarse that is. */
  marks: Float32Array;
  /** Where the corner is on the grain of the skin, and which way it faces there. */
  place: Float32Array;
  facing: Float32Array;
}
export const NUMBERS: Record<keyof Dress, number> = {
  ...{ color: 3, accent: 4, chart: 4, marks: 4, place: 3, facing: 3 },
};

/** How large a spot is, as a share of the way from the back to the belly, for the smallest pattern and the largest. */
const SPOT = { least: 0.13, most: 0.62 };
/** How often the picture of the grain is repeated in each metre, and how far it stands out. */
const GRAIN = {
  skin: { perMetre: 3.6, stands: 1 },
  fur: { perMetre: 3.6, stands: 1 },
  scales: { perMetre: 1.7, stands: 1.5 },
};

/** `volumes` are the pieces as they are drawn, from which the dress takes only which legs come first. */
export function dressOf(
  design: AgedBody,
  volumes: Volume[],
  detail: Detail,
  chosen?: number,
  lit?: LitPart,
): Dress {
  const shape = bodyShape(design, inTheOrderOf(volumes, restPose(design)), detail, chosen, lit);
  // All that is on the skin has its place on the grown body, so nothing slides about while a creature grows up.
  const { grown = design } = design;
  const laidOut =
    grown === design
      ? shape
      : bodyShape(grown, inTheOrderOf(volumes, restPose(grown), false), detail);
  const { charts, marks } = laidOut.skin;
  const corners = shape.positions.length / 3;
  const { accent, pattern, patternSize } = design.color;
  const spot = SPOT.least + (SPOT.most - SPOT.least) * (patternSize / 100) ** 1.3;
  const { perMetre, stands } = GRAIN[design.covering.type];
  const size = (design.spine[0]?.width ?? 1) / (grown.spine[0]?.width ?? 1);
  const each = <T>(value: (corner: number) => T[]) =>
    Array.from({ length: corners }, (_, i) => value(i)).flat() as number[];
  const worn = [...linear(accent), PATTERNS.indexOf(pattern)];
  return {
    color: shape.colors.slice(),
    accent: new Float32Array(each(() => worn)),
    chart: charts.map((value) => value / spot / PATTERN_REPEATS),
    marks: new Float32Array(
      each((i) => {
        const [shows = 0, leg = 0, isSkin = 0] = marks.subarray(i * 3, i * 3 + 3);
        return [shows, leg, isSkin * stands * size, 1 / perMetre];
      }),
    ),
    place: laidOut.positions.map((value) => value * perMetre),
    facing: laidOut.normals.slice(),
  };
}

/** Legs are drawn in the order of their pieces, which has to be the same for the body and for what it wears. */
function inTheOrderOf(drawn: Volume[], pieces: Volume[], asDrawn = true): Volume[] {
  const order = new Map([...new Set(drawn.map(({ limb }) => limb))].map((limb, i) => [limb, i]));
  const head = drawn.find(({ of }) => of === 'head');
  return pieces
    .filter(({ limb }) => order.has(limb))
    .toSorted((a, b) => (order.get(a.limb) ?? 0) - (order.get(b.limb) ?? 0))
    .map((piece) => (asDrawn && piece.of === 'head' && head ? headLike(piece, head) : piece));
}

/** A snout that is still growing has fewer rings than a whole one, so the head is the one that is drawn now. */
function headLike(rest: Volume, { from, to, ...now }: Volume): Volume {
  const long = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
  return { ...rest, ...now, from: rest.from, to: { ...rest.from, z: rest.from.z + long } };
}
