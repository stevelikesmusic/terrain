import { starter } from '@terrain/shared/design/starter.ts';
import { expect, test } from 'vitest';
import { COLORS, colorPicker } from './colors.ts';

const { accent } = starter.color;

test('the first creature has a color that can be picked, so its button is marked', () => {
  expect(Object.values(COLORS)).toContain(starter.color.base);
});

test('red spots that cannot be seen on red are back with the next color', () => {
  const pick = colorPicker();
  const red = pick(starter, COLORS.Red);
  expect(red.color.accent).not.toBe(accent);
  expect(pick(red, COLORS.Orange).color.accent).toBe(accent);
});

test('trying every color, and shaping in between, loses no spots', () => {
  const pick = colorPicker();
  let design = starter;
  for (const color of Object.values(COLORS)) {
    design = pick(design, color);
    design = { ...design, spine: design.spine.map((one) => ({ ...one, width: one.width + 1 })) };
  }
  expect(pick(design, COLORS.Orange).color.accent).toBe(accent);
});

test('another creature on the same page keeps the color of its own pattern', () => {
  const pick = colorPicker();
  pick(starter, COLORS.Red);
  const other = { ...starter, color: { ...starter.color, accent: '#17407f' } };
  expect(pick(other, COLORS.Red).color.accent).toBe('#17407f');
});
