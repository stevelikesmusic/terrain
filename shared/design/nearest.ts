import type { Design, Part, PartOf, PartType, Segment } from './format.ts';
import {
  AROUND,
  KNEE,
  LEAST_BREATH,
  LEG_SPACING,
  MOST_PARTS,
  NEEDED,
  ORGANS,
  PART_ID,
  PARTS,
  PERCENT,
  type Range,
  SEGMENT,
  SPINE_LENGTH,
  SPINE_SEGMENTS,
} from './limits.ts';
import { isHexColor } from './read.ts';
import {
  aroundLimits,
  canSitOn,
  copies,
  footOf,
  leastLegGap,
  legsFromRumpToHead,
  mostBend,
  mostLegWidth,
  mostWidthBeside,
  type PartsById,
} from './rules.ts';

/** What a change was made to. Segments are counted from the rump, starting at 0. */
export type Changed =
  { segment: number } | { part: number; type: PartType } | 'covering' | 'organs' | 'color';

/** One thing that was altered, for the builder screen to explain in its own words. */
export type Change =
  | { did: 'added' | 'removed'; what: Changed; why: string }
  | { did: 'changed'; what: Changed; field: string; from: unknown; to: unknown; why: string };

/**
 * The valid design closest to what the player is making, and what had to change to get there. The draft itself is left
 * alone. A valid design comes back as it was, so doing this twice changes nothing more.
 */
export function nearestValid(draft: Design): { design: Design; changes: Change[] } {
  const design: Design = {
    ...draft,
    spine: draft.spine.map((segment) => ({ ...segment })),
    parts: draft.parts.map((part) => ({ ...part })),
    covering: { ...draft.covering },
    organs: { ...draft.organs },
    color: { ...draft.color },
  };
  const log = new ChangeLog();
  correctSpine(design, log);
  correctParts(design, log);
  spreadLegs(design, log);
  correctOrgans(design, log);
  correctLooks(design, log);
  return { design, changes: log.changes() };
}

/** Makes each change and remembers it, as one entry per field however many rules had a say. */
class ChangeLog {
  #changes = new Map<object, { whole?: Change; fields: Map<string, Change> }>();

  set<T extends object, K extends keyof T & string>(
    target: T,
    what: Changed,
    field: K,
    to: T[K],
    why: string,
  ) {
    const from = target[field];
    target[field] = to;
    if (from === to) return;
    const { fields } = this.#of(target);
    const earlier = fields.get(field);
    const first = earlier?.did === 'changed' ? earlier.from : from;
    // Two rules can push a value away and back again. Then nothing happened as far as the player can see.
    if (first === to) fields.delete(field);
    else fields.set(field, { did: 'changed', what, field, from: first, to, why });
  }

  /** Rounds to a whole number within the range. Give `outside` only for a value that is already whole. */
  fit<K extends string>(
    target: { [P in K]: number },
    what: Changed,
    field: K,
    { min, max }: Range,
    outside?: string,
  ) {
    const value = target[field];
    // Adding 0 turns -0 into plain 0, which is what a saved design would come back with.
    const whole = Number.isNaN(value) ? min : Math.round(value) + 0;
    const to = Math.min(max, Math.max(min, whole));
    const why = to > whole ? 'too-small' : to < whole ? 'too-big' : 'not-whole';
    this.set(target, what, field, to as (typeof target)[K], outside ?? why);
  }

  added(target: object, what: Changed, why: string) {
    this.#of(target).whole = { did: 'added', what, why };
  }

  removed(target: object, what: Changed, why: string) {
    this.#changes.set(target, { whole: { did: 'removed', what, why }, fields: new Map() });
  }

  changes(): Change[] {
    return [...this.#changes.values()].flatMap(({ whole, fields }) => [
      ...(whole ? [whole] : []),
      ...fields.values(),
    ]);
  }

  #of(target: object) {
    const changes = this.#changes.get(target) ?? { fields: new Map<string, Change>() };
    this.#changes.set(target, changes);
    return changes;
  }
}

const named = (part: Part): Changed => ({ part: part.id, type: part.type });

