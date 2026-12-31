// Starts the dev server with creatures that get thirsty ten times as fast, to try drinking. The built game has none of this.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import tuning from '../shared/tuning/tuning.json' with { type: 'json' };

const { needs, reserves } = tuning;
const file = join(mkdtempSync(join(tmpdir(), 'terrain-thirsty-')), 'tuning.json');
writeFileSync(
  file,
  JSON.stringify({
    ...tuning,
    needs: { ...needs, waterLoss: { ...needs.waterLoss, value: needs.waterLoss.value * 10 } },
    reserves: { ...reserves, parchMinutes: { ...reserves.parchMinutes, value: 1 } },
  }),
);
const { status } = spawnSync('pnpm', ['run', 'dev'], {
  stdio: 'inherit',
  env: { ...process.env, TERRAIN_TUNING: file },
});
process.exit(status ?? 1);
