import type { Age } from '@terrain/shared/biology/age.ts';
import type { Design, Part, Segment } from '@terrain/shared/design/format.ts';
import { spineLength } from '@terrain/shared/design/rules.ts';
import tuningFile from '@terrain/shared/tuning/tuning.json' with { type: 'json' };
import { clamp } from '@terrain/shared/movement/point.ts';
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
    leg: [still(babyLook.legs) * mix(1, elderLook.legs.value, old), still(babyLook.thickLegs)],
    foot: [feet, feet],
    claws: [feet, feet],
  };
  const moved = movedAlong(design.spine, spine);
  const parts = design.parts.map((part) => {
    const [long, wide] = sizes[part.type];
    const along = part.on === 'spine' ? moved(part.along) : part.along;
    return { ...part, along, length: part.length * long, width: part.width * wide };
  });
  return { ...design, spine, parts, ...(old > 0 && { paleFace: old * elderLook.paleFace.value }) };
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
