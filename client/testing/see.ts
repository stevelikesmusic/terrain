/// <reference lib="dom" />
import type { Page } from '@playwright/test';

export type Spot = [x: number, y: number];

/** What a player sees at these spots: 'sky', 'ground' or something else. */
export async function seenAt(page: Page, ...spots: Spot[]) {
  return (await colorsAt(page, ...spots)).map(({ red, green, blue }) => {
    if (blue > green + 20 && green > red + 20) return 'sky';
    // The forest is green, and the river's banks are sandy.
    if (green > blue + 15 && red > blue - 15) return 'ground';
    return `red ${red}, green ${green}, blue ${blue}`;
  });
}

/** The average colors of small patches of the screen as a player sees them, from 0 to 255 each. */
export async function colorsAt(page: Page, ...spots: Spot[]) {
  return colorsIn(page, await page.screenshot({ scale: 'css' }), ...spots);
}

/** The same, from a screenshot already taken, where one look has to do for several things. */
export function colorsIn(page: Page, picture: Buffer, ...spots: Spot[]) {
  return page.evaluate(
    async ({ png, places }) => {
      const bytes = Uint8Array.from(atob(png), (letter) => letter.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes]));
      const context = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
      return places.map(([x, y]) => {
        context?.drawImage(bitmap, x - 3, y - 3, 6, 6, 0, 0, 1, 1);
        const [red = 0, green = 0, blue = 0] = context?.getImageData(0, 0, 1, 1).data ?? [];
        return { red, green, blue };
      });
    },
    { png: picture.toString('base64'), places: spots },
  );
}

/** Waits for the first frame. It can take a moment more to reach the screen. */
export const drawn = (page: Page) => page.locator('canvas[data-drawn]').waitFor();
// From where a creature starts: the forest climbing on the right, the sky above, and the river's bank below.
const HILLSIDE: Spot = [600, 200];
const SKY: Spot[] = [
  [300, 80],
  [440, 80],
];
export const wholePicture = ['ground', 'sky', 'sky', 'ground'];
export const picture = (page: Page) => seenAt(page, HILLSIDE, ...SKY, [600, 380]);

/**
 * Whether your creature is still the plain shape, seen by a screen of 800 by 400. It is one deep yellow from top to
 * bottom, and sand and the bodies' own colors are far paler.
 */
export const isPlainShape = async (page: Page) =>
  (await colorsAt(page, [400, 190], [400, 240], [400, 285])).every(
    ({ red, blue }) => red > 3 * blue,
  );

/**
 * Where a creature is on the screen, by its color, and how many points of the screen it covers. Undefined when it
 * can't be seen.
 */
export async function whereIs(page: Page, who: 'you' | 'friend') {
  const picture = await page.screenshot({ scale: 'css' });
  return page.evaluate(
    async ({ png, friend }) => {
      const bytes = Uint8Array.from(atob(png), (letter) => letter.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes]));
      const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
      context?.drawImage(bitmap, 0, 0);
      const { data = [] } = context?.getImageData(0, 0, bitmap.width, bitmap.height) ?? {};
      let [x, y, size] = [0, 0, 0];
      for (let i = 0; i < data.length; i += 4) {
        const [red = 0, green = 0, blue = 0] = [data[i], data[i + 1], data[i + 2]];
        const isPurple = red > green + 40 && blue > green + 40;
        const isYellow = red > green + 10 && green > blue + 40;
        if (friend ? !isPurple : !isYellow) continue;
        size++;
        x += (i / 4) % bitmap.width;
        y += Math.floor(i / 4 / bitmap.width);
      }
      return size > 10 ? { x: x / size, y: y / size, size } : undefined;
    },
    { png: picture.toString('base64'), friend: who === 'friend' },
  );
}

/** The share of the points of the screen that differ between two screenshots, from 0 to 1. */
export function changed(page: Page, before: Buffer, after: Buffer): Promise<number> {
  return page.evaluate(
    async (pictures) => {
      const [a, b] = await Promise.all(
        pictures.map(async (png) => {
          const bytes = Uint8Array.from(atob(png), (letter) => letter.charCodeAt(0));
          const bitmap = await createImageBitmap(new Blob([bytes]));
          const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
          context?.drawImage(bitmap, 0, 0);
          const { data } = context?.getImageData(0, 0, bitmap.width, bitmap.height) ?? {};
          return new Uint32Array(data?.buffer ?? new ArrayBuffer(0));
        }),
      );
      if (!a?.length || a.length !== b?.length) throw new Error('Two pictures of one size needed');
      return a.filter((point, i) => point !== b[i]).length / a.length;
    },
    [before.toString('base64'), after.toString('base64')],
  );
}
