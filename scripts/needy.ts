// Starts the dev server with creatures that get hungry and thirsty about ten times as fast, to try eating and drinking.
// The built game has none of this.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import tuning from '../shared/tuning/tuning.json' with { type: 'json' };

const { needs, reserves, drinking, eating } = tuning;
const file = join(mkdtempSync(join(tmpdir(), 'terrain-needy-')), 'tuning.json');
writeFileSync(
  file,
  JSON.stringify({
    ...tuning,
    needs: { ...needs, waterLoss: { ...needs.waterLoss, value: needs.waterLoss.value * 10 } },
    drinking: { ...drinking, leastMinutes: { ...drinking.leastMinutes, value: 0 } },
    eating: {
      ...eating,
      lastsLonger: { ...eating.lastsLonger, value: 1 },
      leastMinutes: { ...eating.leastMinutes, value: 0 },
      regrowMinutes: { ...eating.regrowMinutes, value: 0.5 },
    },
    reserves: {
      ...reserves,
      parchMinutes: { ...reserves.parchMinutes, value: 1 },
      starveMinutes: { ...reserves.starveMinutes, value: 1 },
    },
  }),
);
const { status } = spawnSync('pnpm', ['run', 'dev'], {
  stdio: 'inherit',
  env: { ...process.env, TERRAIN_TUNING: file },
});
process.exit(status ?? 1);
