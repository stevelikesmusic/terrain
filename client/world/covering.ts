import type { Shape } from '../view/capsules.ts';
import clearance from './clearance.json' with { type: 'json' };

/*
 * What stands between the eye and your creature: its outline in the world, and how much of a tree's trunk is drawn
 * where it covers that. Trunks are upright, so this is worked out over the ground.
 */

/** Your creature as a flattened ball: where its middle is, the way it faces and how far it reaches from there. */
export interface Outline {
  middle: { x: number; y: number; z: number };
  heading: number;
  side: number;
  high: number;
  long: number;
}

export function outlineOf(
  at: { x: number; y: number; z: number },
  heading: number,
  { back, front, side, top }: Shape,
): Outline {
  const ahead = (front + back) / 2;
  return {
    middle: {
      x: at.x + Math.sin(heading) * ahead,
      y: at.y + top / 2,
      z: at.z + Math.cos(heading) * ahead,
    },
    heading,
    side,
    high: top / 2,
    long: (front - back) / 2,
  };
}

type Place = { x: number; z: number };

/** The radius is that of the bark, in metres. */
export interface Trunk {
  radius: number;
}

/** From 0 at `none` to 1 at `full`, gently at both ends. */
function eased(none: number, full: number, at: number) {
  const share = Math.min(1, Math.max(0, (at - none) / (full - none)));
  return share * share * (3 - 2 * share);
}

/** How much of the creature this trunk covers from here, from 0 to 1. */
function covers(eye: Place, { middle, heading, side, long }: Outline, trunk: Place & Trunk) {
  const { softMetres, depthMetres } = clearance.trunk;
  const [east, south] = [middle.x - eye.x, middle.z - eye.z];
  const away = Math.hypot(east, south) || 1;
  const [x, z] = [trunk.x - eye.x, trunk.z - eye.z];
  const along = (x * east + z * south) / away;
  const beside = Math.abs(x * south - z * east) / away;
  // Half of how wide the creature looks from here.
  const turned = Math.atan2(east, south) - heading;
  const half = Math.hypot(side * Math.cos(turned), long * Math.sin(turned));
  const share = Math.min(1, Math.max(0, along / away));
  const reach = trunk.radius + half * share;
  return (
    eased(reach + softMetres, reach, beside) *
    eased(0, depthMetres, away - along) *
    eased(-depthMetres, 0, along)
  );
}

/** The share of a trunk that is drawn: less in front of your creature, and very little right in front of the eye. */
export function keptOfTrunk(
  eye: Place,
  creature: Outline | undefined,
  trunk: Place & Trunk,
): number {
  const { keeps, atEyeKeeps, eyeFromMetres, eyeToMetres } = clearance.trunk;
  const gap = Math.hypot(trunk.x - eye.x, trunk.z - eye.z) - trunk.radius;
  const near = 1 - eased(eyeToMetres, eyeFromMetres, gap) * (1 - atEyeKeeps);
  if (!creature) return near;
  return Math.min(near, 1 - covers(eye, creature, trunk) * (1 - keeps));
}
