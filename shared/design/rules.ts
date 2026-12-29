import type { Design, Part, PartOf, PartType, Segment } from './format.ts';
import {
  AROUND_LEG,
  AROUND_MIRRORED,
  LEAST_BREATH,
  LEG_SLIMNESS,
  LEG_SPACING,
  MOST_THICK_BEND,
  MOST_WIDTH_STEP,
  NEEDED,
  PARTS,
  type Range,
  SPINE_LENGTH,
  THICK_SEGMENT,
} from './limits.ts';
import type { Problem } from './read.ts';

/** Problems between fields that are each fine alone. Expects every single value to be within its own limits. */
export function brokenRules(design: Design): Problem[] {
  return [...spineProblems(design.spine), ...partProblems(design), ...breathProblems(design)];
}

export const spineLength = (spine: Segment[]) => spine.reduce((sum, s) => sum + s.length, 0);

export const mostBend = (s: Segment, usual: number) =>
  s.width > s.length * THICK_SEGMENT ? MOST_THICK_BEND : usual;

export const mostWidthBeside = (neighbor: Segment | undefined) =>
  neighbor ? Math.floor(neighbor.width * MOST_WIDTH_STEP) : Number.POSITIVE_INFINITY;

export const mostLegWidth = (length: number) => Math.floor(length / LEG_SLIMNESS);

export const aroundLimits = (type: PartType): Range =>
  type === 'leg' ? AROUND_LEG : AROUND_MIRRORED;

export const footOf = (leg: Part, parts: Part[]) =>
  parts.find((part) => part.type === 'foot' && part.on === leg.id);

/** Percent of the spine that must lie between two pairs of legs. */
export function leastLegGap(a: Part, b: Part, { parts, spine }: Pick<Design, 'parts' | 'spine'>) {
  // A leg without a foot stands on its own end.
  const feet = [a, b].reduce((sum, leg) => sum + (footOf(leg, parts)?.length ?? leg.width), 0);
  const gap = Math.max(
    (a.width + b.width) * LEG_SPACING.widths,
    Math.min(a.length, b.length) * LEG_SPACING.shorterLeg,
    feet * LEG_SPACING.feet,
  );
  return Math.ceil(gap / spineLength(spine));
}

export function legsFromRumpToHead(parts: Part[]): PartOf<'leg'>[] {
  return parts.filter((part) => part.type === 'leg').sort((a, b) => a.along - b.along);
}

/** Looked up by what a part sits on. The spine is not a part, so it is never found. */
export type PartsById = Map<Part['on'], Part>;

/** How many of this part the finished body has: twins, and one for every twin of what it sits on. */
export function copies(part: Part, byId: PartsById): number {
  const parent = byId.get(part.on);
  return (part.mirrored ? 2 : 1) * (parent ? copies(parent, byId) : 1);
}

/** `parent` is undefined for a part that sits on the spine. */
export const canSitOn = (part: Part, parent: Part | undefined) =>
  PARTS[part.type].on.includes(parent ? parent.type : 'spine');

function spineProblems(spine: Segment[]): Problem[] {
  const problems: Problem[] = [];
  const length = spineLength(spine);
  if (length < SPINE_LENGTH.min) problems.push({ at: 'spine', why: 'too-short' });
  if (length > SPINE_LENGTH.max) problems.push({ at: 'spine', why: 'too-long' });
  spine.forEach((s, i) => {
    if (s.width > Math.min(mostWidthBeside(spine[i - 1]), mostWidthBeside(spine[i + 1])))
      problems.push({ at: `spine.${i}.width`, why: 'too-wide-for-neighbor' });
    if (Math.abs(s.bend) > mostBend(s, Number.POSITIVE_INFINITY))
      problems.push({ at: `spine.${i}.bend`, why: 'too-thick-to-bend' });
  });
  return problems;
}

function partProblems(design: Design): Problem[] {
  const { parts } = design;
  const attachment = attachmentProblems(parts);
  // Counting and spacing follow the attachments, so they only make sense once those are sound.
  if (attachment.length > 0) return attachment;
  const problems: Problem[] = [];
  const byId: PartsById = new Map(parts.map((part) => [part.id, part]));
  const count = new Map<PartType, number>();
  for (const part of parts) count.set(part.type, (count.get(part.type) ?? 0) + copies(part, byId));
  for (const [type, number] of count)
    if (number > PARTS[type].most) problems.push({ at: 'parts', why: `too-many-${type}` });
  for (const type of NEEDED)
    if (!count.has(type)) problems.push({ at: 'parts', why: `needs-${type}` });

  parts.forEach((part, i) => {
    if (part.type === 'leg' && part.width > mostLegWidth(part.length))
      problems.push({ at: `parts.${i}.width`, why: 'too-thick-to-fold' });
  });
  const legs = legsFromRumpToHead(parts);
  legs.forEach((leg, i) => {
    const behind = legs[i - 1];
    if (behind && leg.along - behind.along < leastLegGap(behind, leg, design))
      problems.push({ at: `parts.${parts.indexOf(leg)}.along`, why: 'legs-too-close' });
  });
  return problems;
}

function attachmentProblems(parts: Part[]): Problem[] {
  const problems: Problem[] = [];
  const byId: PartsById = new Map();
  parts.forEach((part, i) => {
    if (byId.has(part.id)) problems.push({ at: `parts.${i}.id`, why: 'repeated-id' });
    else byId.set(part.id, part);
  });
  const taken = new Set<string>();
  parts.forEach((part, i) => {
    const add = (field: keyof Part, why: string) =>
      problems.push({ at: `parts.${i}.${field}`, why });
    const parent = byId.get(part.on);
    if (part.on !== 'spine' && !parent) add('on', 'no-such-part');
    else if (!canSitOn(part, parent)) add('on', 'wrong-place');

    const { single, twin } = PARTS[part.type];
    const place = `${part.type} on ${part.on}`;
    if (single && taken.has(place)) add('on', 'too-many');
    taken.add(place);

    const around = aroundLimits(part.type);
    if (twin === 'always' && !part.mirrored) add('mirrored', 'needs-twin');
    else if (twin === 'never' && part.mirrored) add('mirrored', 'no-twin');
    else if (part.mirrored && (part.around < around.min || part.around > around.max))
      add('around', 'too-near-middle');
  });
  return problems;
}

function breathProblems({ organs }: Design): Problem[] {
  return Math.max(organs.lungs, organs.gills) < LEAST_BREATH
    ? [{ at: 'organs.lungs', why: 'cannot-breathe' }]
    : [];
}
