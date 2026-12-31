import type { Volume } from '@terrain/shared/movement/trunk.ts';
import type { AgedBody } from './at-age.ts';
import { backbone, type LitPart } from './backbone.ts';
import { drawFace } from './face-shape.ts';
import { type Detail, FINENESS } from './fineness.ts';
import { drawLeg } from './leg-shape.ts';
import { linear, litUp } from './paint.ts';
import { BodySkin, tonesOf } from './skin/body-skin.ts';
import { capped, type Paint, type Shape, Surface } from './surface.ts';

export type { LitPart } from './backbone.ts';
export type { Detail } from './fineness.ts';
export type { Shape } from './surface.ts';

/** The skin of an old face, paler towards the nose. */
const PALE: Paint = [0.86, 0.83, 0.78];

/**
 * Draws a body straight from its design and the places of its pieces: one smooth surface from the tail to the nose, and
 * legs whose tops melt into it. `chosen` is the id of a pair of legs to light up, and `lit` another part.
 * A body that is drawn again and again does so on a `surface` of its own, and then its last shape is drawn over.
 */
export function bodyShape(
  design: AgedBody,
  volumes: Volume[],
  detail: Detail,
  chosen?: number,
  lit?: LitPart,
  surface = new Surface(),
): Shape {
  const fine = FINENESS[detail];
  surface.clear();
  const { color, paleFace } = design;
  const [base, belly] = [linear(color.base), linear(color.belly)];
  const tones = tonesOf(base, belly);
  const trunk = volumes.filter(({ limb }) => limb === undefined);

  const line = backbone(trunk, fine.trunk);
  const rings = capped(line.rings, fine.cap);
  const pale = paleFace ? { color: PALE, share: paleFace } : undefined;
  const hips = volumes.flatMap(({ of, from, fromRadius }) =>
    of === 'thigh' ? [{ at: from, radius: fromRadius }] : [],
  );
  const skin = surface.hasSkin
    ? new BodySkin(rings, line, fine.cap, { color, tones, lit, pale, hips })
    : undefined;
  surface.tube(
    rings,
    fine.trunk.around,
    (ring, round, at) => skin?.at(ring, round, at) ?? { color: base },
  );

  const limbs = new Set(volumes.flatMap(({ limb }) => limb ?? []));
  for (const limb of limbs) {
    const isChosen = chosen !== undefined && limb.startsWith(`${chosen} `);
    drawLeg(
      surface,
      volumes.filter((one) => one.limb === limb),
      trunk,
      { tones: isChosen ? tonesOf(litUp(base), belly) : tones, pattern: color.pattern, body: skin },
      fine,
    );
  }
  drawFace(surface, design, trunk, base, fine);
  return surface.shape();
}
