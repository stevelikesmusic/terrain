import type { Design } from '@terrain/shared/design/format.ts';
import { add, clamp, type Point } from '@terrain/shared/movement/point.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import { minus, size, unit } from '../creature/point.ts';
import { fatten, lengthenLegs, type Shaped, slideLegs, stretch } from './shaping.ts';

// Where a body can be taken hold of, and what pulling there does.

export interface Spot {
  x: number;
  y: number;
}

/** Where a place on the body is on the screen, in pixels, and how large a metre looks there. */
export type Look = (at: Point) => Spot & { depth: number; perMetre: number };

export interface Grip {
  name: string;
  does: 'stretch' | 'fatten' | 'slide' | 'lengthen';
  at: Point;
  /** The way to pull for more of it. */
  way: Point;
  /** For a pair of legs, its id. */
  leg?: number;
  /** For a spot on the back, how far it is from the rump to the head, from 0 to 1. */
  share?: number;
}

const AHEAD = { x: 0, y: 0, z: 1 };
const DOWN = { x: 0, y: -1, z: 0 };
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
    noseGrip(volumes),
  ];
  const legs = volumes.filter(({ of, limb }) => of === 'thigh' && limb?.endsWith(seen));
  return [
    ...dots,
    ...legs.flatMap(({ limb }) => [hipGrip(volumes, limb ?? ''), footGrip(volumes, limb ?? '')]),
  ];
}

function noseGrip(volumes: Volume[]): Grip {
  const head = volumes.find(({ of }) => of === 'head') as Volume;
  return { name: 'nose', does: 'stretch', at: add(head.to, AHEAD, head.toRadius), way: AHEAD };
}

function rumpGrip(volumes: Volume[]): Grip {
  const rump = trunkOf(volumes)[0] as Volume;
  const back = unit(minus(rump.from, rump.to));
  return { name: 'rump', does: 'stretch', at: add(rump.from, back, rump.fromRadius), way: back };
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
  return { ...spot, does: 'fatten', at: add(mix(from, to, part), way, radius), way };
}

const pieceOf = (volumes: Volume[], limb: string, of: Volume['of']) =>
  volumes.find((one) => one.limb === limb && one.of === of) as Volume;
const idOf = (limb: string) => Number.parseInt(limb, 10);

function hipGrip(volumes: Volume[], limb: string): Grip {
  const thigh = pieceOf(volumes, limb, 'thigh');
  const out = { x: Math.sign(thigh.to.x), y: 0, z: 0 };
  const at = add(mix(thigh.from, thigh.to, 0.35), out, thigh.fromRadius);
  return { name: `${idOf(limb)} hip`, does: 'slide', at, way: AHEAD, leg: idOf(limb) };
}

function footGrip(volumes: Volume[], limb: string): Grip {
  const { from, to } = pieceOf(volumes, limb, 'foot');
  const at = mix(from, to, 0.5);
  return { name: `${idOf(limb)} foot`, does: 'lengthen', at, way: DOWN, leg: idOf(limb) };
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
  if (of === 'head') return noseGrip(volumes);
  if (of === 'tail') return rumpGrip(volumes);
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
  const leg = grip.leg ?? 0;
  return grip.does === 'slide' ? slideLegs(design, leg, by) : lengthenLegs(design, leg, by);
}
