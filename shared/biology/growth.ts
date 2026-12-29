import type { Design } from '../design/format.ts';
import type { Tuning } from '../tuning/tuning.ts';
import type { BodyTraits } from './body.ts';
import { legCount } from './legs.ts';
import { partSizes } from './senses.ts';

export type GrowthTuning = Pick<Tuning, 'growth'>;

const legMetres = ({ parts }: Design): number =>
  parts.reduce((sum, p) => sum + (p.type === 'leg' ? (p.mirrored ? 2 : 1) * p.length : 0), 0) /
  1000;

/** How much of the growth budget a body takes: its size, its legs and their length, its eyes and ears, and its organs. */
export function growthOf(
  design: Design,
  { dryWeightKg }: Pick<BodyTraits, 'dryWeightKg'>,
  { growth }: GrowthTuning,
): number {
  const { heart, lungs, gills, brain, stomach } = design.organs;
  return (
    growth.perKilo * dryWeightKg +
    growth.perLeg * legCount(design) +
    growth.perLegMetre * legMetres(design) +
    growth.perSense * (partSizes(design, 'eye').total + partSizes(design, 'ear').total) +
    (growth.perOrgan * (heart + lungs + gills + brain + stomach)) / 100
  );
}
