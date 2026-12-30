import {
  attribute,
  cameraPosition,
  dot,
  float,
  fract,
  length,
  mix,
  positionWorld,
  screenCoordinate,
  smoothstep,
  step,
  uniform,
  uniformArray,
  varying,
  vec2,
  vec3,
} from 'three/tsl';
import { type Node, Vector2, Vector3, Vector4 } from 'three/webgpu';
import clearance from './clearance.json' with { type: 'json' };
import type { Outline } from './covering.ts';
import type { Faded } from './trunk-fades.ts';

/*
 * What of the plants is cleared from the eye's view: the shader's side. The shadows are always of the whole plant.
 */

/** What the plants are told of what must be seen past them. */
export function newSight() {
  return {
    middle: uniform(new Vector3()),
    /** Half of how wide, high and long your creature is. */
    half: uniform(new Vector3(1, 1, 1)),
    facing: uniform(new Vector2(0, 1)),
    /** 1 while you have a creature. */
    seen: uniform(0),
    /** For each see-through trunk: where it stands, the share of it that is drawn, and nothing. */
    trunks: uniformArray(
      Array.from({ length: clearance.trunk.most }, () => new Vector4(0, 0, 1, 0)),
      'vec4',
    ),
  };
}

export type Sight = ReturnType<typeof newSight>;

export function lookThrough(sight: Sight, creature: Outline | undefined, faded: readonly Faded[]) {
  sight.seen.value = creature ? 1 : 0;
  if (creature) {
    const { middle, heading, side, high, long } = creature;
    sight.middle.value.set(middle.x, middle.y, middle.z);
    sight.half.value.set(side, high, long);
    sight.facing.value.set(Math.sin(heading), Math.cos(heading));
  }
  for (const [i, slot] of (sight.trunks.array as Vector4[]).entries()) {
    const { x = 0, z = 0, kept = 1 } = faded[i] ?? {};
    slot.set(x, z, kept, 0);
  }
}

/**
 * A number from 0 to 1 that differs from one point of the screen to the next, and is spread evenly, so that what is
 * partly drawn looks smooth. Everything that is cleared shares it: however many leaves lie behind each other, the same
 * points stay open.
 */
const speckle = () =>
  fract(
    float(52.9829189).mul(fract(dot(screenCoordinate.xy.floor(), vec2(0.06711056, 0.00583715)))),
  );

/** False right in front of the eye, where a plant would fill the screen. */
function clearOfEye(from: number, to: number) {
  return smoothstep(from, to, length(positionWorld.sub(cameraPosition))).greaterThan(speckle());
}

/** What grows low is never cleared for your creature. */
export function lowShows() {
  const { fromMetres, toMetres } = clearance.near;
  return clearOfEye(fromMetres, toMetres);
}

/** Leaves thin where they cover your creature, and nowhere else. */
export function leavesShow(sight: Sight | undefined) {
  if (!sight) return lowShows();
  const { keeps, fullWithin, noneFrom, depthMetres } = clearance.leaves;
  const { facing, half } = sight;
  /** In a world where your creature is a ball of size 1. */
  const squeezed = (v: Node<'vec3'>) =>
    vec3(
      v.x.mul(facing.y).sub(v.z.mul(facing.x)),
      v.y,
      v.x.mul(facing.x).add(v.z.mul(facing.y)),
    ).div(half);
  const toPoint = positionWorld.sub(cameraPosition);
  const ray = squeezed(toPoint);
  const middle = squeezed(sight.middle.sub(cameraPosition));
  // How far along the line of sight it passes closest to the creature, in lengths of the way to this point.
  const closest = dot(middle, ray).div(dot(ray, ray));
  const covers = smoothstep(noneFrom, fullWithin, length(ray.mul(closest).sub(middle)));
  const inFront = smoothstep(-depthMetres, depthMetres, closest.sub(1).mul(length(toPoint)));
  const drawn = mix(float(1), float(keeps), covers.mul(inFront).mul(sight.seen));
  return lowShows().and(speckle().lessThan(drawn));
}

/** A sapling's stem thins as leaves do, and never further, so that it can always be seen. */
export function stemShows(sight: Sight | undefined) {
  return speckle().lessThan(float(clearance.leaves.keeps)).or(leavesShow(sight));
}

/** A tree's trunk is see-through as a whole, or not at all. */
export function trunkShows(sight: Sight | undefined) {
  const { woodFromMetres, woodToMetres } = clearance.near;
  const near = clearOfEye(woodFromMetres, woodToMetres);
  if (!sight) return near;
  // Where this plant stands, which comes with each plant.
  const spot = varying(attribute('window', 'vec4')).zw;
  let drawn: Node<'float'> = float(1);
  for (let i = 0; i < clearance.trunk.most; i++) {
    const trunk = sight.trunks.element(i) as unknown as Node<'vec4'>;
    const here = step(length(spot.sub(trunk.xy)), 0.1);
    drawn = drawn.mul(mix(float(1), trunk.z, here));
  }
  return near.and(speckle().lessThan(drawn));
}
