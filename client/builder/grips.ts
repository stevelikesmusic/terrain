import type { Design, PartOf } from '@terrain/shared/design/format.ts';
import { add, clamp, type Point } from '@terrain/shared/movement/point.ts';
import { headWidthFor, trunkAt, type Volume } from '@terrain/shared/movement/trunk.ts';
import { minus, size, unit } from '../creature/point.ts';
import {
  fatten,
  lengthenLegs,
  resize,
  type Shaped,
  type Size,
  slideLegs,
  stretch,
} from './shaping.ts';

// Where a body can be taken hold of, and what pulling there does.

export interface Spot {
  x: number;
  y: number;
}

/** Where a place on the body is on the screen, in pixels, and how large a metre looks there. */
export type Look = (at: Point) => Spot & { depth: number; perMetre: number };

export interface Grip {
  name: string;
  /** What pulling here changes, and nothing else. */
  part: 'body' | 'head' | 'tail' | 'leg';
  does: 'stretch' | 'fatten' | 'slide' | 'lengthen' | 'resize';
  at: Point;
  /** The way to pull for more of it. */
  way: Point;
  /** For a pair of legs, its id. */
  leg?: number;
  /** For a spot on the back, how far it is from the rump to the head, from 0 to 1. */
  share?: number;
  /** For the head and the tail, which size, and by how much a pull of so many millimetres changes it. */
  size?: { of: Size; by: (pulled: number, design: Design) => number };
}

const AHEAD = { x: 0, y: 0, z: 1 };
const DOWN = { x: 0, y: -1, z: 0 };
const UP = { x: 0, y: 1, z: 0 };
const mix = (a: Point, b: Point, share: number) => add(a, minus(b, a), share);
const trunkOf = (volumes: Volume[]) => volumes.filter(({ of }) => of === 'trunk');

/** The dots to show for a body that is seen from this side. */
export function gripsOf(volumes: Volume[], seen: 'left' | 'right'): Grip[] {
  const spots = [
    { name: 'back', share: 0.15 },
    { name: 'middle', share: 0.5 },
    { name: 'front', share: 0.83 },
  ];
  const dots = [
    rumpGrip(volumes),
    ...spots.map((one) => backGrip(volumes, one)),
    neckGrip(volumes),
    headLengthGrip(volumes),
    headWidthGrip(volumes),
    ...tailGrips(volumes),
  ];
  const legs = volumes.filter(({ of, limb }) => of === 'thigh' && limb?.endsWith(seen));
  return [
    ...dots,
    ...legs.flatMap(({ limb }) => [hipGrip(volumes, limb ?? ''), footGrip(volumes, limb ?? '')]),
  ];
}

// The two dots that stretch the body sit under its ends, clear of those for the head and the tail.

function neckGrip(volumes: Volume[]): Grip {
  const { to, toRadius, tall } = trunkOf(volumes).at(-1) as Volume;
  const at = add(to, DOWN, toRadius * tall);
  return { name: 'neck', part: 'body', does: 'stretch', at, way: AHEAD };
}

function rumpGrip(volumes: Volume[]): Grip {
  const { from, to, fromRadius, tall } = trunkOf(volumes)[0] as Volume;
  const way = unit(minus(from, to));
  // Half way round to the back, since the hips of its legs are often close by.
  const at = add(from, unit(add(way, DOWN)), fromRadius * tall);
  return { name: 'rump', part: 'body', does: 'stretch', at, way };
}

const headOf = (volumes: Volume[]) => volumes.find(({ of }) => of === 'head') as Volume;

function headLengthGrip(volumes: Volume[]): Grip {
  const { from, to, toRadius, snout = toRadius } = headOf(volumes);
  const way = unit(minus(to, from));
  return {
    ...{ name: 'head length', part: 'head', does: 'resize', at: add(to, way, snout), way },
    size: { of: ['head', 'length'], by: (pulled) => pulled },
  };
}

