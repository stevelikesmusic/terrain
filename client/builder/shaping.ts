import type { Design, Part, PartOf } from '@terrain/shared/design/format.ts';
import {
  LEG_SLIMNESS,
  PART_ID,
  PARTS,
  PERCENT,
  SPINE_LENGTH,
} from '@terrain/shared/design/limits.ts';
import { nearestValid } from '@terrain/shared/design/nearest.ts';
import { leastLegGap, legsFromRumpToHead, spineLength } from '@terrain/shared/design/rules.ts';
import {
  besideHip,
  COMFORTABLE,
  hipOf,
  type Limb,
  limbsOf,
  stanceOf,
} from '@terrain/shared/movement/stance.ts';
import { mostTailWidth, trunkAt } from '@terrain/shared/movement/trunk.ts';

// Everything a player can do to a body. Each gives a new, valid design, and leaves the one it was given alone. Sizes
// are millimetres. A pull always starts from the design it began with, so pulling back undoes it exactly.

/** Why a part went no further, for the screen to say in its own words. */
export type Stopped =
  | 'longest'
  | 'shortest'
  | 'widest'
  | 'thinnest'
  | 'next to legs'
  | 'end of body'
  /** A tail that would be thicker than where it grows from. */
  | 'as thick as its body'
  /** It takes all the growth a new creature may use. */
  | 'all grown';

