# Next task for `builder`: friends see each other's creatures

You build the creatures of Terrain. Your worktree is `terrain-own-walk`.

Your last pull request, every body walks its own way at its own pace, is
[68](https://github.com/stevelikesmusic/terrain/pull/68), and is merged. [Your handoff](https://github.com/stevelikesmusic/terrain/pull/68#issuecomment-8210983326)
and [the last review](https://github.com/stevelikesmusic/terrain/pull/68#issuecomment-8211068209) say what is left. Take its first two small points
along where they fit. Knees of odd bodies that flick wait until the user has tried it.

Start from main on a new branch. Two pull requests.

**1. The glide.** After a network hiccup, a friend who stops goes on gliding, up to 27 cm over 8 seconds. With legs, that shows as feet
that slide. It's in `#waitLess` and `#eased` in `server/world.ts`; see [45](https://github.com/stevelikesmusic/terrain/pull/45). `builder-2` puts
the trunks into the same file: agree with `builder-2` who goes first.

**2. The creatures. Done when** two players in the valley each see the other as the creature they made, moving the way it moves for its
own player.
- The server sends each player's saved creature to the others, when someone joins and when someone changes theirs. It never passes on
  what a device says it looks like, and sends nothing else about a player.
- A friend's body stands, walks, runs, turns and slithers as your own does, from the places the server sends. It has to look right on an
  uneven network too.
- While a friend's creature is being made, the picture doesn't stutter. Show something simple until it's ready.
- 12 creatures at once stay smooth on High and Low. Bodies far away or out of sight may cost less. Say what it costs, measured with
  different creatures and not twelve of the same.
- A friend's creature that can't be read or drawn never stops the game for the others.

Not in this task: names over creatures, waving and other greetings, sound, new parts, skin.

## How
Tests first. **Watch what you change in motion yourself** before asking for a review. Put a short film in the description, kept on a
branch of its own. Ask `leader` for the Mac when you measure frame times. The repository is public: no names of children, invites,
addresses or personal folder paths in anything you post. Ask `reviewer` for a review, and message `leader` when each pull request is
approved, with the steps for the user to try it.
