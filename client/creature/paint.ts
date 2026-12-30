import type { Paint } from './surface.ts';

export const blend = (a: Paint, b: Paint, share: number) =>
  a.map((value, i) => value + ((b[i] as number) - value) * share) as Paint;

/** From a color as written in a web page, like #2457a6. */
export function linear(hex: string): Paint {
  return [1, 3, 5]
    .map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)) as Paint;
}