/** On top of the head, where it is widest. */
function headWidthGrip(volumes: Volume[]): Grip {
  const { from, to, fromRadius, tall } = headOf(volumes);
  const at = add(mix(from, to, 0.1), UP, fromRadius * tall);
  return {
    ...{ name: 'head width', part: 'head', does: 'resize', at, way: UP },
    size: { of: ['head', 'width'], by: widerFor },
  };
}

/** What it takes for the top of the head to go up by this much. The other half of its height is below. */
function widerFor(pulled: number, design: Design) {
  const head = design.parts.find((part) => part.type === 'head') as PartOf<'head'>;
  const skull = headOf(trunkAt(design, 0, 0).volumes);
  const height = 2 * (skull.fromRadius * skull.tall + pulled / 1000);
  return headWidthFor(head.length, Math.max(0, height)) - head.width;
}

/** One at the tip, and one on top, a third of the way to it. */
function tailGrips(volumes: Volume[]): Grip[] {
  const tail = volumes.filter(({ of }) => of === 'tail');
  const [root, tip] = [tail[0], tail.at(-1)];
  if (!root || !tip) return [];
  const thick = tail[Math.floor(tail.length / 3) - 1] as Volume;
  const line = unit(minus(thick.from, thick.to));
  const up = { x: 0, y: line.z, z: -line.y };
  return [
    tailLengthGrip(tip),
    {
      ...{ name: 'tail width', part: 'tail', does: 'resize', way: up },
      at: add(thick.to, up, thick.toRadius),
      // It gets thinner towards the tip, so its root changes more than this place does.
      size: {
        of: ['tail', 'width'],
        by: (pulled) => (pulled * 2 * root.fromRadius) / thick.toRadius,
      },
    },
  ];
}

function tailLengthGrip({ from, to, toRadius }: Volume): Grip {
  const way = unit(minus(to, from));
  return {
    ...{ name: 'tail length', part: 'tail', does: 'resize', at: add(to, way, toRadius), way },
    size: { of: ['tail', 'length'], by: (pulled) => pulled },
  };
}

/** On top of the back, or under the belly. */
function backGrip(volumes: Volume[], spot: { name: string; share: number }, under = false): Grip {
  const back = trunkOf(volumes);
  const lengths = back.map(({ from, to }) => size(minus(to, from)));
  let left = spot.share * lengths.reduce((sum, length) => sum + length, 0);
  let i = 0;
  while (i < back.length - 1 && left > (lengths[i] as number)) left -= lengths[i++] as number;
  const { from, to, fromRadius, toRadius, tall } = back[i] as Volume;
  const part = clamp(left / (lengths[i] || 1), 0, 1);
  const line = unit(minus(to, from));
  const way = { x: 0, y: line.z * (under ? -1 : 1), z: -line.y * (under ? -1 : 1) };
  const radius = (fromRadius + (toRadius - fromRadius) * part) * tall;
  return { ...spot, part: 'body', does: 'fatten', at: add(mix(from, to, part), way, radius), way };
}

const pieceOf = (volumes: Volume[], limb: string, of: Volume['of']) =>
  volumes.find((one) => one.limb === limb && one.of === of) as Volume;
const idOf = (limb: string) => Number.parseInt(limb, 10);

function hipGrip(volumes: Volume[], limb: string): Grip {
  const thigh = pieceOf(volumes, limb, 'thigh');
  const out = { x: Math.sign(thigh.to.x), y: 0, z: 0 };
  const at = add(mix(thigh.from, thigh.to, 0.35), out, thigh.fromRadius);
  const leg = idOf(limb);
  return { name: `${leg} hip`, part: 'leg', does: 'slide', at, way: AHEAD, leg };
}

function footGrip(volumes: Volume[], limb: string): Grip {
  const { from, to } = pieceOf(volumes, limb, 'foot');
  const at = mix(from, to, 0.5);
  const leg = idOf(limb);
  return { name: `${leg} foot`, part: 'leg', does: 'lengthen', at, way: DOWN, leg };
}

/** How far from the middle of a dot a finger may land, in pixels. */
const DOT_REACH = 26;

