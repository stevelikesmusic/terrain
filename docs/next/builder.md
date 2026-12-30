# Next task for `builder`: finish the walk, then friends see each other's creatures

You build the creatures of Terrain. Your worktree is `terrain-own-walk`, on the branch `a2-own-walk`.

## First: finish 68, and only finish it
[68](https://github.com/stevelikesmusic/terrain/pull/68), every body walks its own way at its own pace, is built.
**[Your handoff](https://github.com/stevelikesmusic/terrain/pull/68#issuecomment-8210983326) says where it stands. Don't begin the walk again.**
What's left: `reviewer` looks at what changed since 71384ee, any fixes from that, and green checks. Nobody has watched it in the valley
since the last change, so do that before the approval. Then send `leader` the link with the steps for the user to try it.
`builder-2` waits for 68 with the tree trunks, so it comes before everything else.

## Then: friends see each other's creatures
Start from main once 68 is merged, on a new branch. Two pull requests.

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
