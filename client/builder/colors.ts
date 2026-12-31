import type { Design } from '@terrain/shared/design/format.ts';
import { accentFor, paint } from './shaping.ts';

export const COLORS = {
  Orange: '#f2a03d',
  Red: '#e8604c',
  Pink: '#f08bb4',
  Purple: '#8e5bd0',
  Blue: '#3f7fd6',
  'Light blue': '#5cc3e8',
  Teal: '#2aa198',
  Green: '#5fae4b',
  Lime: '#b5cf3f',
  Yellow: '#f7cf46',
  Brown: '#9a6a42',
  Gray: '#8b929c',
};

/**
 * Gives a creature one color after another. Its pattern gets another color only while its own can't be seen, so a player
 * who tries them all still has the pattern they came with.
 */
export function colorPicker() {
  let own: string | undefined;
  return (design: Design, base: string): Design => {
    const { accent, base: before } = design.color;
    if (own === undefined || accent !== accentFor(before, own)) own = accent;
    return paint(design, base, own);
  };
}
