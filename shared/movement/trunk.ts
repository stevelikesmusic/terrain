import type { Design, PartOf } from '../design/format.ts';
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
/** The rump and the base of the neck are a little narrower than the segments beside them. */
const END = 0.7;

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
  const headRadius = Math.min(head.width, head.length) / 2000;
  const skull: Volume = {
    of: 'head',
    from: at,
    to: add(at, { x: 0, y: 0, z: 1 }, Math.max(0.001, head.length / 1000 - headRadius)),
    fromRadius: headRadius,
    toRadius: headRadius * 0.7,
    tall: HEAD_TALL,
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
    ? tailFrom(rump, (angles[0] as number) + Math.PI, tail.length / 1000, tailRadius, ground)
    : [];

  const volumes = [...backbone, skull, ...tailVolumes];
  const total = spineLength(spine);
  return {
    volumes,
    weightAt: weightOf(volumes),
    lowest,
    along(share) {
      let rest = share * total;
      let i = 0;
      while (i < spine.length - 1 && rest > (spine[i]?.length ?? 0))
        rest -= spine[i++]?.length ?? 0;
      const { from, to, fromRadius, toRadius, tall } = backbone[i] as Volume;
      const part = clamp(rest / (spine[i]?.length ?? 1), 0, 1);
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
  const level = Math.PI;
  const step = length / TAIL_PIECES;
  let from = rump;
  for (let i = 0; i < TAIL_PIECES; i++) {
    const blend = (i + 1) / TAIL_PIECES;
    const way = angle + Math.atan2(Math.sin(level - angle), Math.cos(level - angle)) * blend;
    const [fromRadius, toRadius] = [1 - i / TAIL_PIECES, 1 - blend].map(
      (share) => radius * Math.max(0.15, share),
    ) as [number, number];
    const least = ground + toRadius - from.y;
    const y = clamp(Math.max(Math.sin(way) * step, least), -step, step);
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
    const weight = (length + fromRadius) * ((fromRadius + toRadius) / 2) ** 2 * tall;
    sum = add(add(sum, from, weight / 2), to, weight / 2);
    total += weight;
  }
  return { x: 0, y: sum.y / total, z: sum.z / total };
}