/** The dot under a finger. Where some lie on top of each other, the nearest one. */
export function dotAt(spot: Spot, dots: readonly Grip[], look: Look): Grip | undefined {
  let best: { dot: Grip; away: number } | undefined;
  for (const dot of dots) {
    const { x, y } = look(dot.at);
    const away = Math.hypot(spot.x - x, spot.y - y);
    if (away <= (best?.away ?? DOT_REACH)) best = { dot, away };
  }
  return best?.dot;
}

/** How far beside a part a finger may land, in pixels. */
const SLACK = 14;

/** What someone takes hold of who presses here, or undefined next to the body. */
export function gripAt(spot: Spot, volumes: Volume[], look: Look): Grip | undefined {
  let best: { depth: number; volume: Volume; share: number; under: boolean } | undefined;
  for (const volume of volumes) {
    const [from, to] = [look(volume.from), look(volume.to)];
    const [x, y] = [to.x - from.x, to.y - from.y];
    const along = ((spot.x - from.x) * x + (spot.y - from.y) * y) / (x * x + y * y || 1);
    const share = clamp(along, 0, 1);
    const [offX, offY] = [spot.x - from.x - x * share, spot.y - from.y - y * share];
    const radius = volume.fromRadius + (volume.toRadius - volume.fromRadius) * share;
    if (Math.hypot(offX, offY) > radius * from.perMetre + SLACK) continue;
    // Their nearest sides decide which of two parts is in front.
    const depth = from.depth + (to.depth - from.depth) * share - radius;
    if (!best || depth < best.depth) best = { depth, volume, share, under: offY > 0 };
  }
  if (!best) return undefined;
  const { volume, share, under } = best;
  const { of, limb } = volume;
  if (limb) {
    // Thigh and shin overlap on the screen, so the upper and the lower half of the whole leg count instead.
    const hip = look(pieceOf(volumes, limb, 'thigh').from);
    const foot = look(pieceOf(volumes, limb, 'foot').from);
    const isUpper =
      Math.hypot(spot.x - hip.x, spot.y - hip.y) < Math.hypot(spot.x - foot.x, spot.y - foot.y);
    return isUpper ? hipGrip(volumes, limb) : footGrip(volumes, limb);
  }
  if (of === 'head') return headLengthGrip(volumes);
  if (of === 'tail') return tailLengthGrip(volumes.findLast((one) => one.of === 'tail') as Volume);
  const back = trunkOf(volumes);
  const lengths = back.map(({ from, to }) => size(minus(to, from)));
  const total = lengths.reduce((sum, length) => sum + length, 0);
  const i = back.indexOf(volume);
  const before = lengths.slice(0, i).reduce((sum, length) => sum + length, 0);
  const whole = (before + (lengths[i] as number) * share) / total;
  return backGrip(volumes, { name: 'body', share: whole }, under);
}

/** Seen from the end, a small movement would mean a huge pull. It counts as if seen at least this much from aside. */
const LEAST_SEEN = 0.4;

/** The body after pulling here by this many pixels. */
export function pull(
  design: Design,
  grip: Grip,
  { right, down }: { right: number; down: number },
  look: Look,
): Shaped {
  const [here, there] = [look(grip.at), look(add(grip.at, grip.way, 0.01))];
  const [x, y] = [(there.x - here.x) * 100, (there.y - here.y) * 100];
  const least = LEAST_SEEN * here.perMetre;
  const by = ((right * x + down * y) / Math.max(x * x + y * y, least * least)) * 1000;
  if (grip.does === 'stretch') return stretch(design, by);
  // The width is on both sides, and only one is pulled.
  if (grip.does === 'fatten') return fatten(design, grip.share ?? 0.5, by * 2);
  if (grip.size) return resize(design, grip.size.of, grip.size.by(by, design));
  const leg = grip.leg ?? 0;
  return grip.does === 'slide' ? slideLegs(design, leg, by) : lengthenLegs(design, leg, by);
}
