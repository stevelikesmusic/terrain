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
