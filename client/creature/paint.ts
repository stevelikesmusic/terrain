import type { Paint } from './surface.ts';

export const blend = (a: Paint, b: Paint, share: number) =>
  a.map((value, i) => value + ((b[i] as number) - value) * share) as Paint;

/** From a color as written in a web page, like #2457a6. */
export function linear(hex: string): Paint {
  return [1, 3, 5]
    .map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)) as Paint;
}

/** The same color, darker and stronger. */
export const deeper = (color: Paint) => color.map((value) => value ** 1.45 * 0.68) as Paint;

export const litUp = (color: Paint) => blend(color, [1, 1, 0.8], 0.22);
