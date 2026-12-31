import type { Color } from '@terrain/shared/design/format.ts';
import { clamp, type Point } from '@terrain/shared/movement/point.ts';
import type { Backbone, Knot, LitPart } from '../backbone.ts';
import { blend, deeper, litUp } from '../paint.ts';
import { dot, minus, mixPoints, size, smoothly } from '../point.ts';
import type { Paint, Ring, Skin } from '../surface.ts';

/** Skin gets no smaller than this for its pattern, as a share of the thickest part, or tips would get endless spots. */
const THINNEST = 0.25;
/** A round end is this wide for its pattern, as a share of where it begins. */
const ROUND_END = 0.7;

/** How far from the middle of a leg spots begin, and how far on they are whole, for its thickness. */
const FREE = 1.2;

/** The three colors of a body. */
export interface Tones {
  back: Paint;
  flank: Paint;
  belly: Paint;
}
export const tonesOf = (flank: Paint, belly: Paint): Tones => ({
  back: deeper(flank),
  flank,
  belly,
});

/**
 * The color this far round a body, from the back (0) to the belly (1). Players see their creature from behind and above,
 * so only a narrow line along the back is darker, and the rest is the color they chose.
 */
export function toneAt({ back, flank, belly }: Tones, round: number): Paint {
  if (round < 0.5) return blend(back, flank, smoothly((round - 0.02) / 0.2));
  return blend(flank, belly, smoothly((round - 0.52) / 0.27));
}

/** How much of a pattern shows this far round a body. Spots get smaller towards the belly, and stripes end in a point. */
export function patternRound(pattern: Color['pattern'], round: number) {
  if (pattern === 'spots') return 1 - smoothly((round - 0.5) / 0.35);
  if (pattern === 'stripes') return 1 - clamp((round - 0.15) / 0.65, 0, 1);
  return 1;
}

export interface BodyLook {
  color: Color;
  tones: Tones;
  lit?: LitPart | undefined;
  /** Where legs leave the body, and how thick they are there. */
  hips: { at: Point; radius: number }[];
  /** The color of a face that is as pale as age makes this one, and how pale it is there. */
  pale?: { color: Paint; share: number } | undefined;
}

/** What the skin looks like everywhere from the tail to the nose. */
export class BodySkin {
  readonly #rings: Ring[];
  readonly #along: number[];
  /** For each ring, what it belongs to, how far it is towards the nose, and how much of the pattern it has. */
  readonly #parts: LitPart[];
  readonly #toNose: number[];
  readonly #patterned: number[];
  /** How far it is from the very tips, where all colors meet in one point, from 0 to 1. */
  readonly #open: number[];
  readonly #look: BodyLook;

  /** `rings` are those of the backbone, with `cap` more at each end. */
  constructor(rings: Ring[], { parts, knots, places }: Backbone, cap: number, look: BodyLook) {
    this.#rings = rings;
    this.#look = look;
    const alongs = alongKnots(knots);
    const last = places.length - 1;
    const wide = thickness(knots);
    const roundEnd = (knot: Knot) => knot.radius / (Math.PI * ROUND_END * wide(knot));
    const headAt = parts.indexOf('head');
    const each = rings.map((_, ring) => {
      const at = ring - cap;
      const inside = clamp(at, 0, last);
      // How far round the end it is, as an angle.
      const beyond = (Math.abs(at - inside) / cap) * (Math.PI / 2);
      const place = places[inside] as number;
      return {
        along:
          alongAt(knots, alongs, place) +
          Math.sign(at) * beyond * roundEnd(knots[at < 0 ? 0 : knots.length - 1] as Knot),
        part: parts[inside] as LitPart,
        open: Math.cos(beyond),
        toNose: clamp((inside - headAt) / (last - headAt), 0, 1),
        // The face stays free, and so does the very tip of the tail.
        patterned:
          at < 0
            ? Math.cos(beyond)
            : 1 - smoothly((place - headKnot(knots)) / (knots.length - 1 - headKnot(knots)) / 0.55),
      };
    });
    this.#along = each.map(({ along }) => along);
    this.#parts = each.map(({ part }) => part);
    this.#open = each.map(({ open }) => open);
    this.#toNose = each.map(({ toNose }) => toNose);
    this.#patterned = each.map(({ patterned }) => patterned);
  }

