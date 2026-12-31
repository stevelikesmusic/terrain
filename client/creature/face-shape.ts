import type { Design, PartOf, PartType } from '@terrain/shared/design/format.ts';
import { add, clamp, type Point } from '@terrain/shared/movement/point.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import { levelSide, muzzleOf } from './backbone.ts';
import type { Fineness } from './fineness.ts';
import { blend } from './paint.ts';
import { cross, dot, minus, mixPoints, unit } from './point.ts';
import { capped, type Paint, plain, type Ring, type Surface } from './surface.ts';

const WHITE: Paint = [0.95, 0.95, 0.92];
const BLACK: Paint = [0.012, 0.012, 0.02];
/** How large a pupil is, as an angle from its middle. */
const PUPIL = 0.72;
/** How large an eye is drawn at most, as a share of the head around it. */
const MOST_EYE = 0.55;

export function drawFace(
  surface: Surface,
  design: Design,
  trunk: Volume[],
  base: Paint,
  fine: Fineness,
) {
  const head = trunk.find(({ of }) => of === 'head') as Volume;
  const partsOf = <T extends PartType>(type: T) =>
    design.parts.filter((part) => part.type === type) as PartOf<T>[];
  // While it grows, the head can be smaller than its design says.
  const wanted = Math.min(...partsOf('head').map(({ width }) => width));
  const grown = Math.min(1, (head.fromRadius * 2000) / wanted);
  const facing = facingOf(head);

  for (const eye of partsOf('eye')) {
    const share = eye.along / 100;
    const at = mixPoints(head.from, head.to, share);
    const across = head.fromRadius + (head.toRadius - head.fromRadius) * share;
    // On a very small head, its eyes would meet in the middle.
    const most = across * MOST_EYE;
    const radius = Math.min(most, (Math.min(eye.width, eye.length) / 2000) * grown);
    const angle = (eye.around * Math.PI) / 180;
    for (const twin of eye.mirrored ? [1, -1] : [1]) {
      // It looks along +z with +y up, so its right is towards -x.
      const out = { x: -Math.sin(angle) * twin, y: Math.cos(angle) * head.tall, z: 0 };
      const middle = add(at, facing(out), across - radius * 0.35);
      const looks = facing(unit(add(unit(out), { x: 0, y: -0.1, z: 1 }, 1.1)));
      surface.ball(
        ...[middle, radius, looks, fine.eye],
        (angle) => (angle < PUPIL ? BLACK : WHITE),
        PUPIL,
      );
      const glint = unit(add(looks, { x: 0, y: 1, z: 0 }, 0.42));
      const small = { along: 5, around: 8 };
      surface.ball(add(middle, glint, radius * 0.9), radius * 0.17, looks, small, () => WHITE);
    }
  }
  for (const { width } of partsOf('mouth')) drawSmile(surface, head, width / 1000, base);
}

/** Turns what was made for a head that looks along +z to where this one looks. */
function facingOf({ from, to }: Volume) {
  const ahead = unit(minus(to, from));
  const side = levelSide(ahead);
  const up = cross(ahead, side);
  return ({ x, y, z }: Point): Point => ({
    x: side.x * x + up.x * y + ahead.x * z,
    y: side.y * x + up.y * y + ahead.y * z,
    z: side.z * x + up.z * y + ahead.z * z,
  });
}

/** A thin, dark line around the front of the head, turned up at both ends. */
function drawSmile(surface: Surface, head: Volume, width: number, base: Paint) {
  const radius = head.toRadius;
  const widest = clamp(width / 2 / radius, 0.3, 1.1);
  const steps = 10;
  const facing = facingOf(head);
  const middle = muzzleOf(head);
  const path = Array.from({ length: steps + 1 }, (_, i): Point => {
    const share = (i / steps) * 2 - 1;
    const [turn, rise] = [share * widest, -0.42 + 0.26 * share ** 2];
    const out = {
      x: Math.sin(turn) * Math.cos(rise) * radius,
      y: Math.sin(rise) * radius * head.tall,
      z: Math.cos(turn) * Math.cos(rise) * radius,
    };
    return add(middle, facing(out));
  });
  const rings = path.map((at, i): Ring => {
    const way = unit(minus(path[i + 1] ?? at, path[i - 1] ?? at));
    const out = unit(minus(at, middle));
    const up = unit(add(out, way, -dot(out, way)));
    return { at, side: cross(up, way), up, radius: radius * 0.045, tall: 1 };
  });
  const dark = blend(base, BLACK, 0.8);
  surface.tube(capped(rings, 2), 6, plain(dark));
}
