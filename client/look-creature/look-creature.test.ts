import { expect, test } from 'vitest';
import { chosenBody } from './look-creature.ts';

test.each([
  ['everyone who opens the game', '', null, 'four'],
  ['a page that asks for no legs', '?body=none', null, 'none'],
  ['a page that asks for something unknown', '?body=wings', null, 'four'],
  ['a device that keeps the plain shapes', '', 'capsule', undefined],
  ['a page that asks for a body, on such a device', '?fps&body=four', 'capsule', 'four'],
])('%s sees the right body', (_, address, saved, body) => {
  expect(chosenBody(address, saved)).toBe(body);
});