export interface Shaped {
  design: Design;
  stopped?: Stopped | undefined;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const valid = (draft: Design) => nearestValid(draft).design;
const legsOf = (design: Design) => legsFromRumpToHead(design.parts);
const legOf = (design: Design, id: number) => legsOf(design).find((leg) => leg.id === id);
const withLeg = (design: Design, id: number, change: Partial<PartOf<'leg'>>): Design => ({
  ...design,
  parts: design.parts.map((part) =>
    part.id === id && part.type === 'leg' ? { ...part, ...change } : part,
  ),
});

/** Legs get no thicker than this by growing. */
const USUAL_LEG_WIDTH = 140;

/**
 * How thick a leg is after growing by this much. Short legs and crowded ones have to be thin, and nobody can make them
 * thicker by hand, so they fill out again as they get room.
 */
const filledOut = (width: number, by: number) =>
  Math.round(Math.max(width, Math.min(USUAL_LEG_WIDTH, width + by / LEG_SLIMNESS)));

/** Makes the whole body longer or shorter. */
export function stretch(design: Design, by: number): Shaped {
  const before = spineLength(design.spine);
  const wish = before + by;
  const total = clamp(wish, SPINE_LENGTH.min, SPINE_LENGTH.max);
  const spine = design.spine.map((segment) => ({
    ...segment,
    length: Math.round((segment.length * total) / before),
  }));
  const parts = design.parts.map((part) =>
    part.type === 'leg' ? { ...part, width: filledOut(part.width, total - before) } : part,
  );
  const after = valid({ ...design, spine, parts });
  const got = spineLength(after.spine);
  // Every segment is rounded to a whole millimetre.
  const isShort = Math.abs(got - wish) > spine.length;
  const stopped = isShort ? (got < wish ? 'longest' : 'shortest') : undefined;
  return { design: after, stopped };
}

/** How far around the spot a pull is felt, as a share of the body's length. */
const FELT_NEAR = 0.15;

/** Makes the body wider and deeper around the spot this share of the way from the rump to the head. */
export function fatten(design: Design, share: number, by: number): Shaped {
  const total = spineLength(design.spine);
  let start = 0;
  const middles = design.spine.map(({ length }) => {
    start += length;
    return (start - length / 2) / total;
  });
  const apart = middles.map((middle) => Math.abs(middle - share));
  const nearest = apart.indexOf(Math.min(...apart));
  const spine = design.spine.map((segment, i) => {
    // Whatever was pulled gets all of it, even in the middle between two segments.
    const far = (apart[i] as number) - (apart[nearest] as number);
    return { ...segment, width: segment.width + by * Math.exp(-((far / FELT_NEAR) ** 2)) };
  });
  const after = valid({ ...design, spine });
  const wish = spine[nearest]?.width ?? 0;
  const got = after.spine[nearest]?.width ?? 0;
  const stopped = Math.abs(got - wish) > 1 ? (got < wish ? 'widest' : 'thinnest') : undefined;
  return { design: after, stopped };
}

/** One size of the head or the tail. */
export type Size = ['head' | 'tail', 'length' | 'width'];

/** Makes the head or the tail longer, shorter, wider or thinner, and nothing else. */
export function resize(design: Design, [type, field]: Size, by: number): Shaped {
  const part = design.parts.find((one) => one.type === type);
  if (!part) return { design };
  const { min, max } = PARTS[type][field];
  // A thicker tail would not be seen, and a pull has to show from its first pixel on.
  const seen = type === 'tail' && field === 'width' ? mostTailWidth(design) : max;
  const most = Math.max(min, Math.min(max, seen));
  const wish = Math.round(Math.min(part[field], most) + by);
  const size = clamp(wish, min, most);
  const parts = design.parts.map((one) => (one === part ? { ...one, [field]: size } : one));
  return { design: valid({ ...design, parts }), stopped: whyNot() };

  function whyNot(): Stopped | undefined {
    if (size === wish) return undefined;
    if (size < wish && most < max) return 'as thick as its body';
    if (field === 'length') return size < wish ? 'longest' : 'shortest';
    return size < wish ? 'widest' : 'thinnest';
  }
}

export type HeadStyle = PartOf<'head'>['style'];

/** Gives the head another style. It keeps its size. */
export const withHead = (design: Design, style: HeadStyle): Design =>
  valid({
    ...design,
    parts: design.parts.map((part) => (part.type === 'head' ? { ...part, style } : part)),
  });

/** Moves a pair of legs towards the head, or back. It stops at the next pair rather than push it along. */
export function slideLegs(design: Design, id: number, by: number): Shaped {
  const legs = legsOf(design);
  const i = legs.findIndex((leg) => leg.id === id);
  const leg = legs[i];
  if (!leg) return { design };
  const [behind, ahead] = [legs[i - 1], legs[i + 1]];
  const least = behind ? behind.along + leastLegGap(behind, leg, design) : PERCENT.min;
  const most = ahead ? ahead.along - leastLegGap(leg, ahead, design) : PERCENT.max;
  const wish = Math.round(leg.along + (by / spineLength(design.spine)) * 100);
  const along = clamp(wish, least, most);
  const neighbor = wish < along ? behind : ahead;
  const stopped = along === wish ? undefined : neighbor ? 'next to legs' : 'end of body';
  return { design: valid(withLeg(design, id, { along })), stopped };
}

export function lengthenLegs(design: Design, id: number, by: number): Shaped {
  const leg = legOf(design, id);
  if (!leg) return { design };
  const wish = Math.round(leg.length + by);
  const after = valid(withLeg(design, id, { length: wish, width: filledOut(leg.width, by) }));
  const got = legOf(after, id)?.length ?? wish;
  const stopped = got === wish ? undefined : got < wish ? 'longest' : 'shortest';
  return { design: after, stopped };
}

/** For a body without legs. Others get more of what they have. */
const FIRST_LEG = { length: 430, width: 110, around: 108, knee: 50, hardness: 30 };
const FIRST_FOOT = { style: 'paw', length: 150, width: 130, hardness: 30 } as const;
/** Places to try for a new pair, in percent. Those at the very ends look odd. */
const PLACES = Array.from({ length: 17 }, (_, i) => 10 + i * 5);

/** Adds a pair of legs that reaches the ground, in the widest gap there is. Undefined when no more fit on a body. */
export function addLegs(design: Design): { design: Design; id: number } | undefined {
  const legs = legsOf(design);
  if ((legs.length + 1) * 2 > PARTS.leg.most) return undefined;
  const [id, footId] = freeIds(design.parts);
  const like = legs.at(-1);
  const foot = like && design.parts.find((part) => part.type === 'foot' && part.on === like.id);
  const newFoot: Part = {
    ...(foot?.type === 'foot' ? foot : FIRST_FOOT),
    type: 'foot',
    id: footId,
    on: id,
    along: 100,
    around: 0,
    mirrored: false,
  };
  const put = (along: number) => {
    const { length, width, around, knee, hardness } = like ?? FIRST_LEG;
    const newLeg: Part = {
      ...{ id, type: 'leg', style: 'plain', on: 'spine', mirrored: true },
      ...{ along, length, width, around, knee, hardness },
    };
    return reachAgain(valid({ ...design, parts: [...design.parts, newLeg, newFoot] }), id);
  };

  /** Alone, legs belong in the middle, where they can carry the body. */
  const roomAt = (along: number) =>
    legs.length === 0
      ? -Math.abs(along - 50)
      : Math.min(...legs.map((leg) => Math.abs(leg.along - along)));
  const places = PLACES.toSorted((a, b) => roomAt(b) - roomAt(a));
  const tried = places.slice(0, 1).map(put);
  if (!standsOn(tried[0] as Design, id)) tried.push(...places.slice(1).map(put));
  const best = tried.find((one) => standsOn(one, id)) ?? (tried[0] as Design);
  return { design: best, id };
}

function freeIds(parts: Part[]): [number, number] {
  const taken = new Set(parts.map(({ id }) => id));
  const free: number[] = [];
  for (let id = PART_ID.min; free.length < 2; id++) if (!taken.has(id)) free.push(id);
  return free as [number, number];
}

/** Removes a pair of legs, and everything on it. */
export function removeLegs(design: Design, id: number): Design {
  const gone = new Set<Part['on']>([id]);
  // Feet sit on legs, and claws on feet.
  for (let i = 0; i < 2; i++)
    for (const part of design.parts) if (gone.has(part.on)) gone.add(part.id);
  return valid({ ...design, parts: design.parts.filter((part) => !gone.has(part.id)) });
}

export function standsOn(design: Design, id: number): boolean {
  const stance = stanceOf(design);
  return stance.carriedBy === 'legs' && stance.legs.includes(id);
}

/** Steps to look for a length that reaches, in millimetres. */
const TRY_EVERY = 100;

/** Gives this pair a length that reaches the ground, if it doesn't already. If none does, it stays as it is. */
export function reachAgain(design: Design, id: number): Design {
  const leg = legOf(design, id);
  if (!leg || standsOn(design, id)) return design;
  const { min, max } = PARTS.leg.length;
  const lengths = [likelyLength(design, id)];
  for (let by = TRY_EVERY; by < max; by += TRY_EVERY)
    lengths.push(leg.length + by, leg.length - by);
  for (const length of lengths) {
    if (length < min || length > max) continue;
    const reaching = valid(withLeg(design, id, { length }));
    if (standsOn(reaching, id)) return reaching;
  }
  return design;
}

/** How long this pair has to be to stand at ease under the body as it stands on its other legs. */
function likelyLength(design: Design, id: number): number {
  const limb = limbsOf(design).find((one) => one.id === id) as Limb;
  const stance = stanceOf(design);
  const { tilt, height } = (stance.carriedBy === 'legs' && stance.poses[0]) || {
    tilt: 0,
    height: 0,
  };
  const hip = hipOf(trunkAt(design, tilt, height), limb);
  const foot = besideHip(limb, hip);
  return Math.round((Math.hypot(foot.x - hip.x, foot.y - hip.y) / COMFORTABLE) * 1000);
}

const partsOfColor = (color: string) =>
  [1, 3, 5].map((at) => Number.parseInt(color.slice(at, at + 2), 16));
const colorOf = (parts: number[]) =>
  `#${parts.map((value) => Math.round(value).toString(16).padStart(2, '0')).join('')}`;

/** Colors nearer to each other than this can't be told apart well enough for a pattern. */
const TOO_ALIKE = 90;

/** The color of a pattern on this base: the one it has, or a darker or paler one where that can't be seen. */
export function accentFor(base: string, own: string): string {
  const parts = partsOfColor(base);
  const apart = Math.hypot(...partsOfColor(own).map((value, i) => value - (parts[i] as number)));
  if (apart >= TOO_ALIKE) return own;
  // On a dark color a paler pattern shows, and on any other a darker one.
  const isDark = Math.max(...parts) < 150;
  return colorOf(parts.map((value) => (isDark ? value + (255 - value) * 0.6 : value * 0.45)));
}

/** The creature's own color, and a paler one for its belly. Its pattern stays, in a color that shows on the new one. */
export function paint(design: Design, base: string, own = design.color.accent): Design {
  const belly = colorOf(partsOfColor(base).map((value) => value + (255 - value) * 0.65));
  const accent = design.color.pattern === 'plain' ? base : accentFor(base, own);
  return valid({ ...design, color: { ...design.color, base, belly, accent } });
}
