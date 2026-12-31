import { dogPaddle } from './dog-paddle.ts';
import { frogKick } from './frog-kick.ts';
import { rowing } from './rowing.ts';
import { tailWave } from './tail-wave.ts';
import type { Build, Way } from './way.ts';

/** All ways to swim with legs. A body takes the first one that suits it, and every body can do the last. */
const ways: Way[] = [tailWave, frogKick, rowing, dogPaddle];

export const wayOf = (build: Build): Way => ways.find(({ suits }) => suits(build)) ?? dogPaddle;
