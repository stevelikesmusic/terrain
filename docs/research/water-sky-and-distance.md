# Water, sky and the distance: research for implementation

For a coding agent new to this project. "Inference" marks my own reasoning. Sizes and speeds proposed here are starting guesses for the tuning file or `water.json`. Nothing was run or measured.

## 1. In short

1. **Edge:** real tree models in a band just past the edge, simple crowns only beyond. No impostors.
2. **Far woods:** grow or dither crowns over the whole blend. Today they likely pop up in the last 10 m or so.
3. **Dive:** hold to go down, let go to rise. Depth and breath live in `shared/movement`; the server decides. Bubbles show breath.
4. **Current:** a shared velocity along the river, slower than the slowest swimmer, fading to zero in the pool and well before the map edge.
5. **Water:** moving ripples, sky tint and depth foam on both qualities; caustics, then refraction, on High. No mirror reflection.
6. **Sky:** glow quads, moon phases, soft star sprites, noise clouds in one sky layer, camera-following rain. No bloom pass.

## 2. What is there now

- `client/world/distance.ts` `distantWoods`: places trees past the edge (cell 11 m, size 0.9 to 1.6, `past: true`), starting right at |x| or |z| > 250.
- `client/world/distance-view.ts` `crown()`: 20 triangles, radius 4 x (up to 1.25) x size, so up to 8 m; it reaches the ground; `computeVertexNormals` on a non-indexed shape gives flat faces. A crown is shown from `from` 90 over `blend` 50 m by mixing its vertices with a point at y = -100.
- `client/world/plant-counts.json`: High trees `near` 32, `far` 170, `fade` 30. Low has trees to 80 m, haze 20 to 260 m, and no distance woods at all.
- `client/world/plants-view.ts`, `plant-choice.ts`, `instances.ts`: model LOD with a screen speckle `window`. `trunk-fades.ts` clears trees in front of the creature.
- `shared/movement/walk.ts`: `speedAt` slows wading and swimming; `inside` keeps creatures 8 m inside the edge (`stopShortOfEdgeMetres`).
- `shared/movement/in-water.ts`, `draught.ts`: height comes from the place alone. Nobody sends or saves it. A dive changes this.
- `shared/biology/body.ts`: `diveSeconds = shortestDive (10) + diveFromLungs (60) x lungs/100`. Only lungs count. The [plan](../superpowers/plans/2026-12-28-stage-1a-plan.md) says "lungs, heart, size".
- `shared/biology/swimming.ts`, `pace.ts`: swim speed is 2.5 m/s x a share clamped to 0.6 to 1.6, so 1.5 to 4 m/s.
- `shared/world/valley.ts`, `valley.json`: river half width 20 m, depth 2.2 m, level 0, runs north to south (z -250 to 250); a pool at z 150 adds 3.5 m. A stream and 12 ponds. There is no flow.
- `client/view/follow-camera.ts`: `#clearOfWater` keeps the eye 0.2 m off the surface and can stay under. `client/input/controls.ts`: keys and touch stick. `client/needs/act-button.ts`: E is the eat and drink key.
- `client/world/water-light.ts`, `water-air.ts`, `water.json`: under-water colour, darkening with depth, murk, view of 18 m.
- `client/world/valley-view.ts`: the surface from above is a flat `MeshStandardNodeMaterial` with per-vertex opacity from depth. No ripples on top; ripples only on the underside.
- `client/world/water-clear.ts`: redraws submerged bodies over the surface, to avoid reading scene depth ("slow to ask", its comment). `ripples/` draws rings, wake and spray.
- `client/world/sky-view.ts`: flat sun and moon balls, 400 tetrahedron stars, 14 x 6 solid puff clouds in one draw. **No moon phases**, though the [design](../superpowers/specs/2026-12-28-terrain-stage-1-design.md) asks for them. No rain or weather. `haze.ts`: High fog and sun-side glow.
- Three.js is 0.188.0. Quality is chosen once (`client/view/settings.ts`). Low targets 0.25 M triangles and 60 draws ([Pixel 6 test](../look-tests/pixel-6-forest.md)).

## 3. The work

### 3.1 The edge of the valley, and far woods

**Cause (inference from code).** A creature can stand at |x| = 242. The camera sits several metres behind, more for big bodies (usual distance times up to 1.75, `client/view/distance.ts`), so it can be past 250, inside or beside an 8 m flat-faced crown. The user's spot (x -241.65) fits. Only High draws this land.

