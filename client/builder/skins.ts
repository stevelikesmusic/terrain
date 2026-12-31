import type { Color, Design } from '@terrain/shared/design/format.ts';

/** Ready-made skins, to put on with one press. The first is the one that the first creature wears. */
export const SKINS = {
  Sunset: {
    ...{ base: '#f2953a', belly: '#ffe6bd', accent: '#b23a48' },
    ...{ pattern: 'spots', patternSize: 42 },
  },
  Lagoon: {
    ...{ base: '#1fa7a0', belly: '#f6e7a8', accent: '#17407f' },
    ...{ pattern: 'stripes', patternSize: 45 },
  },
  Berry: {
    ...{ base: '#8a4fc9', belly: '#f7cfe4', accent: '#ffc24a' },
    ...{ pattern: 'spots', patternSize: 18 },
  },
  Coral: {
    ...{ base: '#ef6a5a', belly: '#ffe3cf', accent: '#fff1d6' },
    ...{ pattern: 'bands', patternSize: 50 },
  },
  Fern: {
    ...{ base: '#63ad45', belly: '#eef2b0', accent: '#1f5f4c' },
    ...{ pattern: 'spots', patternSize: 78 },
  },
  Midnight: {
    ...{ base: '#3a4fae', belly: '#bfe6f2', accent: '#5fe0d0' },
    ...{ pattern: 'stripes', patternSize: 20 },
  },
} as const satisfies Record<string, Color>;

/** Only its colors and its pattern change. What covers it stays, since that decides how warm and heavy it is. */
export const wear = (design: Design, skin: Color): Design => ({ ...design, color: { ...skin } });

export const withoutPattern = (design: Design): Design => ({
  ...design,
  color: { ...design.color, pattern: 'plain' },
});
