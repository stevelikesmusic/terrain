import type { Trunk } from '@terrain/shared/movement/around-trunks.ts';
import type { Point } from '@terrain/shared/movement/point.ts';
import { TO_SPARE } from './clear-of-trunks.ts';
import { clamp, damp, smooth, wrap } from './numbers.ts';
import { at, type Pose, type Rest } from './posing.ts';
import type { Bender } from './round-trunks.ts';

/** How quickly it goes aside, and how gently it comes back, for each second. */
const ASIDE = 80;
const BACK = 5;
/** A piece never turns aside faster than this, in radians a second, or a long tail would flick. */
const FASTEST = 12;
/**
 * The tail of a creature that whirls round trails clear of a trunk by itself, and swinging aside would only throw it
 * about. So it swings less from the first of these on, in radians a second, and not at all from the second.
 */
const WHIRLS = { from: 5, to: 7 };
/** One that would have to bend round a trunk by more than this, in radians, lets go of it. */
const LETS_GO = 1.4;
/** How far a piece turns aside at most, in radians: of a tail, and of a back, which stands on its legs. */
const MOST = { tail: 2.6, back: 0.8 };
/** How much further it turns to get out, for a joint that is in the very middle of a trunk. */
const OUT = 1.2;
/** How far one piece turns from the one before it at most. */
const MOST_JOINT = 0.9;

/** One joint of a chain, and how its piece may turn. */
interface Link {
  spot: Point;
  radius: number;
  most: number;
}
type Side = 1 | -1;

/** Swings the rear of a body on legs, and its tail, to one side of a trunk, in good time and gently. */
export class SwingAside implements Bender {
  readonly #rest: Rest;
  readonly #radii: { trunk: number[]; tail: number[] };
  /** How far each piece is turned aside now, from the middle of the back to the tip of the tail. */
  #turned: number[] = [];
  /** On which side it lies of each trunk that it can reach. It stays there until it is past it. */
  #sides = new Map<string, Side>();

  constructor(rest: Rest) {
    this.#rest = rest;
    const back = rest.volumes.filter(({ of }) => of === 'trunk');
    this.#radii = {
      trunk: back.map(({ fromRadius }) => fromRadius),
      tail: rest.tail.map(({ radius }) => radius),
    };
  }

  /** How far it reaches from its middle, in metres. */
  get reach() {
    const { trunk, middle, tailLong } = this.#rest;
    return at(trunk, middle).z - at(trunk, 0).z + tailLong + 1;
  }

  /** Lets a short time pass. The trunks are where the creature sees them, each by a name of its own. */
  bend(pose: Pose, trunks: ReadonlyMap<string, Trunk>, seconds: number, turnRate: number): Pose {
    for (const name of this.#sides.keys()) if (!trunks.has(name)) this.#sides.delete(name);
    if (trunks.size === 0 && this.#turned.every((turn) => Math.abs(turn) < 1e-4)) return pose;
    const { middle } = this.#rest;
    const links: Link[] = [
      ...pose.trunk
        .slice(0, middle + 1)
        .map((spot, i) => ({ spot, radius: at(this.#radii.trunk, i) ?? 0, most: MOST.back }))
        .reverse(),
      ...pose.tail.map((spot, i) => ({ spot, radius: at(this.#radii.tail, i), most: MOST.tail })),
    ];
    const calm = 1 - smooth(WHIRLS.from, WHIRLS.to, Math.abs(turnRate));
    const spots = this.#follow(links, trunks, seconds, calm);
    return {
      ...pose,
      trunk: pose.trunk.map((joint, i) => spots[middle - i] ?? joint),
      turns: pose.turns.map((turn, i) =>
        i < middle ? { ...turn, yaw: turn.yaw + at(this.#turned, middle - i - 1) } : turn,
      ),
      tail: spots.slice(middle + 1),
    };
  }

  /** Puts one joint after another, each piece as long as it was. `calm` is the share by which it swings aside. */
  #follow(
    links: Link[],
    trunks: ReadonlyMap<string, Trunk>,
    seconds: number,
    calm: number,
  ): Point[] {
    const pieces = links.slice(1).map((link, i) => {
      const before = at(links, i);
      const [x, z] = [link.spot.x - before.spot.x, link.spot.z - before.spot.z];
      return {
        ...{ long: Math.hypot(x, z), way: Math.atan2(x, z), y: link.spot.y, most: link.most },
        radius: Math.max(link.radius, before.radius),
      };
    });
    let left = pieces.reduce((sum, { long }) => sum + long, 0);
    let from = at(links, 0).spot;
    let facing: number | undefined;
    const asked = new Set<string>();
    const spots = [from];
    this.#turned = pieces.map(({ long, way, y, most, radius }, i) => {
      const was = this.#turned[i] ?? 0;
      let wanted = 0;
      for (const [name, trunk] of trunks) {
        const turn = this.#past(name, trunk, { from, way, was, left, radius }, asked);
        if (Math.abs(turn) > Math.abs(wanted)) wanted = turn;
      }
      wanted = clamp(wanted, -most, most) * calm;
      const isBack = Math.abs(wanted) < Math.abs(was) && wanted * was >= 0;
      const goal = damp(was, wanted, isBack ? BACK : ASIDE, seconds);
      let turned = was + clamp(goal - was, -FASTEST * seconds, FASTEST * seconds);
      if (facing !== undefined) {
        // How far it bends here anyway doesn't count.
        const bend = wrap(way + turned - facing);
        const usual = Math.abs(wrap(way - facing));
        const most = Math.max(MOST_JOINT, usual);
        // Always the short way round, or it would wind itself up.
        turned = wrap(turned + clamp(bend, -most, most) - bend);
      }
      facing = way + turned;
      from = { x: from.x + Math.sin(facing) * long, y, z: from.z + Math.cos(facing) * long };
      spots.push(from);
      left -= long;
      return turned;
    });
    for (const name of this.#sides.keys()) if (!asked.has(name)) this.#sides.delete(name);
    return spots;
  }

  /** How far a piece has to turn for everything from here to the tip to pass this trunk. */
  #past(
    name: string,
    { x, z, keep }: Trunk,
    {
      from,
      way,
      was,
      left,
      radius,
    }: Record<'way' | 'was' | 'left' | 'radius', number> & { from: Point },
    asked: Set<string>,
  ) {
    const far = Math.hypot(x - from.x, z - from.z);
    const clear = keep + radius + TO_SPARE;
    if (far >= left + clear || far === 0) return 0;
    const to = Math.atan2(x - from.x, z - from.z);
    const off = wrap(way - to);
    const isFirst = !asked.has(name);
    asked.add(name);
    let side = this.#sides.get(name);
    if (isFirst && (!side || side * off < -LETS_GO)) {
      // Where it lies now. One that would have to bend right round the trunk lets go of it instead.
      side = wrap(way + was - to) < 0 ? -1 : 1;
      this.#sides.set(name, side);
    }
    if (!side || side * off < -LETS_GO) return 0;
    return side * Math.max(0, shadow(far, clear, left) - side * off);
  }
}

/** The angle beside the middle of a round thing at which a line of this length just touches it. */
function shadow(far: number, clear: number, long: number) {
  if (far <= clear) return Math.PI / 2 + OUT * (1 - far / clear);
  const touches = Math.sqrt(far ** 2 - clear ** 2);
  if (long >= touches) return Math.asin(clear / far);
  return Math.acos(clamp((far ** 2 + long ** 2 - clear ** 2) / (2 * far * long), -1, 1));
}
