import { starter } from '@terrain/shared/design/starter.ts';
import type { ServerMessage } from '@terrain/shared/protocol/messages.ts';
import { expect, test } from 'vitest';
import { World } from '../../server/world.ts';
import { Company } from './company.ts';

const settings = {
  ticksPerSecond: 30,
  mostTicksToCatchUp: 15,
  stepsKeptWaiting: 4,
  waitsLessAfterSeconds: 2,
  pace: { walkMetresPerSecond: 2, runMetresPerSecond: 6 },
};
const opened = {
  turn: 1,
  friendsBehindSeconds: 0.1,
  sky: { dayLightSeconds: 100, nightSeconds: 50 },
  creature: starter,
  drinkReach: 3,
};
const water = { left: 0.4, low: false, drinking: false };

function joined() {
  const world = new World(settings);
  const company = new Company();
  const welcome = { ...world.join(), ...opened };
  company.hear(welcome, 0);
  const hear = (more: object = {}) => {
    world.tick();
    company.hear({ ...world.seenBy(welcome.you), ...more } as ServerMessage, 0);
  };
  return { world, company, welcome, hear };
}

test('a device knows how much water its creature has, how far it reaches, and the last step it took', () => {
  const { company, hear } = joined();
  hear();
  expect(company.needs()).toEqual({ water: undefined, reach: 3, isWorn: false, lastStep: 0 });
  hear({ water });
  company.pass(0.1, { x: 0, z: 1, run: false });
  expect(company.needs()).toEqual({ water, reach: 3, isWorn: false, lastStep: 3 });
});

test('a device knows that its creature is worn out, from being slowed, and when it is better', () => {
  const { world, company, welcome, hear } = joined();
  hear();
  world.slow(welcome.you, 0.75);
  hear();
  expect(company.needs()?.isWorn).toBe(true);
  world.slow(welcome.you, 1);
  hear();
  expect(company.needs()?.isWorn).toBe(false);
});

test('after joining again, nothing from before is told', () => {
  const { company, welcome, hear } = joined();
  hear({ water });
  company.hear(welcome, 1);
  expect(company.needs()).toBeUndefined();
});

test('a device knows how much food its creature has, how far it reaches, and which fruit is picked', () => {
  const { company, welcome, hear } = joined();
  const food = { left: 0.4, low: false, full: false, eating: 2 };
  company.hear({ ...welcome, eatReach: 2, eatSeconds: 2.5 } as ServerMessage, 0);
  hear({ food, picked: [[2, 1]] });
  expect(company.needs()).toMatchObject({ food, eatReach: 2 });
  expect(company.fruitOn(2)).toBe(1);
  expect(company.fruitOn(3)).toBe(Number.POSITIVE_INFINITY);
  // All grown back: the server says nothing of it any more.
  hear({ food });
  expect(company.fruitOn(2)).toBe(Number.POSITIVE_INFINITY);
});
