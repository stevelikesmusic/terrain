import type { Color } from '@terrain/shared/design/format.ts';
import { blend } from '../paint.ts';
import { minus, size, smoothly } from '../point.ts';
import type { Paint, Ring, SkinAt } from '../surface.ts';
import type { BodySkin, Tones } from './body-skin.ts';

export interface LegLook {
  tones: Tones;
  pattern: Color['pattern'];
  /** The skin that the leg grows out of. */
  body: BodySkin | undefined;
}

/** The color of the lower end of a leg. */
const ankleColor = ({ tones }: LegLook) => blend(tones.flank, tones.back, 0.7);
export const footColor = (look: LegLook): Paint => blend(ankleColor(look), [0, 0, 0], 0.12);

/**
 * What a leg looks like. Where it leaves the body, up to the ring `lastNear`, it has exactly the color and the pattern
 * that the body has there, and within `reach` metres they turn into its own.
 */
export function legSkin(rings: Ring[], reach: number, lastNear: number, look: LegLook): SkinAt {
  const { tones, pattern, body } = look;
  if (!body) return () => ({ color: tones.flank });
  const thickest = Math.max(...rings.map(({ radius }) => radius));
  let far = 0;
  const alongs = rings.map(({ at, radius }, i) => {
    const before = rings[i - 1];
    if (before) far += size(minus(at, before.at)) / (Math.PI * Math.max(radius, thickest / 2));
    return far;
  });
  const ankle = ankleColor(look);
  return (ring, round, at) => {
    const share = ring / (rings.length - 1);
    const own = {
      color: blend(tones.flank, ankle, smoothly((share - 0.35) / 0.5)),
      // The lower leg stays free, so that a small foot doesn't end in half a spot.
      pattern: (1 - smoothly((share - 0.45) / 0.35)) * (pattern === 'stripes' ? 0.7 : 1),
    };
    const onLeg: [number, number] = [alongs[ring] as number, round];
    // One ring more, which is all leg, still knows its place on the body, for what is between the two.
    if (ring > lastNear + 1) return { ...own, onLeg, leg: 1 };
    const { skin, away } = body.nearest(at);
    const melts = ring > lastNear ? 0 : smoothly(1 - away / reach);
    const { onBody = [0, 0], pattern: there = 0 } = skin;
    return {
      color: blend(own.color, skin.color, melts),
      pattern: own.pattern + (there - own.pattern) * melts,
      ...{ onBody, onLeg, leg: 1 - melts },
    };
  };
}