**What others do.** The usual chain is full model, simpler model, then an impostor far away. A [Three.js octahedral impostor library](https://discourse.threejs.org/t/a-forest-of-octahedral-impostors/85735) uses mesh to 15 units, a simplified mesh to 100, impostor beyond, on 200k trees; its author gives no frame rate or mobile result. [True impostors](https://developer.nvidia.com/gpugems/gpugems3/part-iv-image-effects/chapter-21-true-impostors) cost by pixels covered and are bad when large on screen. On Mali, discard and alpha-to-coverage [can force late depth testing](https://developer.arm.com/community/arm-community-blogs/b/mobile-graphics-and-gaming-blog/posts/hidden-surface-graphics-removal-methods-in-mali-gpus).

**Fits.** Geometry you already have. Past trees within a band (start with 40 m) become ordinary scenery trees in `plants-view.ts`, so the existing near and far models and their speckle blend handle them. They are client only: never add them to `shared/world` trunks, so no rule changes. Crowns start beyond the band. About a few hundred extra candidates (inference), and only those in sight are drawn.

**Doesn't fit.** Just deleting near crowns leaves a bare strip and a gap. Billboards and octahedral impostors need a baked atlas, cutout pixels, and a normal atlas to follow the day's light. Three 0.188 has `examples/jsm/objects/Impostor.js`, but its own comments call it experimental and say instanced impostors need the meshlet pipelines (read in the installed package; WebGL2 behaviour not checked). Too much risk for 20-triangle trees.

**Far change.** Because of the -100 m sink, a vertex stays underground until the blend is about 0.9, so crowns likely shoot up between about 130 and 140 m, then the tree's own model fades from 140 to 170 (inference; check in the browser first). The user described the change as noticeable ([plan](../superpowers/plans/2026-12-28-stage-1a-plan.md), B2).
- Scale the crown from its own base, or use the complementary speckle window while the model fades. Don't use alpha blending.
- Give it a tree's outline: narrower, lifted off the ground, same width, height and colour as `canopyFar`. Radial normals instead of flat faces cost no triangles.

**Pull requests.** (1) Test plus band of real trees: no crown near the edge, all four sides and corners. (2) Those trees clear from view like others (`trunk-fades.ts`). (3) Change the blend. (4) New crown shape.

**Test.** A data test: every `past` crown is at least (longest camera reach + its radius) from anywhere a creature can stand, and no 15 m stretch of the edge lacks a tree within the band. The largest buildable body zoomed out in each corner, plus the user's spot; before and after pictures. Browser look walking from 180 m to 60 m from one tree.

**Risk.** More triangles on High near the edge (High already runs badly on the phone). Cheapest check: count instances drawn at the user's spot.

### 3.2 A first dive

**What others do.** Common pattern: a button to submerge and a meter that refills at the surface ([example](https://mobalytics.gg/gamebase/guides/grand-theft-auto-6-scuba-diving)). Sea of Thieves added an [auto-float option](https://www.gamespot.com/articles/sea-of-thieves-will-now-be-easier-for-players-with/1100-6480375/) for players who fear deep water. I found nothing measured about children and breath meters.

**Fits.** Floating is the default, so releasing everything is always safe.
- **Controls:** keyboard holds Space (the design's jump key; nothing uses it yet). Touch gets one large hold button with a down arrow, shown only when the water is deep enough and the body can dive. No toggle.
- **Rules:** add `dive` to each `Step`; depth and breath are computed in `shared/movement` so client predicts and server decides, with [sequence-numbered replay](https://gabrielgambetta.com/client-side-prediction-server-reconciliation.html) as now. The server sends depth and breath back for reconciliation and for other players' view. Depth is limited by the bed. Speeds (start: down 1 m/s, up 0.8 m/s) go in tuning.
- **Breath:** a server value from `diveSeconds`. At zero, the dive input is ignored and the creature rises gently. No damage. It refills at the surface; require a part refill before the next dive so the button can't make it bob.
- **Display:** a row or ring of bubbles by the button or over the creature that pop one at a time and come back at the surface. Count and shape carry it, not colour.
- **Air breathers:** treat "has gills" as out of scope, as the plan says.
- **Camera:** while diving, force the under-water side of `#clearOfWater`; today it may keep the eye above a shallow diver. Keep the eye above the bed. With Reduced motion, ease slowly.
- **Light:** keep a floor on the creature's own brightness under water, above all at night (the [leader handoff](../handoffs/leader.md) already owes this). A free rim or emissive lift, not a new lamp.

**Doesn't fit.** Look-to-steer depth (hard on touch for a 7-year-old), a percentage bar, warning sounds that speed up (frightening).

**Pull requests.** (1) Shared depth and breath with tests. (2) Server and messages, reconnect and pause included. (3) Keys, button, camera. (4) Bubbles. (5) Night visibility.

**Test.** First creature, smallest lungs, biggest lungs, legless: dive in the pool, hold until breath ends, come up. Let go mid-dive. Lose the connection under water (must surface). 200 ms delay: no snapping. Two players see each other's depth. Swim from the pool into shallows while down.

**Risk.** Water is shallow: 2.2 m, so a large body has no room outside the pool. Check `draughtOf` for the largest designs against 5.7 m before building.

### 3.3 A gentle current

**Fits.** `currentAt(x, z)` in `shared/world`: direction from the `river.course` segments, running south to the pool. Speed about 0.8 m/s mid-river, scaled to 0 at the banks, by how much the body floats (`deep`), and along z: zero in the pool and zero well before both ends. Add it in the shared step so it is predicted. Only floating bodies move. Ripples and foam read the same function.

**Why nobody gets stuck.** The slowest swimmer does 1.5 m/s, so all can go upstream; the flow runs along the banks, so swimming sideways always reaches one. Keep a test that `current < slowestShare x swim speed`. Without the southern fade, a drifter would be held against the edge at z 242.

**Note.** "Weak swimmers" are then those who go slowly upstream or stop pushing. If the user wants some creature unable to beat it, that needs a new rule (see Decisions).

**Pull requests.** (1) Function and rules tests. (2) In movement and server. (3) Visible flow.

**Test.** An idle swimmer let go at the north end ends in calm water and stays reachable to the bank. Slowest body swims upstream. Drinking at the bank is not pushed. A resting or reconnecting player drifts no further while the server is not ticking them. Animals in the river (if any can enter) end somewhere they can leave.

**Risk.** Drift fights prediction at the fade edges. Make all fades smooth and test walking over them with delay.

### 3.4 Better water

**What others do.** Valve's [flow maps](https://www.advances.realtimerendering.com/s2010/Vlachos-Waterflow(SIGGRAPH%202010%20Advanced%20RealTime%20Rendering%20Course).pdf) move normal maps along stored directions, with two phases to hide the reset. Three's `Water2Mesh` (WebGPU; its comments cite this [article](https://graphicsrunner.blogspot.com/2010/08/water-using-flow-maps.html)) does that but also renders a mirror and a refraction read; `WaterMesh` renders a `reflector` at half resolution (both read in 0.188). The [backdrop water example](https://raw.githubusercontent.com/mrdoob/three.js/r188/examples/webgpu_backdrop_water.html) refracts with `viewportSharedTexture`, fades by `viewportDepthTexture`, and fakes caustics with animated Voronoi noise. Cheap caustics: [one texture sampled twice, moving, combined with `min`](https://www.alanzucconi.com/2019/09/13/believable-caustics-reflections/) (the article adds bloom; skip it). The [volume caustics example](https://raw.githubusercontent.com/mrdoob/three.js/r188/examples/webgpu_volume_caustics.html) raymarches with extra passes: not for this game.

| Effect | Low | High | How |
|---|---|---|---|
| Surface ripples | yes | yes | two samples of one small tiling normal or noise texture, moved along a per-vertex flow direction |
| Sky tint at flat angles | yes | yes | Fresnel mix to the sky colour uniform; no mirror |
| Shore foam | simple | yes | per-vertex depth in `waterMesh` (opacity already uses it) plus noise; no depth texture |
| Rings, wake, spray | as now | as now | |
| Caustics | no | yes | `min` of two samples in the ground material where ground is below water level, fading with depth and at night |
| Refraction | no | maybe | last, only if measured cheap |

Both renderers: all TSL, no compute shaders. Hold the movement still when the device asks for less motion, as `underside` does. Per-vertex depth has 2 m steps, so foam needs noise to hide them (inference). Ponds get ripples without flow.

**Pull requests.** (1) Ripples and sky tint. (2) Foam. (3) Flow direction (with 3.3). (4) Caustics. (5) Refraction trial, keep or drop.

**Test.** River, stream, pond and pool at noon, dusk and night, both qualities, WebGL2 on High too. Creatures still seen through the surface. Draw and triangle counts unchanged on Low.

**Risk.** Pixel cost on the phone when the river fills the screen. Try PR 1 on the Pixel 6 at the bank before adding more.

### 3.5 Sun, moon, stars, clouds, rain

**What others do.** Glow is often a bloom pass ([`BloomNode`](https://github.com/mrdoob/three.js/blob/dev/examples/webgpu_water.html) in examples). [`SkyMesh`](https://threejs.org/docs/pages/SkyMesh.html) has noise clouds and a sun disc (WebGPURenderer only, which here includes its WebGL2 backend); 0.188 bakes its cloud noise into a texture. Three draws WebGPU points at 1 pixel only, so sized stars must be [instanced sprites](https://threejs.org/docs/pages/PointsNodeMaterial.html). One game [carried its rain particles with the camera](https://www.pcgamer.com/how-developers-make-perfect-rain-in-games/).

**Fits.**
- **Sun and moon:** one camera-facing quad each with a disc and soft falloff computed in the shader, on both qualities. High also adds a tight second glow term in `haze.ts`. Draw phases on the moon quad from the server's day count (8 days).
- **Stars:** instanced quads with round falloff, brightness and slight tint from `starAt`; a few big ones. Twinkle only without Reduced motion. Low: 250.
- **Clouds:** a noise layer in the sky background from one baked tiling texture, coloured by `light.cloud`, lighter toward the sun, hiding stars and moon by the same coverage. High two layers, Low one. It replaces the puffs.
- **Weather:** coverage and rain as a pure function of server time in `shared/world`, so all see the same sky. Rain only above a coverage threshold.
- **Rain:** one instanced mesh of thin streaks in a box around the camera (High about 600, Low 150), none under water; dim the light, shorten fog; on High add rings on water with `ripples/`.

**Doesn't fit.** Adopting `SkyMesh` would replace the hand-set colours of `sky-light.ts` with a physical atmosphere. Volumetric clouds and full-screen bloom cost too much pixel time for Low. Big translucent cloud billboards overdraw.

**Pull requests.** (1) Sun and moon glow. (2) Moon phases. (3) Stars. (4) Clouds. (5) Shared weather with tests. (6) Rain.

**Test.** Rules: same time gives the same weather; rain never without rain cloud; full moon is brighter than new moon (the design asks). Eyes: sunrise, noon, sunset, night, overcast, on both qualities, from the ridge too.

**Risk.** A full-sky noise shader on the phone. Ship PR 4 behind the quality switch and time it on the Pixel 6 before removing the puffs.

## 4. Decisions for the user

1. **What may the current do to a creature?** Recommend: it drifts anyone who stops, and slows going upstream; nobody is unable to beat it.
2. **Breath length.** Plan says lungs, heart and size; code uses lungs only (10 to 70 s). Recommend: ship with lungs, add the others later as a balance change.
3. **A "stay on top" setting** (no diving), for a child who dislikes deep water. Recommend: not needed, since diving happens only while held.
4. **Does Low need the far edge?** Low draws no land past the valley. Recommend: leave it until the user complains.

## 5. Sources

"Opened" means fetched and read. "Search" means seen in search results only.

- [Octahedral impostor forest](https://discourse.threejs.org/t/a-forest-of-octahedral-impostors/85735): LOD chain, no mobile numbers. Opened.
- [GPU Gems 3, true impostors](https://developer.nvidia.com/gpugems/gpugems3/part-iv-image-effects/chapter-21-true-impostors): cost follows pixels covered. Opened.
- [Arm, hidden surface removal](https://developer.arm.com/community/arm-community-blogs/b/mobile-graphics-and-gaming-blog/posts/hidden-surface-graphics-removal-methods-in-mali-gpus): discard and late depth test. Search (the link returned 404 when fetched, so verify it).
- [GTA 6 diving guide](https://mobalytics.gg/gamebase/guides/grand-theft-auto-6-scuba-diving): dive button and meter. Search.
- [Sea of Thieves auto float](https://www.gamespot.com/articles/sea-of-thieves-will-now-be-easier-for-players-with/1100-6480375/): comfort option. Search.
- [Gambetta, reconciliation](https://gabrielgambetta.com/client-side-prediction-server-reconciliation.html): numbered inputs and replay. Opened.
- [Vlachos, water flow](https://www.advances.realtimerendering.com/s2010/Vlachos-Waterflow(SIGGRAPH%202010%20Advanced%20RealTime%20Rendering%20Course).pdf): flow maps. Search (the PDF could not be read here).
- [Flow map article](https://graphicsrunner.blogspot.com/2010/08/water-using-flow-maps.html): the reference `Water2Mesh` cites. Search.
- [Backdrop water example, r188](https://raw.githubusercontent.com/mrdoob/three.js/r188/examples/webgpu_backdrop_water.html): refraction, depth fade, caustics. Opened.
- [Volume caustics example, r188](https://raw.githubusercontent.com/mrdoob/three.js/r188/examples/webgpu_volume_caustics.html): raymarching and extra passes. Opened.
- [Zucconi, caustics](https://www.alanzucconi.com/2019/09/13/believable-caustics-reflections/): two samples with `min`; no performance numbers. Opened.
- [webgpu_water example](https://github.com/mrdoob/three.js/blob/dev/examples/webgpu_water.html): normal maps and bloom. Search.
- [SkyMesh docs](https://threejs.org/docs/pages/SkyMesh.html): clouds, sun disc, renderer. Opened.
- [PointsNodeMaterial docs](https://threejs.org/docs/pages/PointsNodeMaterial.html): 1 pixel points; use sprites. Not fetched; the same note was read in the installed 0.188 source.
- [PC Gamer on rain](https://www.pcgamer.com/how-developers-make-perfect-rain-in-games/): camera-attached rain. Search.
