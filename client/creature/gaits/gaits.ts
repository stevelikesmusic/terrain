import type { Build, Gait } from './gait.ts';
import { gallop } from './gallop.ts';
import { hop } from './hop.ts';
import { run } from './run.ts';
import { trot } from './trot.ts';
import { walk } from './walk.ts';

/** All ways to run. A body takes the first one that suits it, and every body can do the last. */
const gaits: Gait[] = [gallop, trot, hop, run, walk];

export const runOf = (build: Build): Gait => gaits.find(({ suits }) => suits(build)) ?? walk;