function correctSpine({ spine }: Design, log: ChangeLog) {
  while (spine.length > SPINE_SEGMENTS.max)
    log.removed(spine.pop() as Segment, { segment: spine.length }, 'too-many');
  while (spine.length < SPINE_SEGMENTS.min) {
    const segment = { length: 200, width: 200, depth: 100, bend: 0, hardness: 30, ...spine.at(-1) };
    spine.push(segment);
    log.added(segment, { segment: spine.length - 1 }, 'too-few');
  }
  spine.forEach((s, i) => {
    for (const field of Object.keys(SEGMENT) as (keyof Segment)[])
      log.fit(s, { segment: i }, field, SEGMENT[field]);
  });

  const lengths = spine.map((s) => s.length);
  const total = (limit: (length: number) => number) =>
    lengths.reduce((sum, length) => sum + limit(length), 0);
  let longest = SEGMENT.length.max;
  while (total((length) => Math.min(length, longest)) > SPINE_LENGTH.max) longest--;
  let shortest = SEGMENT.length.min;
  while (total((length) => Math.max(length, shortest)) < SPINE_LENGTH.min) shortest++;
  spine.forEach((s, i) => {
    log.set(s, { segment: i }, 'length', Math.min(s.length, longest), 'too-long');
    log.set(s, { segment: i }, 'length', Math.max(s.length, shortest), 'too-short');
  });

  // Narrowing a segment can leave the one before it too wide, so go along the spine and back again.
  const narrow = (i: number, neighbor: number) => {
    const s = spine[i] as Segment;
    const most = mostWidthBeside(spine[neighbor]);
    log.set(s, { segment: i }, 'width', Math.min(s.width, most), 'too-wide-for-neighbor');
  };
  for (let i = 1; i < spine.length; i++) narrow(i, i - 1);
  for (let i = spine.length - 2; i >= 0; i--) narrow(i, i + 1);

  spine.forEach((s, i) => {
    const most = mostBend(s, SEGMENT.bend.max);
    log.fit(s, { segment: i }, 'bend', { min: -most, max: most }, 'too-thick-to-bend');
  });
}

/** Parents come before the parts that sit on them. */
const PARENTS_FIRST: PartType[] = [
  'head',
  'tail',
  'leg',
  'foot',
  'claws',
  'mouth',
  'teeth',
  'eye',
  'ear',
  'horn',
  'fin',
];

function correctParts(design: Design, log: ChangeLog) {
  for (const part of design.parts) correctTwin(part, log);
  design.parts = attachedParts(design.parts, log);
  addNeeded(design.parts, log);
  design.parts = withoutNewest(design.parts, log);
  for (const part of design.parts) correctNumbers(part, log);
}

function correctTwin(part: Part, log: ChangeLog) {
  const { twin } = PARTS[part.type];
  if (twin === 'always') log.set(part, named(part), 'mirrored', true, 'needs-twin');
  if (twin === 'never') log.set(part, named(part), 'mirrored', false, 'no-twin');
}

/** Drops parts that have nowhere to sit, and any beyond the number a body may have. */
function attachedParts(parts: Part[], log: ChangeLog): Part[] {
  const kept: PartsById = new Map();
  const count = new Map<PartType, number>();
  const taken = new Set<string>();
  const isIdFine = (id: number) =>
    Number.isInteger(id) && id >= PART_ID.min && id <= PART_ID.max && !kept.has(id);

  const reasonToDrop = (part: Part): string | undefined => {
    const { single, most } = PARTS[part.type];
    if (!isIdFine(part.id)) return 'repeated-id';
    const parent = kept.get(part.on);
    if (part.on !== 'spine' && !parent) return 'no-such-part';
    if (!canSitOn(part, parent)) return 'wrong-place';
    if (single && taken.has(`${part.type} on ${part.on}`)) return 'too-many';
    if ((count.get(part.type) ?? 0) + copies(part, kept) > most) return `too-many-${part.type}`;
    return undefined;
  };

  const dropped = new Set<Part>();
  for (const type of PARENTS_FIRST) {
    for (const part of parts.filter((p) => p.type === type)) {
      const why = reasonToDrop(part);
      if (why) {
        dropped.add(part);
        log.removed(part, named(part), why);
        continue;
      }
      kept.set(part.id, part);
      count.set(type, (count.get(type) ?? 0) + copies(part, kept));
      taken.add(`${type} on ${part.on}`);
    }
  }
  return parts.filter((part) => !dropped.has(part));
}

