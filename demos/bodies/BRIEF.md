# Terrain: creature look test (THROWAWAY)

Owner: `leader`. Builds: `builder`. Checks: `reviewer`. Decides: the user, by eye.

## The question this answers
Can Three.js in a browser, with scripted Blender modeling, reach a "modern Spore, 2027" look
with a creature whose body reshapes live? A clear "no, because..." is a useful result.

## Context
Terrain is a planned 3D survival game. Players design a creature from the inside out
(heart, lungs, gut, venom, limbs), then keep it alive in lush biomes. Anatomy is gameplay, so
its effects must be visible on the body. This is not the game; none of this code carries over.

## Look target
- Playful, expressive shapes and freeform building like Spore. Original design: do not copy
  Spore creatures or assets.
- Realistic materials: detailed skin, wet eyes, light glowing through thin tissue.
- Lush foliage, soft natural light, atmosphere. Not low-poly, not plastic, not primitive shapes.

## Build
1. One creature with a continuous skinned body. Limbs must grow out of the torso with no
   visible seams. Eyes, mouth/jaw, claws and one thin membrane part (ear, frill or wing).
2. Hard or detailed parts modeled by scripts run through Blender, exported as glTF. Keep scripts.
   Binary: /Applications/Blender.app/Contents/MacOS/Blender (use --background --python).
3. A small patch of lush terrain: ground, grass, several plant types, rocks, sky, shadows.
4. Three live sliders: body shape, leg length, heart size. No reload, no broken mesh at extremes.
   - Leg length changes stride and gait.
   - Heart size changes visible pulse, breathing and how soon it tires when running.
5. Keyboard: WASD/arrows to move, Shift to run. Mouse orbits the camera. Feet should not
   visibly slide or float.

## Limits
- TypeScript, Vite, Three.js. Prefer the WebGPU renderer with a WebGL2 fallback; check current
  Three.js docs instead of relying on memory. The rest of the how is builder's call.
- Work only in /Users/stevegardner/dev/terrain-spike. Leave sibling projects alone.
- No multiplayer, login, saving, combat, evolution or biology simulation. Minimal or no tests.
- No purchases, accounts, deployment, publishing or remote repo. Local git is fine.
- Any third-party asset must be CC0 and listed with its source in CREDITS.md.
- About 67 GB disk is free: keep it small, no system-wide installs.
- Target 60 fps at 1080p on this M4 Pro. Report measured numbers.

## Done when
- `npm install && npm run dev` runs it, with no console errors.
- builder has looked at its own screenshots (close-up, full body, wide, each slider at both
  extremes) and iterated on the look, not stopped at the first working version.
- Screenshots are in `shots/`; NOTES.md says what worked, what fell short, and what is faked.

## Review
reviewer runs it in a browser and does not edit the code. Check:
- each Build and Done item, slider extremes and combinations, movement, console, measured fps;
- the look, judged critically against the target: silhouette, seams, skin, eyes, motion, scenery.
Report to builder with screenshots and a must-fix / nice-to-have split. At most two fix rounds,
then reviewer sends leader a frank verdict, including remaining weaknesses.

## Scope update
Added after the first brief: players will use iPads, Android phones and ordinary PCs as well as Macs.
- High / Low quality switch (resolution scale, shadows, foliage density, skin detail, post effects). High is the main look target; Low should stay attractive on a phone.
- The WebGL2 path must really work and look close to WebGPU. Test it explicitly.
- Basic touch: on-screen move stick, drag to orbit, sliders usable on a phone-sized screen.
- Opt-in `npm run dev:lan` for a tablet on the home network. Plain `npm run dev` stays local-only.
- NOTES.md: triangles, draw calls, texture memory, download size for High and Low, and fps for both on this Mac. Emulation is labelled as emulation.
