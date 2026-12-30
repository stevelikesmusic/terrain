import { expect, test } from 'vitest';
import { starter } from '../design/starter.ts';
import { bodiesSeen } from './seen-bodies.ts';

test('those who are seen take up the ground that their body needs, and one of unknown size takes up none', () => {
  const [small, large] = [
    { behind: 0.1, ahead: 0.2, room: 0.3 },
    { behind: 1, ahead: 2, room: 0.6 },
  ];
  const looks = [
    { ids: [-1, -2], creature: starter, size: small },
    { ids: [-3], creature: starter, size: large },
    { ids: [-4], creature: starter },
  ];
  const seen = [-3, -2, -4, -5].map((id) => ({ id, x: id, z: 5, heading: 1 }));
  expect(bodiesSeen(looks, seen)).toEqual([
    { x: -3, z: 5, heading: 1, ...large },
    { x: -2, z: 5, heading: 1, ...small },
  ]);
});
