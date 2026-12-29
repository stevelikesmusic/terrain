import { expect, test } from 'vitest';
import { viewSettings } from './settings.ts';

const mac = { address: '', saved: null, touch: false, development: false };

test('a phone or tablet starts on Low and a computer on High', () => {
  expect(viewSettings({ ...mac, touch: true }).quality).toBe('low');
  expect(viewSettings(mac).quality).toBe('high');
});

test('what the player chose last wins, and nonsense is ignored', () => {
  expect(viewSettings({ ...mac, saved: 'low' }).quality).toBe('low');
  expect(viewSettings({ ...mac, touch: true, saved: 'high' }).quality).toBe('high');
  expect(viewSettings({ ...mac, touch: true, saved: 'ultra' }).quality).toBe('low');
});

test('players do not see the frame rate, but developers do, and anyone who asks in the address', () => {
  expect(viewSettings(mac).showFrameRate).toBe(false);
  expect(viewSettings({ ...mac, development: true }).showFrameRate).toBe(true);
  expect(viewSettings({ ...mac, address: '?fps' }).showFrameRate).toBe(true);
});

test('the address can ask for WebGL2, to check on a computer what a phone draws', () => {
  expect(viewSettings(mac).forceWebGL).toBe(false);
  expect(viewSettings({ ...mac, address: '?fps&webgl' }).forceWebGL).toBe(true);
});

test('the address can hold the sky still, to look at any time of day', () => {
  expect(viewSettings(mac).skyHeldAt).toBeUndefined();
  expect(viewSettings({ ...mac, address: '?sky=600' }).skyHeldAt).toBe(600);
  expect(viewSettings({ ...mac, address: '?sky=noon' }).skyHeldAt).toBeUndefined();
  expect(viewSettings({ ...mac, address: '?sky=' }).skyHeldAt).toBeUndefined();
  expect(viewSettings({ ...mac, address: '?sky=600s' }).skyHeldAt).toBeUndefined();
  expect(viewSettings({ ...mac, address: '?sky=1e999' }).skyHeldAt).toBeUndefined();
  expect(viewSettings({ ...mac, address: '?sky=-5' }).skyHeldAt).toBeUndefined();
  expect(viewSettings({ ...mac, address: '?sky=0' }).skyHeldAt).toBe(0);
});
