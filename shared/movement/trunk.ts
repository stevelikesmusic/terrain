import type { Design, PartOf, Segment } from '../design/format.ts';
import { spineLength } from '../design/rules.ts';
import { add, clamp, type Point } from './point.ts';

/** A rounded piece of a body that narrows evenly from one end to the other. Sizes are metres. */
export interface Volume {
  of: 'trunk' | 'head' | 'tail' | 'thigh' | 'shin' | 'foot';
  /** Which leg it belongs to, such as `4 left`. */
  limb?: string;
  from: Point;
  to: Point;
  fromRadius: number;
  toRadius: number;
  /** Height as a share of width. */
  tall: number;
  /** Only for a head: how far it reaches beyond `to`. That is as far as its radius there, or further for a snout. */
  snout?: number;
  /** Only for a foot whose toes point down: which way its flat top faces. Any other faces up. */
  up?: Point;
}

/** The body without its legs, tilted and lifted. Everything lies in the plane x = 0. */
export interface Trunk {
  volumes: Volume[];
  weightAt: Point;
  /** The height of its lowest point. */
  lowest: number;
  /** What the back is like this share of the way from the rump to the head. */
  along(share: number): { at: Point; up: Point; radius: number; tall: number };
  /** The most it reaches to the side between these two places. */
  widest(fromZ: number, toZ: number): number;
}

const TAIL_PIECES = 6;
const HEAD_TALL = 0.9;
/** How wide the front of a head is, as a share of its size. A long one narrows to a snout. */
const NOSE = { round: 0.7, long: 0.42 };
/** How far any head reaches beyond the end of its skull, as a share of its size. */
const SNOUT = 0.35;
/** The rump and the base of the neck are a little narrower than the segments beside them. */
const END = 0.7;

/**
 * How wide a head of this length is when it is this high, in millimetres and metres. One that is wider than long gets
 * flatter, or it would hang from the neck like a plate.
 */
export function headWidthFor(length: number, height: number) {
  const usual = (height / HEAD_TALL) * 1000;
  return usual * Math.sqrt(Math.max(1, usual / length));
}

/** A tail is never thicker than the end of the back that it grows from, in millimetres. */
export const mostTailWidth = ({ spine }: Pick<Design, 'spine'>) =>
  Math.floor((spine[0] as Segment).width * END);

export function trunkAt(design: Design, tilt: number, height: number): Trunk {
  const { spine, parts } = design;
  const inPlane = (angle: number): Point => ({ x: 0, y: Math.sin(angle), z: Math.cos(angle) });
  let angle = tilt;
  let at: Point = { x: 0, y: height, z: 0 };
  const joints = [at];
  const angles = spine.map(({ length, bend }) => {
    angle += (bend * Math.PI) / 180;
    at = add(at, inPlane(angle), length / 1000);
    joints.push(at);
    return angle;
  });
  const widths = spine.map(({ width }) => width / 2000);
  const radii = joints.map((_, i) => {
    const [behind, ahead] = [widths[i - 1], widths[i]];
    if (behind === undefined) return (ahead as number) * END;
    return ahead === undefined ? behind * END : (behind + ahead) / 2;
  });
  const backbone: Volume[] = spine.map(({ depth }, i) => ({
    of: 'trunk',
    from: joints[i] as Point,
    to: joints[i + 1] as Point,
    fromRadius: radii[i] as number,
    toRadius: radii[i + 1] as number,
    tall: depth / 100,
  }));

  const head = parts.find((part): part is PartOf<'head'> => part.type === 'head') as PartOf<'head'>;
  // One that is wider than long still gets its whole width, and its front is as small as its length asks for.
  const headSize = Math.min(head.width, head.length) / 1000;
  const noseRadius = (NOSE[head.style] * headSize) / 2;
  const skull: Volume = {
    of: 'head',
    from: at,
    to: add(at, { x: 0, y: 0, z: 1 }, Math.max(0.001, head.length / 1000 - headSize / 2)),
    fromRadius: head.width / 2000,
    toRadius: noseRadius,
    tall: HEAD_TALL * Math.min(1, Math.cbrt(head.length / head.width)),
    snout: SNOUT * headSize,
  };
  const bottom = (volumes: Volume[]) =>
    Math.min(
      ...volumes.flatMap(({ from, to, fromRadius, toRadius, tall }) => [
        from.y - fromRadius * tall,
        to.y - toRadius * tall,
      ]),
    );
  const tail = parts.find((part) => part.type === 'tail');
  const tailRadius = tail ? Math.min(tail.width / 2000, radii[0] as number) : 0;
  const rump = joints[0] as Point;
  const lowest = Math.min(bottom([...backbone, skull]), rump.y - tailRadius);
  const ground = Math.min(0, lowest);
  const tailVolumes = tail
    ? tailFrom(rump, angles[0] as number, tail.length / 1000, tailRadius, ground)
    : [];

  const volumes = [...backbone, skull, ...tailVolumes];
  const total = spineLength(spine);
  const starts = spine.map((_, i) => spineLength(spine.slice(0, i)));
  return {
    volumes,
    weightAt: weightOf(volumes),
    lowest,
    along(share) {
      const far = share * total;
      const i = starts.findLastIndex((start) => start <= far);
      const { from, to, fromRadius, toRadius, tall } = backbone[i] as Volume;
      const part = (far - (starts[i] as number)) / (spine[i] as Segment).length;
      return {
        at: add(from, { x: 0, y: to.y - from.y, z: to.z - from.z }, part),
        up: inPlane((angles[i] as number) + Math.PI / 2),
        radius: fromRadius + (toRadius - fromRadius) * part,
        tall,
      };
    },
    widest(fromZ, toZ) {
      const near = backbone.filter(
        ({ from, to }) => Math.max(from.z, to.z) >= fromZ && Math.min(from.z, to.z) <= toZ,
      );
      return Math.max(0, ...near.flatMap(({ fromRadius, toRadius }) => [fromRadius, toRadius]));
    },
  };
}

/** A tail goes on from the back, levels out, and lies on the ground where it would sink into it. */
function tailFrom(
  rump: Point,
  angle: number,
  length: number,
  radius: number,
  ground: number,
): Volume[] {
  const volumes: Volume[] = [];
  const step = length / TAIL_PIECES;
  let from = rump;
  for (let i = 0; i < TAIL_PIECES; i++) {
    const blend = (i + 1) / TAIL_PIECES;
    const way = angle * (1 - blend);
    const [fromRadius, toRadius] = [1 - i / TAIL_PIECES, 1 - blend].map(
      (share) => radius * Math.max(0.15, share),
    ) as [number, number];
    const least = ground + toRadius - from.y;
    const y = clamp(Math.max(-Math.sin(way) * step, least), -step, step);
    const back = Math.sqrt(Math.max(0, step ** 2 - y ** 2));
    const to = add(from, { x: 0, y, z: -back });
    volumes.push({ of: 'tail', from, to, fromRadius, toRadius, tall: 1 });
    from = to;
  }
  return volumes;
}

/** The middle of all the weight. Legs hang below their hips and hardly move it, so they are left out. */
function weightOf(volumes: Volume[]): Point {
  let total = 0;
  let sum: Point = { x: 0, y: 0, z: 0 };
  for (const { from, to, fromRadius, toRadius, tall } of volumes) {
    const length = Math.hypot(to.y - from.y, to.z - from.z);
    const weight = (length + fromRadius) * (fromRadius + toRadius) ** 2 * tall;
    sum = add(add(sum, from, weight / 2), to, weight / 2);
    total += weight;
  }
  return { x: 0, y: sum.y / total, z: sum.z / total };
}
