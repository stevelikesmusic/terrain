import type { Design } from '@terrain/shared/design/format.ts';
import { clamp } from '@terrain/shared/movement/point.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import { backbone, type LitPart } from './backbone.ts';
import { drawFace } from './face-shape.ts';
import { type Detail, FINENESS } from './fineness.ts';
import { drawLeg } from './leg-shape.ts';
import { blend, linear } from './paint.ts';
import { smoothly } from './point.ts';
import { capped, type Paint, type Shape, Surface } from './surface.ts';

export type { LitPart } from './backbone.ts';
export type { Detail } from './fineness.ts';
export type { Shape } from './surface.ts';

/**
 * Draws a body straight from its design and the places of its pieces: one smooth surface from the tail to the nose, and
 * legs whose tops melt into it. `chosen` is the id of a pair of legs to light up, and `lit` another part.
 * A body that is drawn again and again does so on a `surface` of its own, and then its last shape is drawn over.
 */
export function bodyShape(
  design: Design,
  volumes: Volume[],
  detail: Detail,
  chosen?: number,
  lit?: LitPart,
  surface = new Surface(),
): Shape {
  const fine = FINENESS[detail];
  surface.clear();
  const [base, belly] = [linear(design.color.base), linear(design.color.belly)];
  const trunk = volumes.filter(({ limb }) => limb === undefined);

  // A few shades from the back to the belly, made once.
  const shades = Array.from({ length: 33 }, (_, i) => blend(base, belly, i / 32));
  const bright = shades.map(litUp);
  const { rings, parts } = backbone(trunk, fine.trunk);
  const partAt = (ring: number) => parts[clamp(ring - fine.cap, 0, parts.length - 1)];
  const underneath = (up: number, ring: number) =>
    (lit !== undefined && partAt(ring) === lit ? bright : shades)[
      Math.round(smoothly((-up - 0.15) / 0.6) * 32)
    ] as Paint;
  surface.tube(capped(rings, fine.cap), fine.trunk.around, underneath);

  const limbs = new Set(volumes.flatMap(({ limb }) => limb ?? []));
  for (const limb of limbs) {
    const isChosen = chosen !== undefined && limb.startsWith(`${chosen} `);
    const color = isChosen ? litUp(base) : base;
    drawLeg(
      surface,
      volumes.filter((one) => one.limb === limb),
      trunk,
      color,
      fine,
    );
  }
  drawFace(surface, design, trunk, base, fine);
  return surface.shape();
}

const litUp = (color: Paint) => blend(color, [1, 1, 0.8], 0.22);
