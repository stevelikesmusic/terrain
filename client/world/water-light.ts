import type { Light, Triple } from './sky-light.ts';
import water from './water.json' with { type: 'json' };

interface Waters {
  waterAt(x: number, z: number): { level: number } | undefined;
}

/** How far below the surface of the water this place is, or nothing when it is not under water. */
export function depthUnder(
  valley: Waters,
  { x, y, z }: { x: number; y: number; z: number },
): number | undefined {
  const depth = (valley.waterAt(x, z)?.level ?? Number.NEGATIVE_INFINITY) - y;
  return depth > 0 ? depth : undefined;
}

const times = (a: Triple, b: readonly number[], share = 1) =>
  a.map((v, i) => v * (b[i] as number) * share) as Triple;

/** The light this deep under water, and the color of the water that swallows what is far away. */
export function sunken(light: Light, depth: number): { light: Light; water: Triple } {
  const dim = Math.exp(-water.darkensPerMetre * depth);
  const [red, green, blue] = light.sky;
  const daylight = 0.1 + 0.9 * (0.3 * red + 0.6 * green + 0.1 * blue);
  const color = times(water.color as Triple, [daylight, daylight, daylight], dim);
  return {
    water: color,
    light: {
      ...light,
      lampColor: times(light.lampColor, water.lampTint),
      lampStrength: light.lampStrength * water.lampKeeps * dim,
      fillColor: times(light.fillColor, water.lampTint),
      fillStrength: light.fillStrength * dim,
      sky: color,
      cloud: color,
      stars: 0,
    },
  };
}
