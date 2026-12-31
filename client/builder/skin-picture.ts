import type { Color } from '@terrain/shared/design/format.ts';
import { linear } from '../creature/paint.ts';
import { patternRound, toneAt, tonesOf } from '../creature/skin/body-skin.ts';
import { GONE, PAINTED_FROM, patternAt, spotSize } from '../creature/skin/pattern-picture.ts';

const POINTS = 64;
/** How much of the way from the back to the belly one of these pictures shows. */
const SHOWS = 0.95;

/** What a skin looks like on the side of a creature, from its back at the top to its belly. */
export function skinPicture(color: Color): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = POINTS;
  const paper = canvas.getContext('2d');
  if (!paper) return canvas;
  const tones = tonesOf(linear(color.base), linear(color.belly));
  const accent = linear(color.accent);
  const spot = spotSize(color.patternSize);
  const layer = { plain: 0, spots: 0, stripes: 1, bands: 2 }[color.pattern];
  const from = PAINTED_FROM[color.pattern];
  const picture = paper.createImageData(POINTS, POINTS);
  for (let y = 0; y < POINTS; y++)
    for (let x = 0; x < POINTS; x++) {
      const [along, round] = [(x / POINTS) * SHOWS, (y / POINTS) * SHOWS];
      const inside = patternAt(along / spot, round / spot)[layer] as number;
      const edge = GONE + (from - GONE) * patternRound(color.pattern, round);
      const isPainted = color.pattern !== 'plain' && inside > edge;
      const seen = isPainted ? accent : toneAt(tones, round);
      const lit = seen.map(
        (value) => 255 * (value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055),
      );
      picture.data.set([...lit, 255], (y * POINTS + x) * 4);
    }
  paper.putImageData(picture, 0, 0);
  return canvas;
}
