import { type SkyLengths, skyAt } from '@terrain/shared/world/sky.ts';

/** A direction as east, up and south, or a color as red, green and blue from 0 to 1, as written in a web page. */
export type Triple = [number, number, number];

export interface Light {
  sun: Triple;
  moon: Triple;
  /** Where the one strong light comes from: the sun by day and the moon by night. */
  lamp: Triple;
  lampColor: Triple;
  lampStrength: number;
  /** The soft light from all over the sky, and from the ground. */
  fillColor: Triple;
  fillStrength: number;
  sky: Triple;
  cloud: Triple;
  /** How clearly the stars show, from 0 to 1. */
  stars: number;
}

const NOON = { sky: [0.56, 0.72, 0.91], cloud: [1, 1, 1], lamp: [1, 0.95, 0.85] } as const;
const LOW = { sky: [0.88, 0.6, 0.45], cloud: [1, 0.76, 0.6], lamp: [1, 0.68, 0.42] } as const;
const NIGHT = { sky: [0.06, 0.09, 0.19], cloud: [0.2, 0.23, 0.34], lamp: [0.6, 0.72, 1] } as const;

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => clamp(x) * clamp(x) * (3 - 2 * clamp(x));
const mix = (a: readonly number[], b: readonly number[], share: number) =>
  a.map((v, i) => v + ((b[i] as number) - v) * share) as Triple;

/** A body in the sky, this far along its way from east, through the high south, to west. */
function inTheSky(angle: number): Triple {
  const [x, y, z] = [Math.cos(angle), Math.sin(angle), 0.45 * Math.abs(Math.sin(angle))];
  const length = Math.hypot(x, y, z);
  return [x / length, y / length, z / length];
}

/** How the valley is lit when the terrain has been awake this long. */
export function lightAt(seconds: number, lengths: SkyLengths): Light {
  const { phase, progress } = skyAt(seconds, lengths);
  const angle = Math.PI * (phase === 'day' ? progress : 1 + progress);
  const sun = inTheSky(angle);
  const moon = inTheSky(angle - Math.PI);
  // From -1 at midnight to 1 at noon.
  const height = Math.sin(angle);
  const day = smooth(height / 0.45);
  const night = smooth(-height / 0.3);
  const colors = (part: keyof typeof NOON) =>
    height > 0 ? mix(LOW[part], NOON[part], day) : mix(LOW[part], NIGHT[part], night);
  const up = height > 0;
  return {
    sun,
    moon,
    lamp: up ? sun : moon,
    lampColor: colors('lamp'),
    // Neither gives light at the horizon, so that changing from one to the other cannot be seen.
    lampStrength: up ? 3 * smooth(height / 0.5) : 0.5 * night,
    fillColor: mix([0.74, 0.85, 1], [0.66, 0.76, 1], night),
    // Strongest while the sun is low, when the lamp gives little.
    fillStrength: up ? 2 - 0.7 * day : 2 - 0.9 * night,
    sky: colors('sky'),
    cloud: colors('cloud'),
    stars: smooth((-height - 0.15) / 0.35),
  };
}

/** A number from 0 to 1 that looks random and is the same on every device. */
export function chance(i: number): number {
  let n = Math.imul(i ^ 0x5bf03635, 0x85ebca6b);
  n = Math.imul(n ^ (n >>> 13), 0xc2b2ae35);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Where one star is, and how big. */
export function starAt(i: number): { direction: Triple; size: number } {
  const height = 0.02 + 0.98 * chance(3 * i + 1);
  const across = Math.sqrt(1 - height * height);
  const around = 2 * Math.PI * chance(3 * i + 2);
  return {
    direction: [across * Math.cos(around), height, across * Math.sin(around)],
    size: 1.8 + 2 * chance(3 * i + 3) ** 3,
  };
}
