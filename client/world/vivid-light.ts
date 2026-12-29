import counts from './plant-counts.json' with { type: 'json' };
import type { Light, Triple } from './sky-light.ts';

const mix = (a: Triple, b: readonly number[], share: number) =>
  a.map((v, i) => v + ((b[i] as number) - v) * share) as Triple;

/** High's light: more of it from the sun, and warmer, with what the sun does not reach lit cooler by the sky. */
export function vividly(light: Light): Light {
  const look = counts.high.light;
  // How much this is daylight, by the stars.
  const day = 1 - light.stars;
  return {
    ...light,
    lampColor: mix(light.lampColor, look.sunTint, look.tinted * day),
    lampStrength: light.lampStrength * (1 + (look.sun - 1) * day),
    fillColor: mix(light.fillColor, look.shadeTint, look.tinted),
    fillStrength: light.fillStrength * look.sky,
  };
}
