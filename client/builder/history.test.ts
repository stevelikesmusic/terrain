import { expect, test } from 'vitest';
import { History } from './history.ts';

test('undo goes back one change at a time, and redo goes forward again', () => {
  const history = new History('egg');
  history.add('chick');
  history.add('hen');
  expect([history.undo(), history.undo()]).toEqual(['chick', 'egg']);
  expect(history.canUndo).toBe(false);
  expect([history.redo(), history.redo()]).toEqual(['chick', 'hen']);
  expect(history.canRedo).toBe(false);
});

test('at either end, undo and redo change nothing', () => {
  const history = new History('egg');
  expect(history.undo()).toBe('egg');
  expect(history.redo()).toBe('egg');
});

test('a new change after undo replaces what was undone', () => {
  const history = new History('egg');
  history.add('chick');
  history.undo();
  history.add('duckling');
  expect(history.canRedo).toBe(false);
  expect(history.undo()).toBe('egg');
});

test('a pull that ended where it began is not a change to undo', () => {
  const history = new History({ length: 5 });
  history.add({ length: 5 });
  expect(history.canUndo).toBe(false);
});

test('it remembers a hundred changes, and forgets the oldest ones first', () => {
  const history = new History(0);
  for (let i = 1; i <= 150; i++) history.add(i);
  while (history.canUndo) history.undo();
  expect(history.now).toBe(50);
});
