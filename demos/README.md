# Demos

The look tests from before the game. They show the look and the movement that the game is heading for, and are kept to
compare with. Nothing in the game may import them, and nothing is copied from them unread.

| Demo | What it shows | Run it |
|---|---|---|
| `forest` | The first look test: a lush clearing with a four-legged creature | `pnpm --filter @terrain/demo-forest dev`, then http://localhost:5178 |
| `bodies` | The second one: the same clearing with 2, 4, 6 or no legs | `pnpm --filter @terrain/demo-bodies dev`, then http://localhost:5180 |

They are packages here, but the format, lint, type and test checks leave them out: they are unchanged spike code, not game
code. Their notes, briefs and credits are in their folders. `pnpm --filter <name> build` checks their types.
