import { expect, test } from 'vitest';
import { quickStanding, standing } from '../creature/standing.ts';
import { Poses } from './poses.ts';
import { lengthenLegs, paint } from './shaping.ts';
import { starter } from '@terrain/shared/design/starter.ts';

const settled = standing(starter).volumes;

test('a creature stays as it stands when only its color changes, or nothing at all', () => {
  const poses = new Poses();
  poses.settled(starter, settled);
  expect(poses.of(paint(starter, '#2457a6'))).toEqual({ volumes: settled, isSettled: true });
  expect(poses.of(starter)).toEqual({ volumes: settled, isSettled: true });
});

test('a new shape gets a quick pose until its best one is known', () => {
  const poses = new Poses();
  poses.settled(starter, settled);
  const [leg] = starter.parts.filter(({ type }) => type === 'leg');
  const { design } = lengthenLegs(starter, leg?.id ?? 0, 100);
  const { volumes } = quickStanding(design);
  expect(poses.of(design)).toEqual({ volumes, isSettled: false });
});
