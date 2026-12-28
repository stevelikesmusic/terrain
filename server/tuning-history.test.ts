import { mkdtemp, readFile, rm, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Tuning } from '@terrain/shared/tuning/tuning.ts';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { recordTuning } from './tuning-history.ts';

let folder: string;
let file: string;
const monday = new Date('2027-01-04T10:00:00Z');
const tuesday = new Date('2027-01-05T10:00:00Z');

const sky = (dayLightSeconds: number, nightSeconds: number): Tuning => ({
  sky: { dayLightSeconds, nightSeconds },
});

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'terrain-'));
  // The data folder does not exist before the first start.
  file = join(folder, 'data', 'tuning-history.jsonl');
});
afterEach(() => rm(folder, { recursive: true }));

const history = async () =>
  (await readFile(file, 'utf8'))
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line));

test('a changed number is recorded with its old value, new value and time', async () => {
  await recordTuning(file, sky(480, 240), monday);
  const change = { setting: 'sky.nightSeconds', from: 240, to: 300 };
  expect(await recordTuning(file, sky(480, 300), tuesday)).toEqual([change]);
  expect((await history()).at(-1)).toEqual({ at: '2027-01-05T10:00:00.000Z', ...change });
});

test('the first start records where every number began', async () => {
  expect(await recordTuning(file, sky(480, 240), monday)).toEqual([
    { setting: 'sky.dayLightSeconds', from: null, to: 480 },
    { setting: 'sky.nightSeconds', from: null, to: 240 },
  ]);
});

test('starting again without a change adds nothing', async () => {
  await recordTuning(file, sky(480, 240), monday);
  expect(await recordTuning(file, sky(480, 240), tuesday)).toEqual([]);
  expect(await history()).toHaveLength(2);
});

test('a number changed and later put back is recorded both times', async () => {
  await recordTuning(file, sky(480, 240), monday);
  await recordTuning(file, sky(480, 300), monday);
  expect(await recordTuning(file, sky(480, 240), tuesday)).toEqual([
    { setting: 'sky.nightSeconds', from: 300, to: 240 },
  ]);
});

test('a history cut short by a power cut does not stop the server, and later changes stay readable', async () => {
  await recordTuning(file, sky(480, 240), monday);
  const whole = await readFile(file);
  await truncate(file, whole.length - 10);
  expect(await recordTuning(file, sky(480, 240), tuesday)).toEqual([
    { setting: 'sky.nightSeconds', from: null, to: 240 },
  ]);
  expect(await recordTuning(file, sky(480, 240), tuesday)).toEqual([]);
});

test('a history file with stray text in it is kept, not replaced', async () => {
  await recordTuning(file, sky(480, 240), monday);
  await writeFile(file, 'a note from the administrator\n', { flag: 'a' });
  await recordTuning(file, sky(480, 300), tuesday);
  expect(await readFile(file, 'utf8')).toContain('a note from the administrator\n');
});
