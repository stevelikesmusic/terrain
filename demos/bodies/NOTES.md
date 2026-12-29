# Creature look test: notes

**Answer so far: yes, this approach can reach the look.** A browser can draw a detailed creature whose whole body re-forms live, at 60 fps or better on this Mac. The final call is the user's, by eye. Phone speed is untested.

## Run it
- `npm install && npm run dev`, then http://localhost:5178 (this machine only)
- `npm run dev:lan` prints a `Network:` address to open on a phone on the same Wi-Fi. Stop `npm run dev` first: they share a port.
- `?q=high`, `?q=low` pick quality; `?webgl` forces WebGL2. Touch devices start on Low. The fps readout is on screen.
- `npm run assets` rebuilds every model from the Blender scripts (a few seconds).

## How the body works
The skin is not a stored model. The sliders define a skeleton and about 80 soft volumes, which a worker blends into one closed mesh, then computes skin weights, shading and thickness for. A rebuild swaps in within one frame. Eyes, lids, claws, teeth, tongue, spines, ears and tail fan are Blender models placed on the new body.

## Measured on this Mac (M4 Pro, 1920x1080, Chrome)
| | High WebGPU | High WebGL2 | Low WebGPU | Low WebGL2 |
|---|---|---|---|---|
| fps, no display cap, running, round 2 | 87 | 72 | 191 | 187 |
| same, round 1 | 104 | 74 | 245 | 204 |
| triangles per frame, shadows included | 11-12 M | 11-12 M | 1.0 M | 1.0 M |
| draw calls | ~186 | ~185 | ~140 | ~140 |
| texture memory (three.js count) | 159 MB | 159 MB | 57 MB | 57 MB |
| download, uncompressed production build | 25.4 MB | 25.4 MB | 6.7 MB | 6.7 MB |

- **Round 2 fps is provisional.** Other apps kept the GPU 80-90% busy, and High dipped to 39-49 fps in some samples. The High figures are the best of three short runs, alternated with round 1 under the same load (round 1 scored 103 and 75 there). The Low figures are single runs taken just before the last changes. Re-measure on a quiet machine with `node scripts/perf.mjs`.
- Sweeping Legs end to end in one second moves the hips at most about 30 mm in a frame (it was up to 72). Body: 7 mm.
- Body rebuild: roughly 150-250 ms at full detail, less for the coarser preview while dragging. The skeleton follows the slider every frame and the skin catches up.
- Planted feet: 0 mm target drift in all 10 walk and run cases tested. The drawn paw stays within 4 cm of its spot, except the tall slim build at a run (5.3 cm at toe-off).
- Heart size: smallest rests at 128 bpm and tires after 5 s of running; largest rests at 44 bpm and lasts 40 s.

## Devices
- **Pixel 6: not tested on a real phone.** `shots/phone_*_emulated.jpg` are desktop Chrome at that screen size using this Mac's GPU. Stick, orbit and sliders worked there with simulated touch. The 60 fps shown in them says nothing about a phone.
- Low drops its resolution if fps stays under 42. That will not help if triangles, rather than pixels, are the limit. Body rebuilds will also be slower on a phone.
- **Safari: not tested.** Automating it needs "Allow remote automation" switched on in Safari's settings, which I left alone.
- Plain-http LAN pages normally do not get WebGPU, so expect WebGL2 on the phone.

## What worked
- Limbs, neck and tail grow out of the body without seams, at every slider extreme.
- WebGL2 looks the same as WebGPU from one shader source.
- The heart showing through the chest is a good way to make anatomy visible.

## What fell short
- Skin is convincing at mid distance; very close, the scale pattern is even and a bit synthetic, and the face is smoother than the body.
- One species and one plan. Extra limbs or a different body plan would need more work on gait and weights; this test does not prove them.
- Head and ears barely change with the sliders.
- Muscles do not bulge. Landings now compress the legs and the belly lags a little, but the run is still procedural and lacks the weight of hand animation.
- Low still has thin far grass, and a slightly scalloped eye-socket rim in extreme close-up.
- The creature walks through ferns and shrubs. Plants dissolve near the camera so they do not fill the view.
- Fine colour patterns can shift slightly over the skin while a slider moves.

## What is faked
- Tree and shrub leaves: flat cards with a leaf-spray picture painted by `blender/leaf_texture.py`.
- Heart: a glow computed in the skin shader, with ribs and vessels as patterns. There is no organ model.
- Light through skin and ears: an approximation, not real scattering. Ears ignore shadows so they always glow.
- Eye highlights: a fixed studio-style glint. The iris depth is a shader trick.
- Sky: a photo panorama with the sun lowered to flatter the scene.
- Heart rate, breath and stamina are simple curves, not biology.
- Grass follows the camera and wraps around; it is not planted everywhere.

## Checks
`npm run shots` retakes the main images; `scripts/probe.mjs` measures feet, `scripts/perf.mjs` fps, `scripts/phone.mjs` the phone emulation.
