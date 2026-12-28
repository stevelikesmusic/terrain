import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { Tuning } from '@terrain/shared/tuning/tuning.ts';

export interface TuningChange {
  setting: string;
  /** Null the first time a setting is seen. */
  from: number | null;
  to: number;
}

/**
 * Compares the settings with those of the last start, adds any change to the history file, and returns the changes.
 * The file has one change per line and is only ever added to.
 */
export async function recordTuning(
  historyFile: string,
  tuning: Tuning,
  now: Date,
): Promise<TuningChange[]> {
  const history = await readHistory(historyFile);
  const last = lastValues(history);
  const changes = Object.entries(tuning).flatMap(([group, settings]) =>
    Object.entries(settings).flatMap(([name, to]) => {
      const setting = `${group}.${name}`;
      const from = last.get(setting) ?? null;
      return from === to ? [] : [{ setting, from, to }];
    }),
  );
  if (changes.length > 0) {
    // A power cut can leave half a line, which must not swallow the next one.
    const start = history === '' || history.endsWith('\n') ? '' : '\n';
    const lines = changes.map((change) => `${JSON.stringify({ at: now, ...change })}\n`);
    await mkdir(dirname(historyFile), { recursive: true });
    await appendFile(historyFile, start + lines.join(''));
  }
  return changes;
}

async function readHistory(file: string): Promise<string> {
  try {
    return await readFile(file, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return '';
    throw error;
  }
}

function lastValues(history: string): Map<string, number> {
  const last = new Map<string, number>();
  for (const line of history.split('\n')) {
    try {
      const { setting, to } = JSON.parse(line);
      last.set(setting, to);
    } catch {
      // Half a line, or a note someone added. Neither says what a number was.
    }
  }
  return last;
}
