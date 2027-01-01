# Terrain

A 3D creature-building survival game for children. Start with [the whole plan in one place](docs/PLAN.md) and
[CLAUDE.md](CLAUDE.md) for the rules, then the [design](docs/superpowers/specs/2026-12-28-terrain-stage-1-design.md) and
[plan](docs/superpowers/plans/2026-12-28-stage-1a-plan.md).

## Set up

You need [pnpm](https://pnpm.io) 10 or newer. It fetches the right version of itself and of Node.

```sh
pnpm install
pnpm exec playwright install chromium --only-shell   # once per computer
```

## Everyday commands

| Command            | What it does                                                                                      |
| ------------------ | ------------------------------------------------------------------------------------------------- |
| `pnpm dev`         | Runs the server and the game, reloading as you edit                                               |
| `pnpm admin`       | Makes a link to the administrator's page, where you add, pause and delete players                 |
| `pnpm invite Fern` | Makes a link that signs one device in as Fern. Add `--new` for a new player                       |
| `pnpm check`       | Everything quick that CI runs. Do this before you push                                            |
| `pnpm mutation`    | Breaks the rules you changed in `shared` and checks that tests notice. Add `--all` for every rule |
| `pnpm merge 12`    | Merges pull request 12, only if every check passed on its latest commit. `leader` only            |
| `pnpm format:fix`  | Tidies formatting                                                                                 |
| `pnpm test sky`    | Unit tests whose file name contains "sky"                                                         |

Node runs the TypeScript files directly, so there is no server build. Import files with their `.ts` ending, and
other packages by path: `import { skyAt } from '@terrain/shared/world/sky.ts'`. `shared` runs in both the browser
and the server, so its types include neither.

Add `?fps` to the game's address to see the frame rate and switch between High and Low, which `pnpm dev` always shows.
Add `?webgl` to draw with WebGL2, as phones do over plain http.

## When a check stops you

- **Test guard:** you changed or removed a test that already existed. If the requirement changed, copy the lines it
  prints into the pull request under "Changed tests" and give the reason. Otherwise the code is wrong, not the test.
  Changes to workflows, settings and scripts are explained the same way under "Changed checks".
- **Mutation:** it lists changes to your code that no test noticed. Add a test for the behavior that broke. Give random tests `randomRuns(2000)`, not a plain number, so they stay quick here.
  Put code that only helps tests, such as a maker of random creatures, in a `testing` folder; it is left out. If a
  change truly makes no difference, write `// Stryker disable next-line <kind>: <reason>` above the line.
- **Push refused:** only documents go straight to `main`. `pnpm install` turns this hook on.

## Changing how the game plays

Every number that affects play is in [shared/tuning/tuning.json](shared/tuning/tuning.json), with its allowed range and
what it does. Change a `value` and restart the server. If something is wrong, the server says what and does not start.
Each change is kept in `data/tuning-history.jsonl`. A new number also needs its name in `shared/tuning/tuning.ts`.

## When a browser test fails

It prints what the game was doing: connections opening and closing, frame times, what draws the picture, and lost graphics.
With `pnpm dev`, the game says such things in the browser's console. The built game says nothing.

## Who may play

Nobody gets anything but the sign-in page until their device is signed in. While the server runs, `pnpm invite Fern --new`
adds a player and prints a link for one device. It works once, for 10 minutes. Leave out `--new` for a player who is
there already. With `pnpm dev`, open the link on port 5173 instead of 3000, at `localhost`.

Each player has one place in the world. Joining on another device takes over from the first.

Each player is one creature. They shape it at `/create`, and "Play as this creature" saves it on the server, which checks it
again. Changes that aren't saved yet stay on the device. A saved creature stays as it is when the tuning changes. Only its
next design has to fit the growth budget.

`pnpm admin` prints a link to the administrator's page, which opens only on this Mac, on a port of its own. There
you can add players, make links with a QR code, see each device and remove it, pause a player, and delete one. You are
signed out after 15 minutes of doing nothing, and always after 4 hours.

Deleting a player erases them from the game and from every backup. If the server stops halfway, it finishes when it next
starts. It can't reach copies made outside the game: a saved game that was moved aside, a copy of the data folder, or the
Mac's own backups and disk snapshots. Delete those yourself.

Who is signed in is kept in `data/sign-in.db`, which is **not** in the backups, so that going back to a backup never lets a
removed device back in. If that file is lost or damaged, move it away and make new links. No progress is lost, but a
paused player is no longer paused.

### On the home network

The game is only for this Mac unless you start it with `TERRAIN_HOME_NETWORK=yes`. Then other devices at home can reach it
at the address it prints, and links lead there. If the Mac is on more than one network, the server lists the addresses to
choose from. It refuses any address that is not on a home network.

Nothing sent there is encrypted yet, so use this for tests only, and remove the test devices afterwards.

## The saved game and its backups

The game is saved in `data/terrain.db`, with copies in `data/backups`. How often, and how many are kept, is in the tuning
file. The copies are on the same disk, so they help with a mistake or a damaged file, not with a lost computer.

If `data/terrain.db` is missing or empty but there are signs of an earlier game, the server does not start. Go back to a
backup, or start a new game by moving the whole `data` folder away.

To go back to a backup:

1. Stop the server.
2. Move `data/terrain.db` out of the way, and also `data/terrain.db-wal` and `data/terrain.db-shm` if they are there.
   A leftover `-wal` file would damage the backup.
3. Copy the backup you want to `data/terrain.db`, and start the server.

## License

[MIT](LICENSE). The pictures and models from others are CC0, and are listed with their source for
[the ground](client/public/ground/CREDITS.md), [the plants](client/public/plants/CREDITS.md) and the look tests of
[bodies](demos/bodies/CREDITS.md) and [the forest](demos/forest/CREDITS.md).