  at(ring: number, round: number, at?: Point): Skin {
    const { color, tones, lit, pale } = this.#look;
    let tone = blend(tones.flank, toneAt(tones, round), smoothly(this.#open[ring] as number));
    if (pale) tone = blend(tone, pale.color, smoothly(this.#toNose[ring] as number) * pale.share);
    return {
      color: lit !== undefined && this.#parts[ring] === lit ? litUp(tone) : tone,
      onBody: [this.#along[ring] as number, round],
      pattern:
        (this.#patterned[ring] as number) *
        patternRound(color.pattern, round) *
        (at ? this.#besideHips(at) : 1),
    };
  }

  /**
   * Round each leg, the skin is free of spots. A leg moves over the body, and would cut them in two. Stripes and bands
   * just go on behind it.
   */
  #besideHips(at: Point) {
    if (this.#look.color.pattern !== 'spots') return 1;
    let shows = 1;
    for (const hip of this.#look.hips)
      shows = Math.min(shows, smoothly((size(minus(at, hip.at)) / hip.radius - FREE) / FREE));
    return shows;
  }

  /** The skin nearest to a place, and how far outside the body that place is. The head is left out: no leg grows there. */
  nearest(place: Point): { skin: Skin; away: number } {
    let best = { away: Number.POSITIVE_INFINITY, ring: 0, share: 0 };
    const neck = this.#parts.indexOf('head');
    for (let ring = 0; ring < neck; ring++) {
      const [a, b] = [this.#rings[ring], this.#rings[ring + 1]] as [Ring, Ring];
      const line = minus(b.at, a.at);
      const share = clamp(dot(minus(place, a.at), line) / (dot(line, line) || 1), 0, 1);
      const away =
        size(minus(place, mixPoints(a.at, b.at, share))) - a.radius - (b.radius - a.radius) * share;
      if (away < best.away) best = { away, ring, share };
    }
    const { ring, share, away } = best;
    const [a, b] = [this.#rings[ring], this.#rings[ring + 1]] as [Ring, Ring];
    const out = minus(place, mixPoints(a.at, b.at, share));
    const up = mixPoints(a.up, b.up, share);
    const side = mixPoints(a.side, b.side, share);
    const round = Math.atan2(Math.abs(dot(out, side)), dot(out, up)) / Math.PI;
    const [here, next] = [this.at(ring, round, place), this.at(ring + 1, round, place)];
    const [from, to] = [this.#along[ring], this.#along[ring + 1]] as [number, number];
    return {
      away,
      skin: {
        color: blend(here.color, next.color, share),
        onBody: [from + (to - from) * share, round],
        pattern: (here.pattern ?? 0) + ((next.pattern ?? 0) - (here.pattern ?? 0)) * share,
      },
    };
  }
}

const headKnot = (knots: Knot[]) => knots.findIndex(({ part }) => part === 'head');

/** How thick the skin's pattern takes the body to be at each knot. */
function thickness(knots: Knot[]) {
  const least = Math.max(...knots.map(({ radius }) => radius)) * THINNEST;
  return (knot: Knot) => Math.max(least, knot.radius);
}

/**
 * How far along the skin each knot is, from the middle of the back. The same for every fineness, so that nothing moves
 * on the skin when a body comes nearer.
 */
function alongKnots(knots: Knot[]): number[] {
  const wide = thickness(knots);
  const alongs = [0];
  for (let i = 1; i < knots.length; i++)
    alongs.push((alongs[i - 1] as number) + stretchOf(knots, i - 1, 1, wide));
  const back = knots.flatMap(({ part }, i) => (part === 'body' ? [i] : []));
  // What a player pulls at grows on both sides of the middle, which stays.
  const middle = ((back[0] as number) + (back.at(-1) as number) + 1) / 2;
  const whole = Math.floor(middle);
  const from = (alongs[whole] as number) + stretchOf(knots, whole, middle - whole, wide);
  return alongs.map((along) => along - from);
}

function alongAt(knots: Knot[], alongs: number[], place: number) {
  const whole = Math.min(Math.floor(place), knots.length - 1);
  return (alongs[whole] as number) + stretchOf(knots, whole, place - whole, thickness(knots));
}

/** How far it is along the skin from one knot to this share of the way to the next, on a body that narrows evenly. */
function stretchOf(knots: Knot[], i: number, share: number, wide: (knot: Knot) => number) {
  const [a, b] = [knots[i], knots[i + 1]];
  if (!a || !b || share === 0) return 0;
  const long = size(minus(b.at, a.at));
  const [from, to] = [wide(a), wide(b)];
  const grows = to - from;
  if (Math.abs(grows) < from * 1e-4) return (long * share) / (from * Math.PI);
  return (long * Math.log((from + grows * share) / from)) / (grows * Math.PI);
}
