import type { Design } from '../design/format.ts';
import { copies } from '../design/rules.ts';
import type { Tuning } from '../tuning/tuning.ts';
import type { BodyTraits } from './body.ts';
import { partSizes } from './senses.ts';

export type GrowthTuning = Pick<Tuning, 'growth'>;

export const legCount = ({ parts }: Design): number => {
  const byId = new Map(parts.map((part) => [part.id, part]));
  return parts.reduce((n, part) => n + (part.type === 'leg' ? copies(part, byId) : 0), 0);
};

/** How much of the growth budget a body takes: its size, its legs, its eyes and ears, and its organs. */
export function growthOf(
  design: Design,
  { dryWeightKg }: Pick<BodyTraits, 'dryWeightKg'>,
  { growth }: GrowthTuning,
): number {
  const { heart, lungs, gills, brain, stomach } = design.organs;
  return (
    growth.perKilo * dryWeightKg +
    growth.perLeg * legCount(design) +
    growth.perSense * (partSizes(design, 'eye').total + partSizes(design, 'ear').total) +
    (growth.perOrgan * (heart + lungs + gills + brain + stomach)) / 100
  );
}
