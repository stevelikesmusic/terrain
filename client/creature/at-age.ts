import type { Age } from '@terrain/shared/biology/age.ts';
import type { Design, Part, Segment } from '@terrain/shared/design/format.ts';
import { spineLength } from '@terrain/shared/design/rules.ts';
import tuningFile from '@terrain/shared/tuning/tuning.json' with { type: 'json' };
import { clamp } from '@terrain/shared/movement/point.ts';
import { type Pose, stanceOf } from '@terrain/shared/movement/stance.ts';
import { heightsOf } from './heights.ts';
import { mix } from './numbers.ts';

/*
 * How a creature looks at each age. A design is of the adult. This makes the body to draw of it, which is no design to
 * save: its sizes need not be whole, or within the limits.
 */

const { age, babyLook, elderLook } = tuningFile;
/** From here on, as a percentage of the back, it is neck. Behind front legs that stand further ahead, it is not. */
const NECK_FROM = { onLegs: 60, withoutLegs: 80, aheadOfLegs: 10 };

/** A body to draw. Without a pale face, any design is one. */
export interface AgedBody extends Design {
  /** How pale it is round its face, from 0 to 1. */
  paleFace?: number;
  /** The creature that it grows up to. Left out, it is that one. */
  grown?: Design;
}

/** The body of this design at this age. */
export function atAge(design: Design, now: Age): AgedBody {
  const young = 1 - clamp((now.size - age.hatchSize.value) / (1 - age.hatchSize.value), 0, 1);
  const old = oldness(now);
  if (young === 0 && old === 0) return design;
  /** What a share of a newborn is at this age. It goes evenly to that of an adult, which is 1. */
  const still = ({ value }: { value: number }) => now.size * mix(1, value, young);
  const spine = shorterNeck(design, still(babyLook.neck), now.size);
  const head = still(babyLook.head);
  const eyes = head * mix(1, babyLook.eyes.value, young);
  const snout = head * mix(1, babyLook.snout.value, young);
  const feet = still(babyLook.feet);
  const sizes: Record<Part['type'], [length: number, width: number]> = {
    head: [head, head],
    mouth: [snout, head],
    teeth: [snout, snout],
    eye: [eyes, eyes],
    ear: [head, head],
    horn: [still(babyLook.buds), now.size],
    tail: [still(babyLook.tail), now.size],
    fin: [now.size, now.size],
    leg: [now.size, still(babyLook.thickLegs)],
    foot: [feet, feet],
    claws: [feet, feet],
  };
  const moved = movedAlong(design.spine, spine);
  const parts = design.parts.map((part) => {
    const [long, wide] = sizes[part.type];
    const along = part.on === 'spine' ? moved(part.along) : part.along;
    return { ...part, along, length: part.length * long, width: part.width * wide };
  });
  const body = {
    ...{ ...design, spine, parts, grown: design },
    ...(old > 0 && { paleFace: old * elderLook.paleFace.value }),
  };
  const wished = mix(1, babyLook.legs.value, young) * mix(1, elderLook.legs.value, old);
  return withLegs(body, longEnough(design, body, now.size, wished));
}

const withLegs = <B extends Design>(body: B, share: number): B => ({
  ...body,
  parts: body.parts.map((part) =>
    part.type === 'leg' ? { ...part, length: part.length * share } : part,
  ),
});

/** Legs keep room to step, of this share of the shortest one, unless the grown creature has less itself. */
const ROOM = 0.1;
/** No legs get longer than this for the size of the body, as a share of the grown ones. */
const LONGEST_LEGS = 1.6;
/** How exactly that length is found: each look halves what is left. */
const LOOKS = 12;

/**
 * How long the legs of this body are, as a share of the grown ones for its size: as wished, or longer if it couldn't
 * stand on them. A body close to the ground has none to spare, and the big head of a baby may hang below its belly.
 */
function longEnough(design: Design, body: Design, size: number, wished: number): number {
  const stance = stanceOf(design);
  if (stance.carriedBy === 'belly') return wished;
  const { tilt } = stance.poses[0] as Pose;
  const lengths = design.parts.flatMap(({ type, length }) => (type === 'leg' ? [length] : []));
  const grown = heightsOf(design, tilt, stance.legs);
  const room = Math.min(grown.most - grown.least, (Math.min(...lengths) / 1000) * ROOM) * size;
  const isEnough = (share: number) => {
    const { least, reach } = heightsOf(withLegs(body, share), tilt, stance.legs);
    return reach(least + room);
  };
  if (isEnough(wished)) return wished;
  let [short, enough] = [wished, LONGEST_LEGS];
  for (let look = 0; look < LOOKS; look++) {
    const middle = (short + enough) / 2;
    if (isEnough(middle)) enough = middle;
    else short = middle;
  }
  return enough;
}

/** From 0 for an adult to 1 at the very end of its life: how much of its pace age has taken. */
function oldness({ stage, size, pace }: Age): number {
  if (stage !== 'elder' || age.elderPace.value === 1) return 0;
  return clamp((1 - pace / Math.sqrt(size)) / (1 - age.elderPace.value), 0, 1);
}

function shorterNeck({ spine, parts }: Design, neck: number, back: number): Segment[] {
  const legs = parts.filter(({ type }) => type === 'leg').map(({ along }) => along);
  const from =
    legs.length === 0
      ? NECK_FROM.withoutLegs
      : Math.max(NECK_FROM.onLegs, Math.max(...legs) + NECK_FROM.aheadOfLegs);
  const all = spineLength(spine);
  let before = 0;
  return spine.map((segment) => {
    const middle = ((before + segment.length / 2) / all) * 100;
    before += segment.length;
    const long = middle > from ? neck : back;
    return { ...segment, length: segment.length * long, width: segment.width * back };
  });
}

/** Where what sits this far along one back is on the other, whose segments have other lengths. */
function movedAlong(was: Segment[], is: Segment[]) {
  const [long, longNow] = [spineLength(was), spineLength(is)];
  return (along: number) => {
    let left = (along / 100) * long;
    let at = 0;
    for (const [i, { length }] of was.entries()) {
      const share = Math.min(1, left / length);
      at += share * (is[i] as Segment).length;
      left -= length;
      if (left <= 0) break;
    }
    return (at / longNow) * 100;
  };
}
