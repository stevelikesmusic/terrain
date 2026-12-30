import {
  cameraPosition,
  dot,
  fract,
  length,
  positionWorld,
  saturate,
  screenCoordinate,
  sin,
  vec2,
} from 'three/tsl';
import type { Scene } from './plant-materials.ts';

/* What of the plants is cleared from the eye's view. */

/** How far round the line from the eye to your creature leaves and bark are cleared away, in metres. */
const CLEAR_METRES = 1.7;

/** A made-up number from 0 to 1 that differs from one point of the screen to the next. */
const speckle = () => fract(sin(dot(screenCoordinate.xy.floor(), vec2(12.99, 78.23))).mul(43758.5));

/** False where a point stands between the eye and your creature, so that nothing hides it. */
export function outOfTheWay({ focus }: Scene) {
  const toPoint = positionWorld.sub(cameraPosition);
  const toFocus = focus.sub(cameraPosition);
  const share = dot(toPoint, toFocus).div(dot(toFocus, toFocus));
  const beside = length(toPoint.sub(toFocus.mul(saturate(share))));
  const thinned = beside.div(CLEAR_METRES).greaterThan(speckle().mul(0.4).add(0.6));
  // Behind the creature it hides nothing. Right in front of the eye it would fill the screen.
  return share
    .greaterThan(1)
    .or(thinned)
    .and(length(toPoint).greaterThan(speckle().add(0.8)));
}
