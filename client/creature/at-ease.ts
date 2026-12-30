import { add } from '@terrain/shared/movement/point.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import type { StandingBody } from './standing.ts';
import { Stroll } from './strolling.ts';

/**
 * The pieces of a body that rests. On its legs it stands as it is. Without any that carry it, it lies down just as it
 * does in the valley, where a body is soft and every part of it sinks to the ground.
 */
export function atEase(body: StandingBody): Volume[] {
  if (body.carriedBy === 'legs') return body.volumes;
  const stroll = new Stroll(body, { calm: true });
  stroll.go(0, { x: 0, z: 0, heading: 0 }, () => ({ height: 0 }));
  // In the valley, a creature's place is where its weight is. Here it is where its rump is.
  const back = { x: 0, y: 0, z: body.weightAt.z };
  return stroll.volumes.map((one) => ({
    ...one,
    from: add(one.from, back),
    to: add(one.to, back),
  }));
}
