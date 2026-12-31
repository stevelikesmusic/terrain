# Next task for `builder`: zooming, then creatures that grow up

You make the creatures of Terrain. Running, swimming and the animals are in the game, or go in with
[94](https://github.com/stevelikesmusic/terrain/pull/94), where your handoff is, in the comments: read it first.

Work in your worktree `~/dev/terrain-own-walk`, on a new branch from `origin/main` for each pull request.

## 1. Zooming in the valley (small)
The last open part of "Camera and controls" in J1. The player zooms in and out with the wheel, a pinch on a trackpad, two fingers on a
touch screen, and two keys, as in the creature builder: share what is there already. Zoomed in, the creature stays in sight and nothing cuts
through the camera, also among trees, on a slope and at the water's surface. Zoomed out, it stays within what the game can draw smoothly. The
default stays as it is now. On a touch screen, walking with the left thumb while looking with the right must never turn into a zoom.

## 2. Creatures that grow up: how they look
**Why:** in Terrain a creature hatches as a baby and grows to young, adult and elder. Children should love their baby at first sight, and still
recognize their own design in it. This begins A3 in the [stage 1A plan](../superpowers/plans/2026-12-28-stage-1a-plan.md). **This step is only
how each age looks and moves, and seeing it in the creature builder.** Living through the ages in the valley comes with "First life" (J2).

- **One function turns a design and an age into the body to draw.** The design itself is never changed and nothing new is saved. The rules for
  size and pace by age are there: `ageAt` in `shared/biology/age.ts`. Use them as they are.
- **A baby** is small, with a bigger head and eyes for its size, a shorter snout, neck, tail and legs, and thicker feet. Horns and the like are
  only buds. **Young** is between baby and adult. **Adult** is the design exactly as it is now. **An elder** is as big as an adult, a little lower and
  slower, with paler colors round the face. It looks dignified, and never sick or sad.
- Growing is smooth: every age between two stages gives a sound body, without jumps.
- **Every body can grow up**: the first creature, the examples, a legless one, one on two legs, one with six legs, a tall one. The baby must stand,
  walk, run and swim with the ways to move that are there. Its steps are quicker, as its size asks.
- **In the creature builder**, the player can look at their creature at each age, with pictures and few words, readable at 7, by touch and by keys.
  Shaping always changes the adult. What the player sees while they shape must stay as quick as it is now.
- The numbers that make a baby a baby go in the tuning file.

## Checks
- Tests first, for **real use cases** (rule 7 in CLAUDE.md): bodies children would make at each of the four stages and one age between each two.
  No runs over many random bodies, unless you're looking for a fault.
- One browser test at most for each pull request.
- Mutation testing has 20 minutes on GitHub: `shared/` only gets what the server will need too.
- No speed tests until `leader` says the Mac is quiet.
- Pictures of the bodies above side by side at the four ages, on a branch of their own, and steps with which the user can try it. **Show `leader` the
  first pictures of the babies before you finish the rest**: the user will want a say in how they look.

## Not in this task
Age on the server or in the saved game, eggs and the nest, wounds and healing, dying, animals' babies, and new sounds.

## How
Commit and push after each working step. `builder-2` works on thirst: the water drop, a button and a head that goes down to drink. It changes
`client/ui`, `client/input` and a little in `client/creature`. Talk to it before you change the same files. The repository is public: no names of
children, invites, addresses or personal folder paths in anything you post. Ask `reviewer` for each review, and message `leader` when a pull
request is approved and green, or when you're blocked.
