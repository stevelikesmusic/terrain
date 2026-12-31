import type { Place } from './walk.ts';

/** A place or a way: to the east, up, and to the south. */
type Way = readonly [east: number, up: number, south: number];

const long = (way: Way) => Math.hypot(...way);
const unit = (way: Way) => way.map((part) => part / long(way)) as unknown as Way;
const along = (a: Way, b: Way) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const across = ([a, b, c]: Way, [d, e, f]: Way): Way => [
  b * f - c * e,
  c * d - a * f,
  a * e - b * d,
];

/**
 * How a creature that stands here sees a place: a creature lies along the slope, felt this far from its middle. Takes a
 * place as metres east and south of its middle and above the ground under that, and gives it as metres to its left, up
 * from its own back and ahead of it. It is drawn leaning the same way.
 */
export function leaningAt(
  groundAt: (x: number, z: number) => { height: number },
  { x, z, heading }: Place,
  felt: number,
) {
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
  const rise = (east: number, south: number) =>
    (groundAt(x + east * felt, z + south * felt).height -
      groundAt(x - east * felt, z - south * felt).height) /
    (2 * felt);
  const ahead = unit([sin, rise(sin, cos), cos]);
  const up = unit(across(ahead, [cos, rise(cos, -sin), -sin]));
  const left = across(up, ahead);
  return (place: Way) => ({
    left: along(place, left),
    up: along(place, up),
    ahead: along(place, ahead),
  });
}
