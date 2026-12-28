import type { Range } from './limits.ts';

export interface Problem {
  /** Where in the design, such as `parts.3.length`. Empty when it is about the whole design. */
  at: string;
  why: string;
}

/**
 * Reads one value from an untrusted source. When something is wrong it adds a problem, and what it returns must not be
 * used; callers look at the problems before touching the result.
 */
export type Reader<T> = (value: unknown, at: string, problems: Problem[]) => T;

const NOTHING = undefined as never;

/** For a field that had to be checked before the rest could be read. */
export const alreadyChecked =
  <T>(): Reader<T> =>
  (value) =>
    value as T;

export const wholeNumber =
  ({ min, max }: Range): Reader<number> =>
  (value, at, problems) => {
    if (typeof value !== 'number') problems.push({ at, why: 'wrong-kind' });
    else if (!Number.isInteger(value)) problems.push({ at, why: 'not-whole' });
    else if (value < min) problems.push({ at, why: 'too-small' });
    else if (value > max) problems.push({ at, why: 'too-big' });
    // Adding 0 turns -0 into plain 0, which is what it would be saved as.
    else return value + 0;
    return NOTHING;
  };

export const trueOrFalse: Reader<boolean> = (value, at, problems) => {
  if (typeof value === 'boolean') return value;
  problems.push({ at, why: 'wrong-kind' });
  return NOTHING;
};

export const oneOf =
  <T extends string>(choices: readonly T[]): Reader<T> =>
  (value, at, problems) => {
    const choice = choices.find((c) => c === value);
    if (choice !== undefined) return choice;
    problems.push({ at, why: 'unknown-choice' });
    return NOTHING;
  };

export const isHexColor = (text: string) => /^#[0-9a-f]{6}$/.test(text);

export const hexColor: Reader<string> = (value, at, problems) => {
  if (typeof value === 'string' && isHexColor(value)) return value;
  problems.push({ at, why: 'not-a-color' });
  return NOTHING;
};

/** A list, refused before any of it is read when it is too long. */
export const listOf =
  <T>(read: Reader<T>, { min, max }: Range): Reader<T[]> =>
  (value, at, problems) => {
    if (!Array.isArray(value)) problems.push({ at, why: 'wrong-kind' });
    else if (value.length < min) problems.push({ at, why: 'too-few' });
    else if (value.length > max) problems.push({ at, why: 'too-many' });
    else return value.map((item, i) => read(item, `${at}.${i}`, problems));
    return NOTHING;
  };

/** An object with exactly these fields. */
export const objectOf =
  <T extends object>(readers: { [K in keyof T]: Reader<T[K]> }): Reader<T> =>
  (value, at, problems) => {
    if (!isObject(value)) {
      problems.push({ at, why: 'wrong-kind' });
      return NOTHING;
    }
    const inside = (key: string) => (at === '' ? key : `${at}.${key}`);
    // One is enough to refuse it. Naming them all would let a stranger make us build an endless list.
    const unknown = Object.keys(value).find((key) => !Object.hasOwn(readers, key));
    if (unknown !== undefined) problems.push({ at: inside(unknown), why: 'unknown-field' });
    const result: Partial<T> = {};
    for (const key in readers) {
      if (Object.hasOwn(value, key)) result[key] = readers[key](value[key], inside(key), problems);
      else problems.push({ at: inside(key), why: 'missing' });
    }
    return result as T;
  };

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
