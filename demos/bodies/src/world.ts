import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { Q } from './quality';
import { U, col } from './skin';
import { SIZE, RES, PLAY, grid, height, trail, lush } from './terrain';
const { attribute, uniform, uniformArray, texture, vec2, vec3, float, mix, smoothstep, normalize, dot, saturate, varying, positionLocal, positionWorld, cameraPosition, positionGeometry, normalGeometry, normalWorldGeometry, instanceIndex, hash, sin, cos, exp, length, pow, max, abs, fract, Fn, fog, transformNormalToView, equirectUV, positionWorldDirection, uv } = TSL as any;

export const W = { focus: uniform(new THREE.Vector3()), feet: uniformArray(Array.from({ length: 8 }, () => new THREE.Vector4(0, -9, 0, 1))), body: uniform(new THREE.Vector3()), sunCol: uniform(new THREE.Color()) };
const rnd = (() => { let s = 1234567; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();

const wind = (p: any) => { const t = U.time, g = sin(p.x.mul(0.35).add(p.z.mul(0.22)).sub(t.mul(1.25))).mul(0.5).add(0.5); return vec3(sin(p.x.mul(1.3).add(p.z.mul(0.9)).add(t.mul(2.1))).mul(0.35).add(g), 0, cos(p.z.mul(1.7).add(p.x.mul(0.6)).add(t.mul(1.7))).mul(0.4)); };

export type World = { scene: THREE.Scene; sun: THREE.DirectionalLight; obstacles: { x: number; z: number; r: number }[]; shadowBox: number };
export async function buildWorld(renderer: THREE.WebGPURenderer, progress: (s: string) => void): Promise<World> {
  const scene = new THREE.Scene(), tl = new THREE.TextureLoader(), names = ['forrest_ground_01', 'forest_ground_04', 'mossy_rock', 'japanese_zelkova_bark'];
  progress('sky and soil');
  const [hdr, gltf, spray, ...tx] = await Promise.all([new HDRLoader().loadAsync('ext/' + Q.sky), new GLTFLoader().loadAsync(Q.low ? 'gen/plants_low.glb' : 'gen/plants.glb'), tl.loadAsync('gen/spray.png'),
    ...names.flatMap(n => ['Diffuse', 'nor_gl', 'arm'].filter(k => !(Q.low && k === 'arm')).map(async k => { const t = await tl.loadAsync(`ext/${n}_${k}${Q.low ? '_512' : ''}.jpg`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Q.aniso; t.colorSpace = k === 'Diffuse' ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.name = n + k; return t; }))]);
  spray.colorSpace = THREE.NoColorSpace; spray.anisotropy = Q.low ? 2 : 4;
  const T = (n: string) => (tx as THREE.Texture[]).find(t => t.name === n)!;
  const G: Record<string, THREE.BufferGeometry> = {}; gltf.scene.traverse((o: any) => { if (o.isMesh) G[o.name] = o.geometry; });

  // --- sky: find the sun in the panorama, lower it a little, spin it to a flattering side
  const d = hdr.image.data as any, w = hdr.image.width, h = hdr.image.height; let best = -1, bi = 0;
  const half = hdr.type === THREE.HalfFloatType, val = (i: number) => (half ? THREE.DataUtils.fromHalfFloat(d[i]) : d[i]);
  for (let i = 0; i < w * h * 0.5; i++) { const v = val(i * 4) + val(i * 4 + 1); if (v > best) { best = v; bi = i; } }
  const su = ((bi % w) + 0.5) / w, sv = 1 - (Math.floor(bi / w) + 0.5) / h, squash = 1.5, wantAz = 2.35;
  const sEl = (sv - 0.5) * Math.PI, sAz = (su - 0.5) * 2 * Math.PI; // equirectUV: u = atan(z,x)/2pi + .5
  const el = Math.atan(Math.tan(Math.abs(sEl)) / squash), spin = sAz - wantAz, sunDir = new THREE.Vector3(Math.cos(wantAz) * Math.cos(el), Math.sin(el), Math.sin(wantAz) * Math.cos(el));
  hdr.wrapS = THREE.RepeatWrapping; U.sun.value.copy(sunDir);
  const haze = Fn(([dir]: any) => { const s = saturate(dot(dir, U.sun)); return mix(vec3(0.46, 0.60, 0.62), vec3(1.30, 1.05, 0.70), pow(s, float(5)).mul(0.75)).add(vec3(0.9, 0.62, 0.3).mul(pow(s, float(40))).mul(0.5)); });
  const sky = (dir: any, cap: number) => { const c = Math.cos(spin), s = Math.sin(spin), q = normalize(vec3(dir.x.mul(c).sub(dir.z.mul(s)), max(dir.y, 0.004).mul(squash), dir.z.mul(c).add(dir.x.mul(s)))); return texture(hdr, equirectUV(q), 0).rgb.min(vec3(cap)).mul(vec3(1.06, 1.0, 0.94)); };
  const dirN = normalize(positionWorldDirection);
  scene.backgroundNode = mix(haze(dirN), sky(dirN, 24).mul(0.95), smoothstep(0.0, 0.30, dirN.y).pow(0.8));
  const envS = new THREE.Scene(), envM: any = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide }), ed = normalize(varying(positionGeometry));
  envM.colorNode = mix(vec3(0.115, 0.135, 0.045), mix(haze(ed).mul(0.8), sky(ed, 7), smoothstep(0.0, 0.3, ed.y)), smoothstep(-0.12, 0.05, ed.y)); envM.fog = false;
  envS.add(new THREE.Mesh(new THREE.SphereGeometry(5, 48, 32), envM)); const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(envS, 0.01).texture; scene.environmentIntensity = 1.05;
  const vd = positionWorld.sub(cameraPosition), dist = length(vd);
  (scene as any).fogNode = fog(haze(normalize(vd)).mul(0.92), exp(max(dist.sub(7), 0).mul(-0.0155).mul(exp(max(positionWorld.y, 0).mul(-0.035)))).oneMinus().mul(0.94));

  const sun = new THREE.DirectionalLight(0xffe2b4, 4.6); W.sunCol.value.copy(sun.color); sun.castShadow = true; const box = Q.low ? 7 : 13; Object.assign(sun.shadow.camera, { left: -box, right: box, top: box, bottom: -box, near: 1, far: 70 }); sun.shadow.mapSize.set(Q.shadow, Q.shadow); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.022; sun.shadow.radius = Q.low ? 2 : 3.2; scene.add(sun, sun.target);

  // --- ground
  const mask = new Uint16Array((RES + 1) ** 2 * 4), hf = THREE.DataUtils.toHalfFloat;
  for (let j = 0; j <= RES; j++) for (let i = 0; i <= RES; i++) { const x = (i / RES - 0.5) * SIZE, z = (j / RES - 0.5) * SIZE, o = i + j * (RES + 1); mask.set([hf(grid[o]), hf(trail(x, z)), hf(lush(x, z)), hf(1)], o * 4); }
  const mt = new THREE.DataTexture(mask, RES + 1, RES + 1, THREE.RGBAFormat, THREE.HalfFloatType); mt.minFilter = mt.magFilter = THREE.LinearFilter; mt.needsUpdate = true;
  const muv = (xz: any) => xz.div(SIZE).add(0.5).mul(RES / (RES + 1)).add(0.5 / (RES + 1));
  const pg = new THREE.PlaneGeometry(SIZE, SIZE, RES, RES).rotateX(-Math.PI / 2), pp = pg.attributes.position; for (let i = 0; i < pp.count; i++) pp.setY(i, grid[i]); pg.computeVertexNormals();
  const gm: any = new THREE.MeshStandardNodeMaterial(), xz = positionWorld.xz, mk = texture(mt, muv(xz)), n1 = texture(T('forrest_ground_01Diffuse'), xz.mul(0.071)).g;
  const gA = texture(T('forrest_ground_01Diffuse'), xz.mul(0.42)), gD = texture(T('forest_ground_04Diffuse'), xz.mul(0.36)), dirt = smoothstep(0.30, 0.62, mk.g.add(gD.g.sub(0.2).mul(0.5))).toVar();
  const gcol = gA.rgb.mul(mix(vec3(0.72, 0.86, 0.36), vec3(0.42, 0.66, 0.26), mk.b)).mul(n1.mul(1.6).add(0.62)); gm.colorNode = mix(gcol, gD.rgb.mul(vec3(1.05, 0.86, 0.66)).mul(0.95), dirt);
  const nn = mix(texture(T('forrest_ground_01nor_gl'), xz.mul(0.42)).xyz, texture(T('forest_ground_04nor_gl'), xz.mul(0.36)).xyz, dirt).mul(2).sub(1);
  gm.normalNode = transformNormalToView(normalize(normalGeometry.add(vec3(nn.x, 0, nn.y.negate()).mul(0.9)))); gm.roughnessNode = float(0.92);
  if (!Q.low) gm.aoNode = mix(texture(T('forrest_ground_01arm'), xz.mul(0.42)).r, texture(T('forest_ground_04arm'), xz.mul(0.36)).r, dirt);
  const ground = new THREE.Mesh(pg, gm); ground.receiveShadow = true; scene.add(ground);

  // --- foliage shader: tint, occlusion, wind, and sunlight through the leaf
  const leafMat = (o: { a: number; b: number; stem: number; accent?: number; accentB?: number; wind: number; veins?: boolean; card?: boolean; glow?: number; rough?: number; accentGlow?: number }) => {
    const m: any = new THREE.MeshSSSNodeMaterial({ side: THREE.DoubleSide }), v = varying(attribute('color')), id = varying(hash(instanceIndex)), wp = positionLocal;
    const off = wp.xz.sub(W.body.xz), dd = length(off), push = off.div(dd.max(0.05)).mul(smoothstep(0.80, 0.1, dd)).mul(smoothstep(1.2, 0.3, wp.y.sub(W.body.y)));
    m.positionNode = wp.add(wind(wp).mul(attribute('color').x.pow(1.6)).mul(o.wind)).add(vec3(push.x, smoothstep(0.80, 0.1, dd).mul(-0.9), push.y).mul(attribute('color').x).mul(0.08));
    let leaf = mix(col(o.a), col(o.b), saturate(v.z.mul(2.2).add(id.mul(0.55)).add(v.x.mul(0.25)))); let shade: any = float(1); const near = length(positionWorld.sub(cameraPosition)), grain = fract(TSL.sin(dot(TSL.floor((TSL as any).screenCoordinate.xy), vec2(12.99, 78.23))).mul(43758.5)), open = near.greaterThan(grain.mul(0.7).add(0.35)); // plants dissolve instead of filling the lens
    if (o.card) { const sp = texture(spray, uv()), cut = sp.a.greaterThan(mix(float(0.42), float(0.27), smoothstep(10, 45, near))); m.maskNode = open.and(cut); m.maskShadowNode = sp.a.greaterThan(0.4); shade = sp.r.sub(0.5).mul(mix(float(1.7), float(2.3), smoothstep(6, 30, near))).add(0.86).max(0.18); leaf = mix(leaf, col(o.b), sp.g.mul(0.40)).mul(shade); } else { m.maskNode = open; m.maskShadowNode = (TSL as any).bool(true); }
    const isAcc = smoothstep(0.72, 0.9, v.z), isStem = smoothstep(0.3, 0.45, v.z).mul(isAcc.oneMinus());
    leaf = mix(leaf, col(o.stem), isStem); if (o.accent !== undefined) leaf = mix(leaf, mix(col(o.accent), col(o.accentB ?? o.accent), smoothstep(0.5, 1, v.y)), isAcc);
    if (o.veins) { const q = abs(uv().x.sub(0.5)), rib = smoothstep(0.030, 0.008, q), side = smoothstep(0.80, 0.98, sin(uv().y.sub(q.mul(0.9)).mul(78))); leaf = leaf.mul(side.mul(isStem.oneMinus()).mul(0.42).add(rib.mul(isStem.oneMinus()).mul(0.8)).add(0.92)); }
    const ao = v.y; m.colorNode = leaf.mul(ao.mul(0.8).add(0.2)); m.roughnessNode = float(o.rough ?? 0.52); m.aoNode = ao; m.specularIntensityNode = float(0.45);
    m.thicknessColorNode = leaf.mul(vec3(1.5, 1.55, 0.55)).mul(isStem.mul(0.9).oneMinus()).mul(ao); m.thicknessDistortionNode = float(0.3); m.thicknessAmbientNode = float(0.16); m.thicknessAttenuationNode = float(o.glow ?? 1); m.thicknessPowerNode = float(2.2); m.thicknessScaleNode = float(1.5);
    if (o.accentGlow) m.emissiveNode = leaf.mul(isAcc).mul(o.accentGlow); return m; };
  const place = (g: THREE.BufferGeometry, m: any, list: { x: number; y: number; z: number; s: number; sy?: number; r: number; tx?: number; tz?: number }[], shadow = true, sectors = 1, far = false) => {
    const sec: (typeof list)[] = Array.from({ length: sectors }, () => []); list.forEach(p => sec[Math.min(sectors - 1, Math.floor((Math.atan2(p.z, p.x) / (Math.PI * 2) + 0.5) * sectors))].push(p)); const o = new THREE.Object3D();
    for (const s of sec) { if (!s.length) continue; const im = new THREE.InstancedMesh(g, m, s.length); s.forEach((p, i) => { o.position.set(p.x, p.y, p.z); o.rotation.set(p.tx ?? 0, p.r, p.tz ?? 0); o.scale.set(p.s, p.s * (p.sy ?? 1), p.s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.castShadow = shadow && !(Q.low && g !== G.canopyFar0 && g !== G.canopyFar1 && g !== G.trunk0 && g !== G.trunk1); im.receiveShadow = !far; im.renderOrder = far ? 2 : 0; im.computeBoundingSphere(); // far leaves draw last, so hidden ones are rejected early
      scene.add(im); } };
  const obstacles: World['obstacles'] = [];
  const scatter = (n: number, r0: number, r1: number, s0: number, s1: number, ok: (x: number, z: number) => boolean, o: { sink?: number; solid?: number; gap?: number } = {}) => { const out: any[] = []; for (let t = 0; out.length < n && t < n * 40; t++) { const r = Math.sqrt(mix1(r0 * r0, r1 * r1, rnd())), a = rnd() * 6.283, x = Math.cos(a) * r, z = Math.sin(a) * r, s = mix1(s0, s1, rnd()); if (!ok(x, z)) continue; if (o.gap && out.some(p => Math.hypot(p.x - x, p.z - z) < o.gap!)) continue; if (obstacles.some(p => Math.hypot(p.x - x, p.z - z) < p.r * 0.9)) continue; out.push({ x, z, y: height(x, z) - (o.sink ?? 0) * s, s, r: rnd() * 6.283 }); } if (o.solid) out.forEach(p => { if (Math.hypot(p.x, p.z) < PLAY + 2) obstacles.push({ x: p.x, z: p.z, r: p.s * o.solid! }); }); return out; };
  const mix1 = (a: number, b: number, t: number) => a + (b - a) * t, off = (x: number, z: number) => trail(x, z) < 0.05, clear = (x: number, z: number) => off(x, z) && Math.hypot(x, z) > 2.2, K = Q.plants;

  progress('rocks and trees');
  // --- rocks: triplanar stone with moss on top
  const rm: any = new THREE.MeshStandardNodeMaterial(), rp = varying(positionLocal).mul(0.55), rn = normalize(normalWorldGeometry), rw0 = pow(abs(rn), vec3(4)), rw = rw0.div(rw0.x.add(rw0.y).add(rw0.z));
  const tri = (t: THREE.Texture) => { const a = texture(t, rp.zy), b = texture(t, rp.xz), c = texture(t, rp.xy); return a.mul(rw.x).add(b.mul(rw.y)).add(c.mul(rw.z)); };
  const rc = tri(T('mossy_rockDiffuse')).toVar(), rv = tri(T('mossy_rocknor_gl')).xyz.mul(2).sub(1), mossy = smoothstep(0.45, 0.85, rn.y.add(rc.g.mul(0.7)).sub(0.05)), mossC = gA.rgb.mul(vec3(0.55, 0.85, 0.26)).mul(1.1);
  rm.colorNode = mix(rc.rgb.mul(vec3(1.2, 1.12, 1.0)), mossC, mossy.mul(0.85)).mul(varying(attribute('color')).y); rm.normalNode = TSL.normalize((TSL as any).cameraViewMatrix.transformDirection(normalize(rn.add(vec3(rv.x, rv.y, rv.x.negate()).mul(rw.oneMinus()).mul(0.8))))); rm.roughnessNode = mix(float(0.78), float(0.96), mossy);
  place(G.rock0, rm, [...scatter(7, 6, 19, 0.45, 1.15, clear, { sink: 0.28, solid: 0.95, gap: 4 }), ...scatter(9, 22, 40, 1.4, 3.4, clear, { sink: 0.3, gap: 6 })]); place(G.rock1, rm, scatter(6, 7, 20, 0.35, 0.95, clear, { sink: 0.3, solid: 0.8, gap: 4 })); place(G.rock2, rm, scatter(Q.low ? 40 : 90, 1.5, 22, 0.05, 0.19, () => true, { sink: 0.2 }));

  // --- trees
  const bark: any = new THREE.MeshStandardNodeMaterial(), buv = uv().mul(vec2(1.5, 0.55)), up = smoothstep(0.25, 0.9, rn.y.add(noiseT(positionWorld)));
  function noiseT(p: any) { return sin(p.x.mul(5)).mul(sin(p.y.mul(3.1).add(p.z.mul(4)))).mul(0.35).add(smoothstep(2.4, 0.2, p.y).mul(0.55)); }
  bark.colorNode = mix(texture(T('japanese_zelkova_barkDiffuse'), buv).rgb.mul(vec3(0.95, 0.82, 0.72)), mossC, up.mul(0.8)).mul(varying(attribute('color')).y); bark.normalMap = T('japanese_zelkova_barknor_gl'); bark.normalNode = TSL.normalMap(texture(T('japanese_zelkova_barknor_gl'), buv), vec2(1.1)); bark.roughnessNode = float(0.9);
  const cA = leafMat({ card: true, a: 0x27500f, b: 0x74922a, stem: 0x5a4a30, wind: 0.05, glow: 0.75 }), cB = leafMat({ card: true, a: 0x174a28, b: 0x44803a, stem: 0x5a4a30, wind: 0.05, glow: 0.75 });
  const nearT = scatter(9, 11.5, 22, 0.85, 1.15, off, { solid: 0.5, gap: 6.5 }), farT = scatter(Q.trees, 24, 56, 0.95, 2.0, () => true, { gap: 3.0 });
  const vm = leafMat({ a: 0x3a6a1c, b: 0x7fa035, stem: 0x5a4a30, wind: 0.09 });
  [0, 1].forEach(i => { if (!Q.low) place(G['vines' + i], vm, nearT.filter((_, k) => k % 2 === i)); const m = i ? cB : cA, a = nearT.filter((_, k) => k % 2 === i), b = farT.filter((_, k) => k % 2 === i); place(G['trunk' + i], bark, a); place(G['trunk' + i], bark, b, false, Q.low ? 3 : 6); place(G[(Q.low ? 'canopyFar' : 'canopy') + i], m, a); place(G['canopyFar' + i], m, b, false, Q.low ? 3 : 6, true); });

  progress('plants');
  const S = Q.low ? 3 : 5, thick = (x: number, z: number) => clear(x, z) && lush(x, z) > 0.42;
  const nearTree = (x: number, z: number) => off(x, z) && (nearT.some(p => Math.hypot(p.x - x, p.z - z) < 2.6) || (Math.hypot(x, z) > 7 && lush(x, z) > 0.55));
  place(G.fern, leafMat({ a: 0x2f6a1c, b: 0x7fae35, stem: 0x5b5a28, wind: 0.07 }), [...scatter(46 * K, 3, 17, 0.55, 1.15, nearTree, { gap: 0.7 }), ...scatter(150 * K, 17, 44, 1.1, 2.3, off, { gap: 1.1 })], true, S);
  place(G.bigleaf, leafMat({ a: 0x1b5b3a, b: 0x3f9458, stem: 0x8a3a4a, wind: 0.05, rough: 0.34, glow: 1.2, veins: true }), [...scatter(26 * K, 4, 18, 0.6, 1.25, thick, { gap: 1.5 }), ...scatter(80 * K, 16, 42, 1.3, 2.9, off, { gap: 1.8 })], true, S);
  place(G.bellflower, leafMat({ a: 0x3f7a2a, b: 0x79a83c, stem: 0x5f7a35, accent: 0x7a3fc0, accentB: 0xe0a0f4, wind: 0.10, glow: 1.3 }), scatter(70 * K, 2.6, 19, 0.6, 1.15, thick, { gap: 0.45 }), true, S);
  if (!Q.low) place(G.shrub, leafMat({ card: true, a: 0x234c16, b: 0x5f862c, stem: 0x5a4a30, wind: 0.05, glow: 0.7 }), scatter(26 * K, 10, 21, 0.5, 0.95, nearTree, { gap: 1.8 }), true, S); place(G.shrubFar, leafMat({ card: true, a: 0x25502a, b: 0x5f8234, stem: 0x5a4a30, wind: 0.04, glow: 0.6 }), scatter(Q.shrubs, Q.low ? 13 : 21, 56, 0.8, 2.3, () => true, { gap: 1.2 }), false, S, true);
  place(G.capshroom, leafMat({ a: 0xd8703a, b: 0xe89a58, stem: 0xe9d8b8, accent: 0xb8401f, accentB: 0xf3a45a, wind: 0, rough: 0.3 }), scatter(34 * K, 2.2, 20, 0.6, 1.5, nearTree, { gap: 0.6 }), true, 1);
  place(G.clover, leafMat({ a: 0x37761f, b: 0x7db33a, stem: 0x4d7a2a, wind: 0.012 }), scatter(300 * K, 1.2, 17, 0.8, 1.6, (x, z) => trail(x, z) < 0.35), false, S);

  // --- grass: a fixed set of tufts that wraps around the camera's focus point
  const grass = (g: THREE.BufferGeometry, count: number, tile: number, inner: number, tall: number) => {
    count = Math.floor(count); const ig = new THREE.InstancedBufferGeometry(); ig.index = g.index; for (const k of ['position', 'color']) ig.setAttribute(k, g.getAttribute(k)); ig.instanceCount = count;
    const a = new Float32Array(count * 4); for (let i = 0; i < count; i++) a.set([rnd() * tile, rnd() * tile, rnd() * 6.283, rnd()], i * 4); ig.setAttribute('inst', new THREE.InstancedBufferAttribute(a, 4));
    const m: any = new THREE.MeshSSSNodeMaterial({ side: THREE.DoubleSide }), I = attribute('inst', 'vec4'), c = attribute('color'), P = positionGeometry;
    const f = W.focus.xz, o = I.xy.sub(f).div(tile), xz2 = fract(o).sub(0.5).mul(tile).add(f), md = texture(mt, muv(xz2), 0), dF = length(xz2.sub(f));
    const edge = smoothstep(tile * 0.5, tile * 0.36, dF).mul(inner ? smoothstep(inner * 0.36, inner * 0.5, dF) : 1), dens = smoothstep(0.55, 0.05, md.g).mul(md.b.mul(0.65).add(0.45));
    const sc = smoothstep(0, 0.25, dens.sub(I.w.mul(0.72))).mul(edge).mul(md.b.mul(0.65).add(0.55)).mul(I.w.mul(0.4).add(0.8)).mul(tall), cs = cos(I.z), sn = sin(I.z);
    const lp = vec3(P.x.mul(cs).add(P.z.mul(sn)), P.y, P.z.mul(cs).sub(P.x.mul(sn))).mul(sc), hgt = pow(c.x, float(1.5)); let wp = vec3(xz2.x, md.r, xz2.y).add(lp).add(wind(vec3(xz2.x, 0, xz2.y)).mul(hgt).mul(sc).mul(0.085));
    if (!inner) for (let i = 0; i < 8; i++) { const ft = W.feet.element(i), dv = wp.xz.sub(ft.xz), dl = length(dv).max(0.01), k = smoothstep(0.26, 0.08, dl.div(ft.w)).mul(smoothstep(0.22, 0.0, ft.y.sub(md.r))); wp = vec3(wp.x.add(dv.x.div(dl).mul(k).mul(0.10)), mix(wp.y, md.r.add(0.012), k.mul(0.92)), wp.z.add(dv.y.div(dl).mul(k).mul(0.10))); }
    m.positionNode = wp; const v = varying(c), l = varying(md.b), id = varying(I.w); m.normalNode = transformNormalToView(normalize(vec3(sin(id.mul(40)).mul(0.35), 1, cos(id.mul(57)).mul(0.35))));
    const mac = varying(texture(mt, muv(xz2.mul(0.37)), 0).b), tip = mix(mix(col(0x9a9c46), col(0x7d9440), mac), mix(col(0x6b9038), col(0x487a34), mac), l), root = mix(col(0x33451a), col(0x1f3d18), l), g0 = mix(root, mix(tip, col(0xb9b45a), smoothstep(0.72, 1, id).mul(0.75)), v.x.mul(0.9).add(0.06));
    m.colorNode = g0.mul(v.z.mul(0.8).add(0.85)); m.aoNode = v.y; m.roughnessNode = float(0.62); m.specularIntensityNode = float(0.3); m.thicknessColorNode = g0.mul(vec3(1.45, 1.5, 0.5)).mul(v.x); m.thicknessDistortionNode = float(0.2); m.thicknessAmbientNode = float(0.10); m.thicknessAttenuationNode = float(1); m.thicknessPowerNode = float(3); m.thicknessScaleNode = float(1.8);
    const me = new THREE.Mesh(ig, m); me.frustumCulled = false; me.receiveShadow = true; me.renderOrder = 1; scene.add(me); };
  grass(G.grassA, Q.grass * 0.72, Q.grassTile, 0, 0.95); grass(G.grassB, Q.grass * 0.28, Q.grassTile, 0, 0.9); grass(G.grassFar, Q.far, Q.farTile, Q.grassTile, Q.low ? 1.0 : 1.35);

  // --- pollen drifting in the light
  const dg = new THREE.InstancedBufferGeometry(), dq = new THREE.PlaneGeometry(1, 1); dg.index = dq.index; dg.setAttribute('position', dq.attributes.position); dg.setAttribute('uv', dq.attributes.uv); dg.instanceCount = Q.dust; const da = new Float32Array(Q.dust * 4).map(() => rnd()); dg.setAttribute('inst', new THREE.InstancedBufferAttribute(da, 4));
  const dm: any = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), I = attribute('inst', 'vec4'), bx = vec3(16, 4.5, 16), dr = I.xyz.mul(bx).add(vec3(U.time.mul(0.22), sin(U.time.mul(0.5).add(I.w.mul(30))).mul(0.25), U.time.mul(0.12))).sub(W.focus), ctr = fract(dr.div(bx)).sub(0.5).mul(bx).add(W.focus).add(vec3(0, 1.5, 0));
  const right = vec3((TSL as any).cameraViewMatrix.element(0).x, (TSL as any).cameraViewMatrix.element(1).x, (TSL as any).cameraViewMatrix.element(2).x), upv = vec3((TSL as any).cameraViewMatrix.element(0).y, (TSL as any).cameraViewMatrix.element(1).y, (TSL as any).cameraViewMatrix.element(2).y), sz = I.w.mul(0.014).add(0.008);
  const nearF = smoothstep(0.6, 2.2, length(ctr.sub(cameraPosition)));
  dm.positionNode = ctr.add(right.mul(positionGeometry.x.mul(sz))).add(upv.mul(positionGeometry.y.mul(sz))); dm.colorNode = vec3(1.0, 0.85, 0.5).mul(saturate(dot(normalize(positionWorld.sub(cameraPosition)), U.sun)).pow(2).mul(0.7).add(0.15)); dm.opacityNode = smoothstep(0.5, 0.0, length(uv().sub(0.5))).mul(0.8).mul(varying(nearF)); dm.fog = false;
  const dust = new THREE.Mesh(dg, dm); dust.frustumCulled = false; scene.add(dust);
  return { scene, sun, obstacles, shadowBox: box };
}