const isA = (type: PartType) => (part: Part) => part.type === type;

function addNeeded(parts: Part[], log: ChangeLog) {
  const freeId = () => {
    let id = PART_ID.min;
    while (parts.some((part) => part.id === id)) id++;
    return id;
  };
  const add = (part: Part) => {
    parts.push(part);
    log.added(part, named(part), `needs-${part.type}`);
  };
  const plain = { mirrored: false, hardness: 20 };
  // biome-ignore format: one part per line reads as a table
  if (!parts.some(isA('head')))
    add({ ...plain, id: freeId(), type: 'head', style: 'round', on: 'spine', along: 100, around: 0, length: 200, width: 180 });
  const head = (parts.find(isA('head')) as Part).id;
  // biome-ignore format: one part per line reads as a table
  if (!parts.some(isA('mouth')))
    add({ ...plain, id: freeId(), type: 'mouth', style: 'snout', on: head, along: 90, around: 180, length: 90, width: 80 });
  // biome-ignore format: one part per line reads as a table
  if (!parts.some(isA('eye')))
    add({ ...plain, id: freeId(), type: 'eye', style: 'round', on: head, along: 55, around: 60, length: 60, width: 60, mirrored: true });
}

/** Drops the newest parts beyond the most a design may hold, but never the last of one it needs. */
function withoutNewest(parts: Part[], log: ChangeLog): Part[] {
  const face = NEEDED.map((type) => parts.find(isA(type)));
  let kept = parts;
  while (kept.length > MOST_PARTS) {
    const newest = kept.findLast((part) => !face.includes(part)) as Part;
    log.removed(newest, named(newest), 'too-many');
    const gone = new Set<Part['on']>([newest.id]);
    // Parents are not always listed before their parts, so repeat until nothing more falls off.
    for (let before = 0; before !== gone.size; ) {
      before = gone.size;
      for (const part of kept) if (gone.has(part.on)) gone.add(part.id);
    }
    for (const part of kept)
      if (gone.has(part.id) && part !== newest) log.removed(part, named(part), 'no-such-part');
    kept = kept.filter((part) => !gone.has(part.id));
  }
  return kept;
}

function correctNumbers(part: Part, log: ChangeLog) {
  const what = named(part);
  const limits = PARTS[part.type];
  log.fit(part, what, 'along', PERCENT);
  log.fit(part, what, 'hardness', PERCENT);
  log.fit(part, what, 'length', limits.length);
  log.fit(part, what, 'width', limits.width);
  if ('sharpness' in part) log.fit(part, what, 'sharpness', PERCENT);
  log.fit(part, what, 'around', AROUND);
  if (part.mirrored) {
    // A pair named by its left twin is the same pair.
    log.set(part, what, 'around', Math.abs(part.around), 'too-near-middle');
    log.fit(part, what, 'around', aroundLimits(part.type), 'too-near-middle');
  }
  if (part.type === 'leg') {
    log.fit(part, what, 'knee', KNEE);
    const width = Math.min(part.width, mostLegWidth(part.length));
    log.set(part, what, 'width', width, 'too-thick-to-fold');
  }
}

