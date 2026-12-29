# Creature builder, step 1: change a body and see it at once

Status: approved by the user on December 29, 2026: a pull changes only the spot, and the dots stay faintly visible (they may be removed later). Saving on the server and entering the valley as this creature follow in the next pull request.

**What you see**
- A page at `/create`, behind the same sign-in. One creature stands on a small round patch of grass, against a soft plain background.
- A button on the game page opens it, in place of the old "Look at the sky" button, and `/create` has a button back to the game.
- It starts as a friendly, round, four-legged body with big eyes. It's one smooth body, not separate balls and tubes, in one color with a paler belly.
- Buttons are large pictures with one or two words. They sit along the bottom on a phone held upright, and down the right side on wider screens: Add legs, Remove legs, Color, Undo, Redo, Start again.

**What you drag**
- **Empty space:** turns the creature round.
- **Nose end or tail end of the body:** stretches or shortens it.
- **Back, side or belly:** makes that spot fatter or thinner. Its neighbors follow a little, so it stays smooth.
- **Top of a leg:** slides that pair along the body. **Foot:** makes the pair longer or shorter.
- Big soft dots show the places to grab, and the chosen part glows. You can also grab the body itself, without hitting a dot exactly.
- Keyboard: Tab goes from dot to dot, arrow keys do what dragging does, and Ctrl or Cmd+Z undoes.

**How it behaves**
- Every drag shows in the same frame. While your finger moves, the legs take a quick, simple stance. When you let go, the creature settles into its best stance in a short, soft movement.
- It can never be broken. At a limit the part stops, its dot wobbles, and a few words say why, such as "That's as long as it goes".
- 0 to 4 pairs of legs. A new pair goes into the widest gap, at a length that reaches the ground. A pair you move is made to reach again if it no longer does. With no legs, it lies on its belly.
- One drag is one undo. "Start again" can be undone too, so it doesn't ask first.
- 12 colors to pick from. The design is kept on this device, so reloading doesn't lose it.

**How it's built**
- The drawing is one mesh with one material, reshaped in place. Aim: about 5 draw calls on Low, shadow included. It's kept separate from the page, so step 2 can use it in the valley.
- Tests first: what each drag does to the design, always valid, undo and redo, and one browser test each for mouse and touch.
- Not included: saving on the server, walking in the valley, friends' creatures, sound, and changing the head or tail.

**Two choices for the user** (bold is what I recommend)
1. Fattening changes **only the spot you drag**, so a child can make a big belly or a thin neck. The other way is to fatten the whole body at once, which is simpler but gives less varied creatures.
2. The dots are **always faintly visible**, so a child sees at once that the body can be pulled. The other way is to show them only after a touch, which looks cleaner.
