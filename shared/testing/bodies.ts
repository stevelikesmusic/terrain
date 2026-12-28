import type { Design, Part, PartOf, PartType } from '../design/format.ts';
import file from '../tuning/tuning.json' with { type: 'json' };
import { readTuning } from '../tuning/tuning.ts';

const read = readTuning(JSON.stringify(file));
if (!read.ok) throw new Error(read.problems.join('\n'));
/** The numbers the game ships with. */
export const tuning = read.tuning;

/** A copy of a design with something changed. */
export function change(design: Design, edit: (copy: Design) => void): Design {
  const copy: Design = JSON.parse(JSON.stringify(design));
  edit(copy);
  return copy;
}

const isType =
  <T extends PartType>(type: T) =>
  (part: Part): part is Extract<Part, PartOf<T>> =>
    part.type === type;

export const partsOf = <T extends PartType>(design: Design, type: T) =>
  design.parts.filter(isType(type));

export const withoutParts = (design: Design, ...types: PartType[]) =>
  change(design, (copy) => {
    copy.parts = copy.parts.filter(({ type }) => !types.includes(type));
  });
