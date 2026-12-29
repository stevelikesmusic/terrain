# Forest speed test on the Pixel 6

December 29, 2026. The second version of the throwaway forest scene, run by the user: Chrome, WebGL2, home Wi-Fi,
battery 88% and unplugged. The creature stayed on screen in every frame, so the jumping seen in the first test is gone.

## Start, about two minutes, in the order it ran

| Picture | Foliage | Frames a second | ms a frame | Slow frames, ms | Triangles |
|---|---|---|---|---|---|
| 616×1176 | 0% | 35 | 28.6 | 41 | 0.38 M |
| | 50% | 32 | 31.5 | 40 | 0.71 M |
| | 100% | 16 | 63.3 | 94 | 1.06 M |
| | 150% | 15 | 68.0 | 82 | 1.40 M |
| 308×588 | 150% | 10 | 104.1 | 170 | 1.40 M |
| | 100% | 19 | 52.5 | 70 | 1.06 M |
| | 50% | 9 | 106.0 | 188 | 0.71 M |
| | 0% | 21 | 48.5 | 67 | 0.37 M |

## Ten minutes at 100% foliage, 616×1176

12 to 13 frames a second in every minute, 75 to 82 ms a frame, slow frames 105 to 117 ms.

The user saw the creature stutter and jitter later in Start.

## What it tells us

- **The scene is too heavy even without plants:** 35 frames a second at best, with 30 as the aim.
- **Fewer pixels didn't help.** A quarter of them was no faster overall, so a smaller, blurrier picture is not the answer.
- **The phone slowed down during Start.** The same scene without plants went from 35 to 21 frames a second, though it
  had fewer pixels to draw. Heat is likely, but the test can't tell it from other causes, such as the phone saving
  power. After that it held steady for ten minutes.
- **The stutter fits the frame rate:** 9 to 21 a second then, with some frames taking nearly 0.2 seconds.
- **Not known:** whether the processor or the graphics chip is the limit. The phone reported no graphics time.
  Triangles and the number of separate drawings (about 125, of which about 100 for the creature) are both suspects.

## What we do

- Low aims for at most 0.25 M triangles and 60 drawings for everything on screen together. This is a starting guess.
- A creature is drawn in a few pieces, never a hundred.
- What counts is the frame rate after several minutes, not at the start.
- The next phone test uses the real game, and shows how long the processor works on each frame.