/** Shrinks legs and feet only as far as needed for all to fit, then moves them apart, forward if there is room. */
function spreadLegs(design: Design, log: ChangeLog) {
  const legs = legsFromRumpToHead(design.parts);
  const gapBefore = (i: number) =>
    i === 0 ? 0 : leastLegGap(legs[i - 1] as Part, legs[i] as Part, design);
  const roomNeeded = () => legs.reduce((sum, _, i) => sum + gapBefore(i), 0);
  const feet = legs.flatMap((leg) => footOf(leg, design.parts) ?? []);
  // Lengths come first, since they decide how thick a leg may be.
  const wished = [
    ...[...legs, ...feet].map((part) => ({ part, field: 'length' as const, size: part.length })),
    ...legs.map((part) => ({ part, field: 'width' as const, size: part.width })),
  ];
  for (let widest = PARTS.leg.width.max; roomNeeded() > PERCENT.max; widest--)
    shrinkLegs(legs, design.parts, widest, log);

  // That shrinks more than what is in the way, so give back whatever still fits. Equal ones stay equal.
  const fits = () =>
    roomNeeded() <= PERCENT.max && legs.every((leg) => leg.width <= mostLegWidth(leg.length));
  for (const { part, field, size } of wished) {
    const alike = wished.filter(
      (one) => one.part.type === part.type && one.field === field && one.size === size,
    );
    const now = alike.map((one) => one.part[field]);
    const resize = (sizes: number[]) =>
      alike.forEach((one, i) => {
        log.set(one.part, named(one.part), field, sizes[i] as number, 'legs-too-close');
      });
    for (let to = size; to > part[field]; to--) {
      resize(now.map(() => to));
      if (fits()) break;
      resize(now);
    }
  }

  const move = (leg: PartOf<'leg'>, along: number) =>
    log.set(leg, named(leg), 'along', along, 'legs-too-close');
  legs.forEach((leg, i) => {
    const behind = legs[i - 1];
    if (behind) move(leg, Math.max(leg.along, behind.along + gapBefore(i)));
  });
  let front = PERCENT.max;
  for (let i = legs.length - 1; i >= 0; i--) {
    const leg = legs[i] as PartOf<'leg'>;
    move(leg, Math.min(leg.along, front));
    front = leg.along - gapBefore(i);
  }
}

/** Makes every pair of legs fit in the room that two legs of this width would need. */
function shrinkLegs(legs: Part[], parts: Part[], widest: number, log: ChangeLog) {
  const shrink = (part: Part, field: 'width' | 'length', most: number) =>
    log.set(part, named(part), field, Math.min(part[field], most), 'legs-too-close');
  const room = 2 * widest * LEG_SPACING.widths;
  const longest = Math.floor(room / LEG_SPACING.shorterLeg);
  const bothFeet = Math.floor(room / LEG_SPACING.feet);
  const pairs = legs.slice(1).map((leg, i) => [legs[i] as Part, leg] as const);
  // Only the shorter leg counts, so a longer one can stay as it is. Equal legs stay equal.
  const shorter = pairs.flatMap(([a, b]) =>
    [a, b].filter((leg) => leg.length <= Math.min(a.length, b.length)),
  );
  for (const leg of legs) shrink(leg, 'width', widest);
  for (const leg of shorter) shrink(leg, 'length', longest);
  for (const pair of pairs) {
    const feet = pair.map((one) => footOf(one, parts));
    const [a, b] = pair.map((one, n) => feet[n]?.length ?? one.width) as [number, number];
    const half = Math.floor(bothFeet / 2);
    if (feet[0]) shrink(feet[0], 'length', Math.max(half, bothFeet - b));
    if (feet[1]) shrink(feet[1], 'length', Math.max(half, bothFeet - a));
  }
}

function correctOrgans({ organs }: Design, log: ChangeLog) {
  for (const organ of Object.keys(ORGANS) as (keyof typeof ORGANS)[])
    log.fit(organs, 'organs', organ, ORGANS[organ]);
  const stronger = organs.gills > organs.lungs ? 'gills' : 'lungs';
  const breath = Math.max(organs[stronger], LEAST_BREATH);
  log.set(organs, 'organs', stronger, breath, 'cannot-breathe');
}

function correctLooks({ covering, color }: Design, log: ChangeLog) {
  log.fit(covering, 'covering', 'thickness', PERCENT);
  log.fit(color, 'color', 'patternSize', PERCENT);
  for (const field of ['base', 'belly', 'accent'] as const) {
    const lowercase = color[field].toLowerCase();
    log.set(color, 'color', field, isHexColor(lowercase) ? lowercase : '#808080', 'not-a-color');
  }
}
