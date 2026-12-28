# Terrain

A 3D creature-building survival game for children. Start with [CLAUDE.md](CLAUDE.md) for the rules, then the
[design](docs/superpowers/specs/2026-12-28-terrain-stage-1-design.md) and
[plan](docs/superpowers/plans/2026-12-28-stage-1a-plan.md).

## Set up

You need [pnpm](https://pnpm.io) 10 or newer. It fetches the right version of itself and of Node.

```sh
pnpm install
pnpm exec playwright install chromium --only-shell   # once per computer
```

## Everyday commands

| Command           | What it does                                           |
| ----------------- | ------------------------------------------------------ |
| `pnpm dev`        | Runs the server and the game, reloading as you edit    |
| `pnpm check`      | Everything quick that CI runs. Do this before you push |
| `pnpm format:fix` | Tidies formatting                                      |
| `pnpm test sky`   | Unit tests whose file name contains "sky"              |

Node runs the TypeScript files directly, so there is no server build. Import files with their `.ts` ending, and
other packages by path: `import { skyAt } from '@terrain/shared/world/sky.ts'`. `shared` runs in both the browser
and the server, so its types include neither.

## Changing how the game plays

Every number that affects play is in [shared/tuning/tuning.json](shared/tuning/tuning.json), with its allowed range and
what it does. Change a `value` and restart the server. If something is wrong, the server says what and does not start.
Each change is kept in `data/tuning-history.jsonl`. A new number also needs its name in `shared/tuning/tuning.ts`.

## The saved game and its backups

The game is saved in `data/terrain.db`, with copies in `data/backups`. How often, and how many are kept, is in the tuning
file. The copies are on the same disk, so they help with a mistake or a damaged file, not with a lost computer.

To go back to a backup:

1. Stop the server.
2. Move `data/terrain.db` out of the way, and also `data/terrain.db-wal` and `data/terrain.db-shm` if they are there.
   A leftover `-wal` file would damage the backup.
3. Copy the backup you want to `data/terrain.db`, and start the server.
