import { type Condition, conditionOf } from '../../../shared/biology/age.ts';
import { bodyTraits } from '../../../shared/biology/body.ts';
import { unhurt } from '../../../shared/biology/health.ts';
import { needsOf } from '../../../shared/biology/needs.ts';
import { drink, eat, fullReserves, passTime } from '../../../shared/biology/reserves.ts';
import type { Design } from '../../../shared/design/format.ts';
import { tuning } from '../../../shared/testing/bodies.ts';

const MINUTES = 60;

/**
 * The share of its time a creature spends in each condition when its player feeds it or gives it a drink as soon
 * as that falls below `from`, and food and water are always at hand. A player who waits for the warning is an
 * ordinary one. Wounds are not part of this yet.
 */
export function sharesOf(design: Design, from: number): Record<Condition, number> {
  const body = bodyTraits(design, { altitude: 0, wetness: 0, roughness: 0 }, tuning);
  const needs = needsOf(design, body, { temperature: 22, sunshine: 0, wetness: 0 }, tuning);
  const resting = { isMoving: false, isProtected: false };
  const shares = { thriving: 0, peckish: 0, suffering: 0 };
  let reserves = fullReserves(needs);
  for (let second = 0; second < MINUTES * 60; second++) {
    reserves = passTime(reserves, needs, 1, resting, tuning);
    shares[conditionOf(reserves, needs, unhurt, tuning)] += 1 / (MINUTES * 60);
    if ((reserves.energy + reserves.digesting) / needs.mostEnergy < from)
      reserves = eat(reserves, needs.mostEnergy, needs);
    if (reserves.water / needs.mostWater < from) reserves = drink(reserves, needs);
  }
  return shares;
}
