import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { anatomy, refJoints, B, JAW_OPEN, PAW_Y, type Anatomy, type Params, type V3 } from './anatomy';
import type { BodyMesh } from './mesher';
import { U, skinMaterial, earMaterial, eyeMaterial, hornMaterial, wetMaterial } from './skin';
import { height, PLAY, smooth } from './terrain';
import { Q } from './quality';

const V = THREE.Vector3, QT = THREE.Quaternion, X = new V(1, 0, 0), Y = new V(0, 1, 0), Z = new V(0, 0, 1);
const mix = (a: number, b: number, t: number) => a + (b - a) * t, frac = (x: number) => x - Math.floor(x), clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const rot = (ax: THREE.Vector3, a: number) => new QT().setFromAxisAngle(ax, a), v3 = (p: V3) => new V(p[0], p[1], p[2]);
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const CAP = 170000;
/** ph runs 0..1 once per stride: down until `duty`, then in the air. A leg lifts once per stride and no more. */
type Leg = { foot: THREE.Vector3; from: THREE.Vector3; yaw: number; yaw0: number; swing: boolean; t: number; roll: number; far: boolean; ph: number; off: number; ph0: number; held: boolean; aim: number; turn: number; plan: number; goalYaw: number; fresh: boolean; easy: number; slew: number; pace: number; load: number; fa: number; tilt: number; bend: number; home: boolean; hinge: THREE.Vector3; pole: THREE.Vector3; lost: boolean; rest: number; turnV: number; aimV: number };
type Gait = { walk: number[]; trot: number[]; run: number[]; step: number; duty: number[] };
// when each leg lifts, as a fraction of the stride: 0 FL, 1 FR, 2 HL, 3 HR (six legs: front, middle, hind pairs, moving as two tripods)
const GAITS: Record<string, Gait> = {
  biped: { walk: [0, 0.5], trot: [0, 0.5], run: [0, 0.5], step: 2.3, duty: [0.66, 0.40] }, // legs simply alternate; stride and time on the ground are worked out from leg length and speed
  quad: { walk: [0.25, 0.75, 0, 0.5], trot: [0.5, 0, 0, 0.5], run: [0.40, 0.52, 0, 0.12], step: 2.15, duty: [0.66, 0.36] },
  hex: { walk: [0.10, 0.60, 0.55, 0.05, 0, 0.5], trot: [0.05, 0.55, 0.52, 0.02, 0, 0.5], run: [0.05, 0.55, 0.52, 0.02, 0, 0.5], step: 1.9, duty: [0.62, 0.46] },
  serpent: { walk: [], trot: [], run: [], step: 2, duty: [0.6, 0.4] } };
/** a sprung value with weight: it overshoots and settles instead of easing */
class Spring { x = 0; v = 0; constructor(public w: number, public z: number) {} go(to: number, dt: number, push = 0) { this.v += ((to - this.x) * this.w * this.w - 2 * this.z * this.w * this.v + push) * dt; return (this.x += this.v * dt); } }
/** a limit that is approached, never hit */
const soft = (x: number, l: number) => l * Math.tanh(x / l);
/** how far a paw may turn against its body: free to 45 degrees, then it gives way */
const wring = (a: number) => (Math.abs(a) < 0.8 ? a : Math.sign(a) * (0.8 + soft(Math.abs(a) - 0.8, 0.35)));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const PALETTE = { biped: [0x3f78a8, 0x1d1f45, 0xf3c65a, 0xf3dfc4], quad: [0xbf6a3c, 0x3a2440, 0xf0b45e, 0xf0c9a0], hex: [0x4f8a6a, 0x16323c, 0xf08a4a, 0xd8d49a], serpent: [0xc9a24a, 0x2a2f58, 0xf4e2b0, 0xf2dcb8] };

export class Creature {
  params: Params = { kind: 'quad', body: 0.45, legs: 0.45, heart: 0.45 };
  group = new THREE.Group(); mesh!: THREE.SkinnedMesh; bones: THREE.Bone[] = []; an: Anatomy = anatomy(this.params); private goal = this.an; J: V3[] = this.an.joints.map(j => [...j] as V3); private stand: { foot: V3; shin: V3 }[] = []; private ell = this.an.legLen; private lift = new Spring(5.5, 0.6); private rock = new Spring(6, 0.6); private tip = new Spring(6, 0.7); private flex = new Spring(17, 0.75); private neck = new Spring(11, 0.42); private lead = new Spring(8, 0.6); private jig = { y: 0, v: 0 }; private lastY = 0; private lastVY = 0;
  obstacles: { x: number; z: number; r: number }[] = [];
  pos = new V(0, 0, 0); yaw = 0.5; speed = 0; yawRate = 0; stamina = 1; spent = false; bpm = 60; meshMs = 0; tris = 0; beat = 0; gait = 'idle';
  private worker = new Worker(new URL('./mesher.ts', import.meta.url), { type: 'module' });
  private busy = false; private queued: number | null = null; private pending: BodyMesh | null = null; private ready!: () => void; first = new Promise<void>(r => (this.ready = r));
  private legs: Leg[] = []; private wasMoving = false; private wantV = 0; private crouch = 0; private over2 = new Spring(9, 0.75); private stance = 0; private hurry = 0; private lop = new Spring(20, 0.8); private riders: { o: THREE.Object3D; rest: THREE.Matrix4; b: number[]; w: number[] }[] = []; private sink = 0; private need = 0; private drop = new Spring(26, 0.95); private stepMax = 1;
  private trail: { x: number; z: number; s: number }[] = []; private amp = 0.1; private laid = 0; private over = new Array(B.count).fill(0); private raise = 1; private cyc = 0; private hb = 0; private br = 0; private effort = 0; private bodyY = 0; private pitch = 0; private roll = 0; private bend = 0; private run = 0;
  private wq = Array.from({ length: B.count }, () => new QT()); private wp = Array.from({ length: B.count }, () => new V());
  private tailDir = Array.from({ length: 6 }, () => new V(0, 0, -1)); private tailVel = Array.from({ length: 6 }, () => new V()); private look = { y: 0, p: 0, vy: 0, vp: 0, ty: 0, tp: 0, t: 0 }; private blink = { t: 2, v: 0 }; private earV = [0, 0]; private earA = [0, 0]; private time = 0; private lastSpeed = 0;
  private parts: Record<string, THREE.BufferGeometry> = {}; private at: { eyes: THREE.Object3D[]; balls: THREE.Mesh[]; up: THREE.Mesh[]; dn: THREE.Mesh[]; ears: THREE.Object3D[]; fan: THREE.Mesh; claws: THREE.Mesh[]; nubs: THREE.Mesh[]; tU: THREE.Mesh[]; tL: THREE.Mesh[]; tongue: THREE.Mesh } | null = null;
  /** screenshots: hold the eyes open */ stare = false; lookAt: THREE.Vector3 | null = null;

  async load() {
    const [gltf, tex] = await Promise.all([new GLTFLoader().loadAsync(Q.low ? 'gen/creature_low.glb' : 'gen/creature.glb'), new THREE.TextureLoader().loadAsync('gen/skin.png')]);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = Q.aniso; tex.colorSpace = THREE.NoColorSpace;
    gltf.scene.traverse((o: any) => { if (o.isMesh) this.parts[o.name] = o.geometry; });
    const g = new THREE.BufferGeometry(), at = (n: string, a: any, s: number) => { const b = new THREE.BufferAttribute(a, s); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, b); };
    at('position', new Float32Array(CAP * 3), 3); at('normal', new Float32Array(CAP * 3), 3); at('tangent', new Float32Array(CAP * 4), 4); at('canon', new Float32Array(CAP * 3), 3); at('skinIndex', new Uint16Array(CAP * 4), 4); at('skinWeight', new Float32Array(CAP * 4), 4); at('dataA', new Float32Array(CAP * 4), 4); at('dataB', new Float32Array(CAP * 4), 4);
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(CAP * 6), 1)); g.setDrawRange(0, 0);
    const skin = skinMaterial(tex); this.mesh = new THREE.SkinnedMesh(g, skin); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true;
    for (let i = 0; i < B.count; i++) { const b = new THREE.Bone(); b.matrixAutoUpdate = false; this.bones.push(b); this.group.add(b); }
    this.mesh.bind(new THREE.Skeleton(this.bones, this.bones.map(() => new THREE.Matrix4())), new THREE.Matrix4()); this.group.add(this.mesh);
    this.attach(skin, tex); this.adopt(this.an);
    this.worker.onmessage = (e: MessageEvent<BodyMesh>) => { this.pending = e.data; this.busy = false; if (!this.tris) this.swap(e.data); // first body: nothing to wait for
      if (this.queued !== null) { const q = this.queued; this.queued = null; this.rebuild(q); } };
    this.worker.onerror = e => console.error('mesher', e.message);
    this.rebuild(Q.bodyQ); this.place(0, 0); return this.first;
  }
  /** take on a body plan: new limbs start standing under the new body */
  private adopt(an: Anatomy) {
    this.J = an.joints.map(j => [...j] as V3); this.stand = an.limbs.map(l => ({ foot: [...l.foot] as V3, shin: [...l.shin] as V3 })); this.ell = an.legLen; const w = GAITS[an.kind].walk;
    this.legs = an.limbs.map((_, i) => ({ foot: new V(), from: new V(), yaw: this.yaw, yaw0: this.yaw, swing: false, t: 0, roll: 0, far: false, ph: 0, off: w[i], ph0: 0, held: false, aim: 0, turn: 0, plan: 0, goalYaw: 0, fresh: true, easy: 0, slew: 0, pace: 0, load: 0, fa: 0, tilt: 0, bend: 0.5, home: false, hinge: new V(), pole: new V(), lost: false, rest: 1, turnV: 0, aimV: 0 }));
    this.need = 0; [this.lop, this.over2, this.drop, this.lift, this.rock, this.tip, this.flex, this.neck, this.lead].forEach(q => (q.x = q.v = 0)); this.over.fill(0); this.place(this.pos.x, this.pos.z);
  }
  place(x: number, z: number, yaw = this.yaw) {
    this.pos.set(x, 0, z); this.yaw = yaw; this.speed = this.wantV = 0; this.wasMoving = false; this.bodyY = height(x, z); this.legs.forEach((l, i) => { l.swing = l.held = l.home = false; l.yaw = yaw; l.roll = 0; l.hinge.set(0, 0, 0); l.pole.set(0, 0, 0); this.neutral(i, l.foot); }); this.tailDir.forEach(d => d.set(-Math.sin(yaw), 0, -Math.cos(yaw))); this.tailVel.forEach(d => d.set(0, 0, 0));
    this.trail = []; this.laid = 0; const s = Math.sin(yaw), c = Math.cos(yaw); for (let q = 7; q >= 0; q -= 0.02) { const w = 0.13 * Math.sin(-q * 5.2) * Math.min(1, q); this.trail.push({ x: x - s * q + c * w, z: z - c * q - s * w, s: 0 }); } this.arc(0);
  }
  private arc(from: number) { const T = this.trail; for (let i = Math.max(1, from); i < T.length; i++) T[i].s = T[i - 1].s + Math.hypot(T[i].x - T[i - 1].x, T[i].z - T[i - 1].z); }
  /** the skeleton follows the sliders every frame; the skin catches up when its rebuild lands */
  private ease(dt: number) { const k = 1 - Math.exp(-dt * 13), to = (a: V3, b: V3) => { for (let c = 0; c < 3; c++) a[c] += (b[c] - a[c]) * k; }; this.J.forEach((j, i) => to(j, this.goal.joints[i])); this.stand.forEach((q, i) => { to(q.foot, this.goal.limbs[i].foot); to(q.shin, this.goal.limbs[i].shin); }); this.ell += (this.goal.legLen - this.ell) * k; }
  rebuild(q: number) { this.goal = anatomy({ ...this.params, kind: this.an.kind }); if (this.busy) { this.queued = q; return; } this.busy = true; this.worker.postMessage({ p: { ...this.params }, q, id: 0 }); }

  private attach(skin: THREE.Material, tex: THREE.Texture) {
    const P = this.parts, M = (g: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; };
    const eyeM = eyeMaterial(), earM = earMaterial(tex), claw = hornMaterial(0x1d1218, 0x8a6a55), horn = hornMaterial(0x34202f, 0xe8bd86), tooth = hornMaterial(0xc9a884, 0xfff3dc), tong = wetMaterial(0x8e2a3c, 0xe07a80);
    const a: NonNullable<Creature['at']> = { eyes: [], balls: [], up: [], dn: [], ears: [], fan: M(P.ear, earM), claws: [], nubs: [], tU: [], tL: [], tongue: M(P.tongue, tong) }; const H = this.bones[B.head];
    for (let i = 0; i < 2; i++) {
      const f = new THREE.Object3D(), ball = M(P.eye, eyeM); ball.castShadow = ball.receiveShadow = false; f.add(ball); const e = this.an.eyes[i];
      const mk = (sy: number) => { // lids share the body skin shader: give them matching rest-space attributes
        const g = P.lid.clone(), p = g.getAttribute('position'), n = p.count, c = new Float32Array(n * 3), da = new Float32Array(n * 4), db = new Float32Array(n * 4), tg = new Float32Array(n * 4);
        for (let v = 0; v < n; v++) { c.set([e.c[0] + p.getX(v) * e.r, e.c[1] + p.getY(v) * e.r * sy, e.c[2] - 0.12 + p.getZ(v) * e.r], v * 3); da.set([sy > 0 ? 0.34 : 0.55, 0, 1, 0.92], v * 4); db.set([0, 0, 0, 1], v * 4); const nx = g.getAttribute('normal').getX(v), nz = g.getAttribute('normal').getZ(v), l = Math.hypot(nx, nz) || 1; tg.set([nz / l, 0, -nx / l || (l === 1 ? 1 : 0), 1], v * 4); }
        g.setAttribute('canon', new THREE.BufferAttribute(c, 3)); g.setAttribute('dataA', new THREE.BufferAttribute(da, 4)); g.setAttribute('dataB', new THREE.BufferAttribute(db, 4)); g.setAttribute('tangent', new THREE.BufferAttribute(tg, 4));
        const o = M(g, skin); o.scale.set(1.03, 1.03 * sy, 1.03); f.add(o); return o; };
      a.up.push(mk(1)); a.dn.push(mk(-1)); a.balls.push(ball); a.eyes.push(f); H.add(f);
      const ear = new THREE.Object3D(), em = M(P.ear, earM); em.receiveShadow = false; ear.add(em); a.ears.push(ear); H.add(ear);
    }
    for (let i = 0; i < 18; i++) { const o = M(P.claw, claw); a.claws.push(o); H.add(o); }
    for (let i = 0; i < 24; i++) { const o = M(P.horn, horn); o.matrixAutoUpdate = false; a.nubs.push(o); this.group.add(o); }
    for (let i = 0; i < 14; i++) { const u = M(P.tooth, tooth), l = M(P.tooth, tooth); u.castShadow = l.castShadow = false; a.tU.push(u); a.tL.push(l); H.add(u); this.bones[B.jaw].add(l); }
    a.fan.receiveShadow = false; a.fan.matrixAutoUpdate = false; this.group.add(a.fan); a.tongue.castShadow = false; this.bones[B.jaw].add(a.tongue); this.at = a;
  }
  /** swap in a finished body: buffers, bind pose and attachments change in the same frame */
  private swap(m: BodyMesh) {
    this.pending = null; if (m.n > CAP) { console.warn('body too dense', m.n); return; }
    const g = this.mesh.geometry, was = this.an.kind, an = (this.an = m.an), J = an.joints; if (an.kind !== was) { this.goal = an; this.adopt(an); }
    const pal = PALETTE[an.kind]; U.flank.value.set(pal[0]); U.saddle.value.set(pal[1]); U.spot.value.set(pal[2]); U.belly.value.set(pal[3]);
    for (const k of ['position', 'normal', 'tangent', 'canon', 'skinIndex', 'skinWeight', 'dataA', 'dataB'] as const) { const b = g.getAttribute(k) as THREE.BufferAttribute; (b.array as Float32Array).set(m[k] as Float32Array); b.clearUpdateRanges(); b.addUpdateRange(0, m[k].length); b.needsUpdate = true; }
    const ix = g.index!; (ix.array as Uint32Array).set(m.index); ix.clearUpdateRanges(); ix.addUpdateRange(0, m.index.length); ix.needsUpdate = true; g.setDrawRange(0, m.index.length); this.tris = m.index.length / 3; this.meshMs = m.ms;
    J.forEach((j, i) => this.mesh.skeleton.boneInverses[i].makeTranslation(-j[0], -j[1], -j[2]));
    const a = this.at!, set = (o: THREE.Object3D, bone: number, p: THREE.Vector3) => { if (o.parent !== this.bones[bone]) this.bones[bone].add(o); o.position.copy(p).sub(v3(J[bone])); }, basis = (z: THREE.Vector3, up: THREE.Vector3) => { const x = up.clone().cross(z).normalize(); return new QT().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z)); };
    an.eyes.forEach((e, i) => { set(a.eyes[i], B.head, v3(e.c)); a.eyes[i].quaternion.copy(basis(v3(e.dir).normalize(), Y)); a.eyes[i].scale.setScalar(e.r); });
    an.ears.forEach((e, i) => { set(a.ears[i], B.head, v3(e.p)); const up = new V(e.side * 0.80, 0.60, -0.42).normalize(), f = new V(e.side * 0.42, 0.05, 0.90); f.sub(up.clone().multiplyScalar(f.dot(up))).normalize(); const x = up.clone().cross(f); a.ears[i].userData.q = new QT().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, up, f)); a.ears[i].children[0].scale.set(e.size * e.side, e.size, e.size); });
    const end = B.tail + an.tails - 1; a.fan.visible = an.fan > 0; const fanRest = new THREE.Matrix4().compose(v3(J[end]).add(new V(0, 0.012, -0.02)), new QT().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V(0, 0.98, -0.2).normalize(), new V(0, 0.2, -0.98).normalize(), new V(-1, 0, 0))), new V(0.34, 0.36, 0.20).multiplyScalar(an.fan || 1));
    a.claws.forEach((o, i) => (o.visible = i < an.claws.length)); a.nubs.forEach((o, i) => (o.visible = i < m.nubs.length));
    an.claws.forEach((c, i) => { set(a.claws[i], c.bone, v3(c.p)); a.claws[i].quaternion.copy(basis(v3(c.dir), Y)).multiply(rot(X, -0.12)); a.claws[i].scale.set(c.size * 0.95, c.size, c.size); });
    const grip = (v: number) => ({ b: Array.from(m.skinIndex.slice(v * 4, v * 4 + 4)), w: Array.from(m.skinWeight.slice(v * 4, v * 4 + 4)) });
    this.riders = [{ o: a.fan, rest: fanRest, ...grip(m.fanV) }, ...m.nubs.map((n, i) => { const nn = v3(n.n as V3), d = nn.clone().add(new V(0, 0, -0.75)).normalize(); return { o: a.nubs[i], rest: new THREE.Matrix4().compose(v3(n.p as V3).addScaledVector(nn, -0.012), basis(d, new V(0, 1, 0.3)), new V(n.size * 0.85, n.size, n.size)), ...grip(n.v) }; })];
    const hs = an.hs, hg = v3(an.hinge), op = (x: number, y: number, z: number) => new V(x, y, z).applyAxisAngle(X, JAW_OPEN).multiplyScalar(hs).add(hg);
    for (let i = 0; i < 14; i++) { const u = (i / 13) * 2 - 1, th = u * 1.16, zz = 0.115 + 0.165 * Math.cos(th), xx = 0.058 * Math.sin(th) / Math.sin(1.35) * (1.1 - 0.15 * Math.cos(th)), sz = (0.021 + 0.007 * Math.abs(Math.sin(i * 2.3))) * hs;
      set(a.tU[i], B.head, new V(xx, -0.046, zz + 0.012).multiplyScalar(hs).add(hg)); a.tU[i].quaternion.copy(rot(X, Math.PI / 2)); a.tU[i].scale.setScalar(sz);
      set(a.tL[i], B.jaw, op(xx * 0.92, -0.066, zz)); a.tL[i].quaternion.copy(rot(X, -Math.PI / 2 + JAW_OPEN)); a.tL[i].scale.setScalar(sz * 0.9); }
    set(a.tongue, B.jaw, op(0, -0.086, 0.085)); a.tongue.quaternion.copy(rot(X, JAW_OPEN)); a.tongue.scale.setScalar(0.165 * hs);
    U.heartR.value = an.heart.r; U.heart.value = this.params.heart; U.chestR.value = an.chestR; const RJ = refJoints(an.kind); U.heartC.value.set(0, RJ[3][1] - 0.07, RJ[3][2] + 0.03); this.ready();
  }

  private neutral(l: number, out: THREE.Vector3, yaw = this.yaw) { const p = this.stand[l].foot, s = Math.sin(yaw), c = Math.cos(yaw); out.set(this.pos.x + p[0] * c + p[2] * s, 0, this.pos.z - p[0] * s + p[2] * c); out.y = height(out.x, out.z); return out; }
  private span(o: number) { const J = this.J; let s = 0; for (let k = 0; k < 3; k++) s += Math.hypot(J[o + k + 1][0] - J[o + k][0], J[o + k + 1][1] - J[o + k][1], J[o + k + 1][2] - J[o + k][2]); return s; }
  /** a direction that is only trusted as far as it is well defined: when a leg points along its own hinge the answer is noise, so the last good one is kept and eased */
  private steady(keep: THREE.Vector3, want: THREE.Vector3, sure: number, dt: number) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw), x = want.x * c - want.z * s, z = want.x * s + want.z * c; if (!keep.lengthSq()) keep.set(x, want.y, z); const k = 1 - Math.exp(-dt * mix(7, 260, smooth(0.25, 0.75, sure))); keep.x += (x - keep.x) * k; keep.y += (want.y - keep.y) * k; keep.z += (z - keep.z) * k; keep.normalize(); return want.set(keep.x * c + keep.z * s, keep.y, keep.z * c - keep.x * s); }
  /** turn one limb segment. All segments of a limb share its hinge axis, so knees only bend; twist is left to the hip and ankle */
  private seg(b: number, from: THREE.Vector3, to: THREE.Vector3, bindPole: THREE.Vector3, axis: THREE.Vector3) {
    const J = this.J, frame = (d: THREE.Vector3, ax: THREE.Vector3) => { const x = ax.clone().addScaledVector(d, -ax.dot(d)).normalize(); return new QT().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, d, x.clone().cross(d))); }, r = v3(J[b + 1]).sub(v3(J[b])).normalize();
    this.wq[b].copy(frame(to.clone().sub(from).normalize(), axis)).multiply(frame(r, r.clone().cross(bindPole)).invert()); this.wp[b].copy(from);
  }

  update(dt: number, move: THREE.Vector2, wantRun: boolean) {
    if (this.pending) this.swap(this.pending); if (!this.an) return; this.time += dt; this.ease(dt); const t = this.time, an = this.an, J = this.J, ell = this.ell, p = this.params, vN = Math.sqrt(9.81 * ell);
    // --- stamina, heart, breath: all driven by heart size
    const mag = Math.min(1, move.length()); if (this.stamina <= 0) this.spent = true; if (this.stamina > 0.4) this.spent = false;
    const running = wantRun && mag > 0.1 && !this.spent; const cap = mix(5, 40, Math.pow(p.heart, 1.2));
    this.stamina = clamp(this.stamina + (running && this.speed > 0.6 * vN ? -dt / cap : dt / mix(16, 7, p.heart)), 0, 1);
    const tired = 1 - this.stamina; this.effort = damp(this.effort, clamp((running ? 0.55 : 0.12 * mag) + tired * 0.75, 0, 1), 0.9, dt);
    this.bpm = mix(mix(128, 44, p.heart), mix(225, 138, p.heart), this.effort); this.hb = this.hb + (this.bpm / 60) * dt; const hp = frac(this.hb);
    this.beat = Math.exp(-(((hp - 0.10) / 0.055) ** 2)) + 0.55 * Math.exp(-(((hp - 0.34) / 0.06) ** 2)); U.beat.value = this.beat; U.beatT.value = hp / (this.bpm / 60); U.time.value = t; U.flush.value = tired;
    this.br += dt * mix(0.32, 2.3, Math.pow(this.effort, 1.2)); const inh = 0.5 - 0.5 * Math.cos(this.br * Math.PI * 2), bAmp = mix(0.011, 0.030, this.effort) * mix(0.8, 1.35, an.chestR / 0.4); U.breath.value = (inh - 0.35) * bAmp;
    // --- locomotion: speeds scale with leg length (dynamic similarity)
    const target = mag * (running ? (an.kind === 'quad' ? 1.5 : 1.3) * vN * mix(0.72, 1, Math.min(1, this.stamina * 3)) : (this.spent ? 0.30 : 0.43) * vN); let dy = 0;
    if (mag > 0.05) { const to = this.skirt(move.x / mag, move.y / mag, an.chestR); dy = Math.atan2(to[0], to[1]) - this.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); }
    const snake = an.kind === 'serpent', G = GAITS[an.kind], maxTurn = snake ? 0.15 + this.speed / Math.max(0.42 + an.bellyR * 1.6, (an.length + 0.3) / 6.28) : mix(2.5, 1.9, this.run) * mix(1.15, 0.85, p.legs) * (an.kind === 'hex' ? 0.75 : 1); this.yawRate = damp(this.yawRate, mag > 0.05 ? clamp(dy * 4, -maxTurn, maxTurn) : 0, 7, dt); this.yaw += this.yawRate * dt;
    this.wantV = damp(this.wantV, target * clamp(Math.cos(dy) * 1.15 + 0.1, snake ? 0.55 : 0.12, 1), 12, dt); const goalV = this.wantV, rate = goalV > this.speed ? 2.6 : 4.2; this.speed = damp(this.speed, goalV, rate, dt); if (this.speed < 0.02 && !mag) this.speed = 0; { const rr = Math.hypot(this.pos.x, this.pos.z) || 1, out = (this.pos.x * Math.sin(this.yaw) + this.pos.z * Math.cos(this.yaw)) / rr; if (out > 0.05) this.speed = Math.min(this.speed, (0.25 + 3 * Math.max(0, PLAY - 0.1 - rr)) / out); } // brakes at the edge of the world; the clamp below is only a backstop
    const fwd = new V(Math.sin(this.yaw), 0, Math.cos(this.yaw)), side = new V(fwd.z, 0, -fwd.x), old = this.pos.clone(); this.pos.addScaledVector(fwd, this.speed * dt);
    for (const o of this.obstacles) for (const off of [0.45, -0.25]) { const dx = this.pos.x + fwd.x * off - o.x, dz = this.pos.z + fwd.z * off - o.z, d = Math.hypot(dx, dz), R = o.r + an.chestR + 0.12; if (d < R && d > 1e-3) { this.pos.x += (dx / d) * (R - d); this.pos.z += (dz / d) * (R - d); } }
    const rr = Math.hypot(this.pos.x, this.pos.z); if (rr > PLAY) { this.pos.x *= PLAY / rr; this.pos.z *= PLAY / rr; } const vel = this.pos.clone().sub(old).divideScalar(Math.max(dt, 1e-4)); vel.y = 0; const real = vel.length();
    const fr = real / vN; this.run = damp(this.run, smooth(0.62, 1.15, fr), 5, dt); const lope = an.kind === 'quad' ? this.run * smooth(0.15, 0.4, p.legs) : 0, mv = smooth(0.02, 0.25, fr), wq = this.wq, wp = this.wp;
    this.gait = real < 0.05 ? 'idle' : snake ? 'slither' : this.run < 0.4 ? 'walk' : lope > 0.5 ? 'lope' : 'trot';
    const kid = (b: number, q: THREE.Quaternion) => { const a = an.parent[b]; wq[b].copy(wq[a]).multiply(q); wp[b].copy(v3(J[b]).sub(v3(J[a])).applyQuaternion(wq[a]).add(wp[a])); };
    const n = new V(), nl = this.legs.length; let body: THREE.Quaternion, c2 = 0, sway = 0;
    if (snake) { this.bend = damp(this.bend, clamp(this.yawRate * 0.16, -0.42, 0.42), 5, dt); body = this.slither(dt, vel, real, fwd, side, mv, inh); }
    else {
    // --- feet. One clock; each leg holds its place in the stride and drifts to its place in a new gait without ever running backwards
    const D = J[an.limbs[0].bone][2] - J[an.limbs[nl - 1].bone][2], reachS = Math.min(...an.limbs.map(q => { const full = this.span(q.bone) * 0.955, h = (J[q.bone][1] - PAW_Y) * 0.90; return Math.sqrt(Math.max(0.01, full * full - h * h)); })), two = nl === 2, spanMax = two ? 1.30 * reachS : Math.min(an.kind === 'quad' ? 1.25 * reachS : 0.45 * ell + 0.12, (an.kind === 'quad' ? 1.02 - 0.2 * p.body : 0.44) * D), stride = Math.max(0.42 * ell, Math.min(spanMax / 0.27, G.step * ell * Math.pow(Math.max(fr, 0.02), two ? 0.60 : 0.68))), moving = real > 0.05 && (mag > 0.05 || real > 0.12 * vN);
    const duty = Math.min(two ? clamp(0.47 * Math.pow(Math.max(fr, 0.1), -0.4), 0.38, 0.68) : mix(G.duty[0], G.duty[1], this.run), spanMax / stride), quick = (this.hurry = damp(this.hurry, (Math.abs(this.yawRate) * duty) / 1.5, 8, dt)), freq = moving ? Math.max(real / stride, mag > 0.05 ? 0.55 / Math.sqrt(ell) : 0, quick) : 0, /* turning needs steps too: no foot should be twisted more than about 45 degrees */ want = (i: number) => mix(G.walk[i], mix(G.trot[i], G.run[i], lope), smooth(0.35, 0.65, this.run));
    this.stepMax = spanMax;
    /** ground covered in the next T seconds, allowing for speeding up or slowing down */
    const cover = (T: number) => (goalV * T + ((real - goalV) * (1 - Math.exp(-rate * T))) / rate);
    if (moving && !this.wasMoving) { // set off: a hind leg lifts first; legs that would already be in the air wait for their next turn
      this.cyc = duty - 0.02 - G.walk[2 < nl ? nl - 2 : 0]; this.legs.forEach((l, i) => { if (!l.swing) { l.off = want(i); l.ph = frac(this.cyc + l.off); l.held = l.ph >= duty; } else { l.ph = Math.max(duty, l.ph); l.off = frac(l.ph - this.cyc); } }); }
    this.wasMoving = moving; this.cyc += freq * dt; let fore = 0, hind = 0, load = 0, pitchF = 0, rollF = 0; const busy = this.legs.some(l => l.swing); let planted = this.legs.filter(l => !l.swing).length;
    let worst = -1, far = 0; if (!moving && !busy) this.legs.forEach((l, i) => { this.neutral(i, n); const e = Math.hypot(n.x - l.foot.x, n.z - l.foot.z) + Math.abs(this.yaw - l.yaw) * 0.12; if (e > far) { far = e; worst = i; } });
    this.legs.forEach((l, i) => {
      const spec = an.limbs[i], dOff = wrap((want(i) - l.off) * Math.PI * 2) / (Math.PI * 2), slew = l.slew * dt; l.slew = damp(l.slew, clamp(dOff * 9, -0.36, 0.5) * freq, 9, dt); l.off += slew; const was = l.ph; l.ph += freq * dt + slew; const turned = l.ph >= 1; if (turned) { l.ph -= 1; l.held = false; }
      if (!l.swing) {
        l.rest += dt; const go = l.rest < 0.135 ? false : moving ? !turned && ((!l.held && (l.ph >= duty || (l.far && l.ph > duty * 0.55))) || (l.lost && planted > nl / 2)) : (i === worst && far > 0.03 * ell + 0.02) || (l.lost && planted > nl / 2);
        if (go) { planted--; if (moving && (l.ph < duty || (l.lost && l.ph > duty + 0.06))) { /* called early: skip ahead in the stride, and drift back into step afterwards */ l.ph = duty; l.off = frac(l.ph - this.cyc); } l.swing = true; l.home = !moving; l.pace = 0; l.easy = moving ? 0 : 1; l.fresh = true; l.t = 0; l.ph0 = Math.min(0.97, l.ph); l.from.copy(l.foot); l.yaw0 = l.yaw; }
        else { const tw = l.yaw - this.yaw; if (Math.abs(tw) > 0.8) l.yaw = this.yaw + wring(tw); /* the paw pivots on the spot rather than wringing the ankle */ this.neutral(i, n); const back = -((l.foot.x - n.x) * fwd.x + (l.foot.z - n.z) * fwd.z) / (stride * duty * 0.5 + 0.01); l.roll = moving ? damp(l.roll, clamp(back, 0, 1.2) ** 3 * 0.55, 30, dt) : damp(l.roll, two ? 0.30 * smooth(0.35, 1, -this.stance * spec.side) : 0, 5, dt); }
      }
      if (l.swing) {
        if (!moving) l.home = true; const spanT = l.home ? 0 : (1 - l.ph0) / Math.max(freq, 0.3); // a leg caught in the air by a stop finishes its step
        const t0 = l.t; if (l.home) { l.pace = l.pace ? damp(l.pace, 1 / 0.30, 10, dt) : 1 / 0.30; l.t += dt * l.pace; } else { l.t = turned ? 1 : Math.max(l.t, (l.ph - l.ph0) / (1 - l.ph0)); l.pace = (l.t - t0) / Math.max(dt, 1e-4); } l.t = Math.min(1, l.t);
        const left = l.home ? 0.30 * (1 - l.t) : (1 - l.t) * spanT, ahead = left + (moving ? (duty / Math.max(freq, 0.3)) / 2 : 0), twist = mag > 0.05 ? clamp(this.yawRate * Math.min(ahead, 0.35), -Math.abs(dy), Math.abs(dy)) : 0, ty0 = this.yaw + twist, fresh = l.t < 1e-3 || l.fresh; const settle = 17 * (1 - 0.2 * smooth(0.6, 0.95, l.t)), melt = (x: number, v: number) => { v += (-x * settle * settle - 34 * v) * dt; return [x + v * dt, v]; }; if (fresh) l.turn = l.turnV = 0; else [l.turn, l.turnV] = melt(l.turn + l.goalYaw - ty0, l.turnV); l.goalYaw = ty0; const ty = ty0 + l.turn; this.neutral(i, n, ty); const ideal = cover(left) + (moving ? Math.min(spanMax, goalV * duty / Math.max(freq, 0.3)) * 0.5 : 0); if (fresh) l.aim = l.aimV = 0; else [l.aim, l.aimV] = melt(l.aim + l.plan - real * dt - ideal, l.aimV); l.plan = ideal; l.fresh = false; // a change of plan blends in, and less and less as the foot comes down; the plan itself is followed exactly
        n.addScaledVector(fwd, ideal + l.aim); if (two) n.addScaledVector(side, -this.stand[i].foot[0] * mix(0.25, 0.45, this.run) * (1 - l.easy)); l.easy = damp(l.easy, l.home ? 1 : 0, 14, dt);
        const e = l.t, s1 = e * e * (3 - 2 * e), fold = Math.sin(Math.PI * Math.pow(e, 0.8)) ** 1.3; l.foot.x = mix(l.from.x, n.x, s1); l.foot.z = mix(l.from.z, n.z, s1); const up = ell * mix(0.12, spec.pole[1] > 0.5 ? 0.20 : mix(0.20, 0.15, p.legs), this.run) * mix(1, 0.5, l.easy);
        l.foot.y = Math.max(mix(l.from.y, height(n.x, n.z), s1) + up * fold, height(l.foot.x, l.foot.z)); const wide = fold * spec.wide * mix(0.6, 1, this.run) * mix(1, 0.3, l.easy); l.foot.x += side.x * spec.side * wide; l.foot.z += side.z * spec.side * wide; const lat = ((l.foot.x - this.pos.x) * side.x + (l.foot.z - this.pos.z) * side.z) * spec.side, keep = Math.max(0, Math.abs(this.stand[i].foot[0]) * (two ? 0.35 : 0.55) - lat) * smooth(0, 0.65, e); l.foot.x += side.x * spec.side * keep; l.foot.z += side.z * spec.side * keep; /* a foot in the air stays on its own side of the body */ l.yaw = l.yaw0 + (ty - l.yaw0) * s1; // headings are never wrapped: a wrapped angle snaps to the other side when a body turns fast over its foot
        l.roll = damp(l.roll, mix(0.75, -0.30, smooth(0.1, 0.85, e)) * Math.sin(Math.PI * Math.min(1, e + 0.12)), 18, dt);
        if (l.t >= 1) { l.rest = 0; l.swing = l.home = false; l.held = moving && l.ph >= duty; l.foot.y = height(l.foot.x, l.foot.z); }
      }
      // how hard this foot presses: nothing in the air, most in mid-stance; front feet brake early, hind feet push late
      const q = clamp(l.ph / duty, 0, 1), press = l.swing ? 0 : l.held || !moving ? (two ? 0.64 * (1 + 0.8 * this.stance * spec.side) : 0.64) : Math.sin(Math.PI * Math.pow(q, spec.hipZ > 0 ? 0.85 : 1.15)); l.load = damp(l.load, press, 60, dt); this.neutral(i, n); l.fa = ((l.foot.x - n.x) * fwd.x + (l.foot.z - n.z) * fwd.z) / ell;
      load += l.load; pitchF += l.load * spec.hipZ; rollF += l.load * spec.side; if (i < 2) fore += l.fa / 2; else if (i >= nl - 2) hind += l.fa / 2;
    });
    // --- trunk: a mass on its feet. Whatever the feet carry beyond its weight throws it up, and it falls when they leave the ground
    const mean = nl * (moving ? duty : 1) * 0.637, g = 9.81 * mv, L0 = this.legs, last = nl - 2;
    const heave = soft(this.lift.go(0, dt, g * (load / mean - 1) * mix(0.9, 0.85, this.run)), 0.10 * ell), rock = soft(this.rock.go(0, dt, -g * (pitchF / mean) * mix(1.6, 2.6, lope)), 0.18), tip = soft(this.tip.go(0, dt, g * (rollF / mean) * mix(0.55, 0.35, this.run)), 0.10);
    const flex = this.flex.go(two ? clamp((load / mean - 1) * 0.05 * mv, -0.10, 0.10) : clamp((hind - fore) * mix(0.10, 0.42, this.run), -0.30, 0.30), dt);
    // two legs: nothing holds the body up sideways except standing over a foot, so its weight travels to whichever foot carries it
    let shift = 0, bank = 0; if (two) {
      const lat = (i: number) => (L0[i].foot.x - this.pos.x) * side.x + (L0[i].foot.z - this.pos.z) * side.z, w0 = L0[0].load, w1 = L0[1].load, ask = Math.sin(t * 0.55) + 0.35 * Math.sin(t * 0.23 + 1); this.stance = damp(this.stance, clamp(ask * 2.2, -1, 1), 2.2, dt); // standing: rest on one leg, then the other
      const idleTo = mix(lat(1), lat(0), 0.5 + 0.36 * this.stance), walkTo = w0 + w1 > 0.05 ? ((lat(0) * w0 + lat(1) * w1) / (w0 + w1)) * mix(0.75, 0.45, this.run) : 0; this.over2.w = mix(5, 13, mv);
      bank = clamp((real * this.yawRate) / 9.81, -0.38, 0.38) * 0.8; shift = soft(this.over2.go(mix(idleTo, walkTo, mv), dt), 0.22 * ell); } c2 = this.cyc * Math.PI * 2; sway = clamp(-tip * 8, -1, 1);
    const at = (z: number) => height(this.pos.x + fwd.x * z, this.pos.z + fwd.z * z), fz = two ? 0.25 : J[an.limbs[0].bone][2], hz = two ? -0.25 : J[an.limbs[last].bone][2], gF = at(fz), gH = at(hz); this.crouch = damp(this.crouch, ell * (0.03 * mv + 0.055 * this.run) + 0.014 * tired, 6, dt);
    const lead = this.lead.go(clamp((goalV - this.speed) / vN, -1.2, 1.2), dt); // leans into a start, sits back into a stop
    this.bodyY = damp(this.bodyY, (gF + gH) / 2, 14, dt); this.pitch = damp(this.pitch, -Math.atan2(gF - gH, fz - hz) * (two ? 0.35 : 0.85), 9, dt); this.bend = damp(this.bend, clamp(this.yawRate * 0.16, -0.42, 0.42), 5, dt); this.roll = damp(this.roll, two ? -bank : -this.yawRate * fr * 0.10, 5, dt); const slide = two ? shift + Math.tan(-this.roll) * J[1][1] * 0.75 : 0, tilt2 = two ? -shift / ell * 0.42 : tip; // leaning into a turn tips the whole creature about its feet
    let sink = 0; this.legs.forEach((l, i) => { const soon = l.swing ? smooth(0.5, 1, l.t) : 1; if (!soon) return; const o = an.limbs[i].bone, H0 = J[o], hx = this.pos.x + (H0[0] + slide) * fwd.z + H0[2] * fwd.x, hz2 = this.pos.z - (H0[0] + slide) * fwd.x + H0[2] * fwd.z, full = this.span(o) * 0.965, d = Math.min(full * 0.95, Math.hypot(l.foot.x - hx, l.foot.z - hz2)); sink = Math.max(sink, soon * (this.bodyY + H0[1] - this.crouch + heave - H0[2] * Math.sin(this.pitch + rock) - (l.foot.y + PAW_Y) - Math.sqrt(full * full - d * d))); });
    this.need = Math.max(Math.min(sink, 0.3 * ell), damp(this.need, 0, 7, dt)); this.sink = this.drop.go(this.need, dt); // the trunk never rises beyond what the planted legs can reach
    const idle = Math.sin(t * 0.7) * 0.006 * (1 - mv); body = rot(Y, this.yaw).multiply(rot(X, this.pitch + rock + lead * (two ? 0.17 : 0.06) + (two ? this.run * 0.20 + mv * 0.04 : 0))).multiply(rot(Z, this.roll + tilt2));
    const off = v3(J[1]).applyQuaternion(rot(Y, this.yaw)); wp[1].set(this.pos.x + off.x, this.bodyY + J[1][1] - this.crouch - this.sink + heave - Math.abs(lead) * 0.02 * ell + inh * 0.004, this.pos.z + off.z).addScaledVector(side, two ? slide : -tip * 0.28 * ell + idle).addScaledVector(fwd, two ? lead * 0.05 * ell : 0); wq[1].copy(body);
    // hips and shoulders: the side whose leg reaches forward goes with it, and the loaded side is carried higher
    const hy = (L0[last].fa - L0[last + 1].fa) * mix(0.30, 0.16, lope), uneven = L0[last].load - L0[last + 1].load, lop = two ? this.lop.go(uneven, dt) : uneven, hr = lop * (two ? 0.07 : 0.045) * (two ? mix(1.2, 1, mv) : mv), sy = (L0[0].fa - L0[1].fa) * (two ? -0.42 : mix(0.20, 0.10, lope)), // on two legs the chest turns against the hips
       sr = two ? -0.06 * lop * mv : (L0[0].load - L0[1].load) * 0.035 * mv; if (two) sway = clamp((L0[0].fa - L0[1].fa) * 2.2, -1.5, 1.5);
    kid(0, rot(Y, -this.bend * 0.55 - hy).multiply(rot(X, -flex * 1.15)).multiply(rot(Z, hr))); kid(2, rot(Y, this.bend * 0.4 - sy * 0.4).multiply(rot(X, flex * 0.5))); kid(3, rot(Y, this.bend * 0.45 - sy * 0.6).multiply(rot(X, flex * 0.6)).multiply(rot(Z, sr)));
    }
    const vy = (wp[3].y - this.lastY) / Math.max(dt, 1e-3), ay = clamp((vy - this.lastVY) / Math.max(dt, 1e-3), -30, 30), G2 = this.jig; this.lastY = wp[3].y; this.lastVY = vy; G2.v += (-ay * 0.55 * mix(0.35, 1.3, p.body) - G2.y * 260 - G2.v * 13) * dt; G2.y = clamp(G2.y + G2.v * dt, -0.05, 0.05); U.jig.value = G2.y; // soft belly lags the bones
    const lag = soft(this.neck.go(0, dt, ay * (snake ? 0 : 1.1)), 0.16); // the head is heavy: it drops as the chest rises, then catches up
    // --- head: looks around, steadies itself, droops when tired
    const L = this.look; L.t -= dt; if (L.t < 0) { L.t = 1.2 + Math.random() * 3; const k = mv > 0.3 ? 0.35 : 1; L.ty = (Math.random() * 2 - 1) * 0.75 * k; L.tp = (Math.random() - 0.6) * 0.30 * k; }
    let ly = L.ty + this.bend * 0.9, lpitch = L.tp; if (this.lookAt) { const d = this.lookAt.clone().sub(wp[6]); let a = Math.atan2(d.x, d.z) - this.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); ly = clamp(a, -0.95, 0.95); lpitch = clamp(-Math.atan2(d.y, Math.hypot(d.x, d.z)), -0.4, 0.4); }
    L.vy += ((ly - L.y) * 64 - L.vy * 16) * dt; L.y += L.vy * dt; L.vp += ((lpitch - L.p) * 64 - L.vp * 16) * dt; L.p += L.vp * dt; // eases into a glance as well as out of it
    const droop = (tired * 0.30 * (1 - 0.4 * mv) + this.run * 0.24) * (an.kind === 'quad' ? 1 : 0.4) + (inh - 0.5) * 0.05 * this.effort + lag, hold = nl === 2 ? this.run * 0.12 + this.lead.x * 0.05 : 0, nod = snake ? 0 : Math.sin(c2 * 2 + 1) * 0.016 * mv, flex = this.flex.x;
    if (snake) lpitch *= 0.6;
    kid(4, rot(Y, L.y * 0.22).multiply(rot(X, droop * 0.75 - flex * 0.6 - hold))); kid(5, rot(Y, L.y * 0.30).multiply(rot(X, droop * 0.6 - nod + L.p * 0.3 - hold)));
    kid(6, new QT()); wq[6].copy(wq[5]).slerp(rot(Y, this.yaw + L.y).multiply(rot(X, L.p + 0.05 + tired * 0.12 + lag * 0.5)).multiply(rot(Z, Math.sin(t * 0.43) * 0.05 * (1 - mv))), 0.85);
    const pant = smooth(0.35, 0.85, this.effort), jaw = JAW_OPEN * (0.03 + pant * (0.62 + 0.30 * inh)); kid(7, rot(X, jaw - JAW_OPEN));
    // --- tail: a chain of sprung links, heavier and slower toward the tip, so moves travel down it and carry on after a stop
    if (!snake) for (let i = 0; i < an.tails; i++) { const b = B.tail + i, a = i ? b - 1 : 0; wp[b].copy(v3(J[b]).sub(v3(J[a])).applyQuaternion(wq[a]).add(wp[a]));
      const stiff = an.kind === 'hex', r = i < 5 ? v3(J[b + 1]).sub(v3(J[b])).normalize() : new V(0, 0.12, -1).normalize(), sw = Math.sin(t * mix(1.5, 4.0, mv) - i * 0.75) * mix(0.10, 0.07, mv) * (stiff ? 0.25 : 1) + sway * 0.05, want = r.clone().applyQuaternion(rot(Y, sw).multiply(rot(X, -0.08 * this.run + 0.05 * tired))).applyQuaternion(i ? wq[a] : wq[0]);
      const d = this.tailDir[i], v = this.tailVel[i], w = mix(stiff ? 24 : 19, stiff ? 17 : 10, i / 5), low = height(wp[b].x, wp[b].z) + 0.12 - wp[b].y; if (low > -0.1) want.y = Math.max(want.y, low * 1.5), want.normalize(); v.addScaledVector(want.sub(d), w * w * dt).multiplyScalar(Math.exp(-2 * 0.5 * w * dt)); d.addScaledVector(v, dt).normalize(); wq[b].copy(body).multiply(new QT().setFromUnitVectors(r, d.clone().applyQuaternion(body.clone().invert()))); }
    // --- limbs: the paw is where the foot is pinned; solve back up to the hip
    this.legs.forEach((l, i) => {
      const spec = an.limbs[i], o = spec.bone, a = spec.root, hip = v3(J[o]).sub(v3(J[a])).applyQuaternion(wq[a]).add(wp[a]); hip.addScaledVector(fwd, clamp(l.fa, -0.6, 0.6) * ell * (i < 2 && nl > 2 ? 0.075 : 0.03)); hip.y += (l.load - 0.4) * 0.018 * ell * mv; // shoulder blade slides and rises under load
      const e = 0.12, gx = (height(l.foot.x + e, l.foot.z) - height(l.foot.x - e, l.foot.z)) / (2 * e), gz = (height(l.foot.x, l.foot.z + e) - height(l.foot.x, l.foot.z - e)) / (2 * e), up = new V(-gx, 1, -gz).normalize(), tilt = new QT().setFromUnitVectors(Y, up);
      const pq = tilt.clone().multiply(rot(Y, this.yaw + wring(l.yaw - this.yaw))).multiply(rot(X, l.roll)), paw = l.foot.clone().addScaledVector(up, PAW_Y + Math.max(0, l.roll) * 0.055); // roll lifts the heel over the toes
      const rest0 = this.stand[i].foot, rest = v3(this.stand[i].shin), lf = v3(J[o + 3]).distanceTo(v3(J[o + 2])), l1 = v3(J[o + 1]).distanceTo(v3(J[o])), l2 = v3(J[o + 2]).distanceTo(v3(J[o + 1])); const span = paw.clone().sub(hip), full = (l1 + l2 + lf) * 0.985, sl = span.length(); l.far = !l.swing && (sl > full || Math.abs(l.fa) * ell > this.stepMax * 0.62 || Math.abs(l.yaw - this.yaw) > 0.8); l.lost = !l.swing && (sl > full * 1.06 || Math.abs(l.yaw - this.yaw) > 1.0 || ((l.foot.x - this.pos.x) * side.x + (l.foot.z - this.pos.z) * side.z) * spec.side < Math.abs(rest0[0]) * (nl === 2 ? -0.3 : 0.3)); // out of reach, wrung, or crossed under the body if (sl > full) paw.copy(hip).addScaledVector(span, full / sl); // out of reach: the toe leaves the ground instead of the leg stretching
      const yq = rot(Y, this.yaw + soft((l.yaw - this.yaw) * 0.5, 0.55)), air = l.swing ? Math.sin(Math.PI * l.t) : 0, lean = (clamp(-l.fa * 0.75, -0.5, 0.8) + l.roll * 0.8) * spec.lean + spec.fold * air * mix(0.7, 1.15, this.run);
      const dir = rest.clone().normalize().applyAxisAngle(X, lean).applyQuaternion(yq), hock = new V(), toHip = hip.clone().sub(paw).normalize(), reach = (l1 + l2) * 0.985;
      // the lower leg swings in the hinge plane between "knee as straight as it goes" and "knee folded shut", so it can never flip to another solution
      const hinge = v3(spec.hinge).applyQuaternion(yq), sp = Math.max(0.02, hip.distanceTo(paw)), ang = (d: number) => Math.acos(clamp((sp * sp + lf * lf - d * d) / (2 * sp * lf), -1, 1)), th = Math.atan2(toHip.clone().cross(dir).dot(hinge), toHip.dot(dir)) * spec.hock, far = ang(reach); l.bend = damp(l.bend, clamp(wrap(th - 0.7) + 0.7, Math.min(1.5, ang(Math.max((l1 + l2) * 0.66, Math.abs(l1 - l2) * 1.1))), 2.2), l.swing ? 26 : 45, dt); const th1 = Math.min(l.bend, far);
      hinge.addScaledVector(toHip, -hinge.dot(toHip)); const sure = hinge.length(); this.steady(l.hinge, hinge.normalize(), sure, dt); hinge.addScaledVector(toHip, -hinge.dot(toHip)).normalize(); hock.copy(toHip).applyAxisAngle(hinge, th1 * spec.hock).multiplyScalar(lf).add(paw);
      const D = hock.clone().sub(hip), dist = clamp(D.length(), Math.abs(l1 - l2) + 0.005, reach); D.normalize(); const x = dist / (l1 + l2), ease = x < 0.88 ? 1 : x / (0.88 + 0.12 * (1 - Math.exp(-(x - 0.88) / 0.12))), m1 = l1 * ease, m2 = l2 * ease; // the last few percent of reach is soft (3% longer), so a knee eases straight instead of snapping
      const ca = clamp((m1 * m1 + dist * dist - m2 * m2) / (2 * m1 * dist), -1, 1), h1 = Math.sqrt(1 - ca * ca) * m1, knee = new V(), pole = new V(), base = v3(spec.hinge).applyQuaternion(body).cross(D), sureK = base.length(), outw = side.clone().multiplyScalar(spec.side);
      base.normalize(); const bendOut = (w: number) => { pole.copy(base).addScaledVector(outw, w); pole.addScaledVector(D, -pole.dot(D)).normalize(); knee.copy(hip).addScaledVector(D, ca * m1).addScaledVector(pole, h1); };
      let w = 0; for (let k = 0; k < 3; k++) { bendOut(w); const m = knee.clone().lerp(hock, 0.35), th = knee.clone().lerp(hip, 0.3), r1 = spec.radii[1]; let deep = Math.max(0, r1 * 0.9 - this.trunkGap(knee), r1 * 0.75 - this.trunkGap(m)); for (let q = i - 2; q >= 0; q -= 2) deep = Math.max(deep, r1 * 1.15 - this.limbGap(q, knee), r1 * 1.3 - this.limbGap(q, th), r1 * 0.95 - this.limbGap(q, m)); if (deep < 0.004) break; w = Math.min(1.6, w + (deep / Math.max(0.05, h1)) * 1.3); } l.tilt = damp(l.tilt, w, w > l.tilt ? 40 : 10, dt); bendOut(l.tilt); this.steady(l.pole, pole, sureK, dt); pole.addScaledVector(D, -pole.dot(D)).normalize(); knee.copy(hip).addScaledVector(D, ca * m1).addScaledVector(pole, h1); // the knee swings out round the belly instead of through it
      const bp = v3(spec.bindPole), axis = D.clone().cross(pole).normalize(); this.seg(o, hip, knee, bp, axis); this.seg(o + 1, knee, hock, bp, axis); this.seg(o + 2, hock, paw, bp, axis); wp[o + 3].copy(paw); wq[o + 3].copy(pq);
      [a, o, o + 1, o + 2].forEach((q, k) => { wp[o + 4 + k].copy(wp[o + k]); wq[o + 4 + k].copy(wq[q]).slerp(wq[o + k], 0.5); }); // helper bones turn half way, so joints keep their thickness
    });
    const one = new V(1, 1, 1); for (let i = 0; i < B.count; i++) this.bones[i].matrix.compose(wp[i], wq[i], one);
    // back spikes and tail fan ride on the skin: moved by the same bones and weights as the point they grow from
    const inv = this.mesh.skeleton.boneInverses, m4 = new THREE.Matrix4(); for (const k of this.riders) { const e = k.o.matrix.elements.fill(0); k.b.forEach((b, s) => { if (k.w[s]) m4.multiplyMatrices(this.bones[b].matrix, inv[b]).elements.forEach((v, c) => (e[c] += v * k.w[s])); }); k.o.matrix.multiply(k.rest); k.o.matrixWorldNeedsUpdate = true; }
    U.heartP.value.copy(v3(an.heart.p).sub(v3(an.joints[3])).applyQuaternion(wq[3]).add(wp[3]));
    // --- face
    const bl = this.blink; bl.t -= this.stare ? 0 : dt; if (bl.t < 0) { bl.t = Math.random() < 0.2 ? 0.28 : 2 + Math.random() * 3.5; bl.v = 1; } bl.v = Math.max(0, bl.v - dt * 5.5); const shut = Math.sin(Math.PI * Math.min(1, bl.v)), at = this.at!;
    const acc = (this.speed - this.lastSpeed) / Math.max(dt, 1e-3); this.lastSpeed = this.speed;
    for (let i = 0; i < 2; i++) {
      const open = mix(0.90 - tired * 0.36 + this.run * 0.05, 0.0, shut); at.up[i].rotation.x = -open; at.dn[i].rotation.x = mix(0.80 - tired * 0.15, 0.03, shut); at.balls[i].rotation.set(clamp((L.tp - L.p) * 0.8, -0.2, 0.2) + 0.02, clamp((ly - L.y) * 0.6, -0.3, 0.3) + (i ? 0.17 : -0.17), 0);
      const s = i ? -1 : 1, tw = Math.exp(-(((t * 0.6 + i * 1.7) % 4.1) * 6)) * 0.35, want = -this.run * 0.75 - tired * 0.35 - mv * 0.12 + tw - acc * 0.02; this.earV[i] += ((want - this.earA[i]) * 90 - this.earV[i] * 9) * dt; this.earA[i] += this.earV[i] * dt; const q0 = at.ears[i].userData.q as THREE.Quaternion | undefined; if (q0) at.ears[i].quaternion.copy(rot(X, clamp(this.earA[i], -1.1, 0.5))).multiply(rot(Z, -s * tired * 0.35)).multiply(q0).multiply(rot(Z, nod * 1.5));
    }
  }
  /** distance from a point to the trunk volumes as posed right now */
  private trunkGap(p: THREE.Vector3) { let d = 9; for (const q of this.an.prims) { if (q.bone > 3 && q.bone !== B.tail) continue; const l = p.clone().sub(this.wp[q.bone]).applyQuaternion(this.wq[q.bone].clone().invert()), j = this.J[q.bone], x = l.x + j[0], y = l.y + j[1], z = l.z + j[2];
      if (q.t) { const X1 = x - q.a[0], Y1 = y - q.a[1], Z1 = z - q.a[2], k0 = Math.hypot(X1 / q.b[0], Y1 / q.b[1], Z1 / q.b[2]), k1 = Math.hypot(X1 / q.b[0] ** 2, Y1 / q.b[1] ** 2, Z1 / q.b[2] ** 2); d = Math.min(d, k1 < 1e-6 ? -q.rb : (k0 * (k0 - 1)) / k1); }
      else { const w = q.wx, bx = (q.b[0] - q.a[0]) / w, by = q.b[1] - q.a[1], bz = q.b[2] - q.a[2], X1 = (x - q.a[0]) / w, Y1 = y - q.a[1], Z1 = z - q.a[2], h = clamp((X1 * bx + Y1 * by + Z1 * bz) / (bx * bx + by * by + bz * bz), 0, 1); d = Math.min(d, Math.hypot(X1 - bx * h, Y1 - by * h, Z1 - bz * h) - mix(q.ra, q.rb, h)); } } return d; }
  /** distance from a point to a limb that is already posed this frame */
  private limbGap(l: number, p: THREE.Vector3) { const s = this.an.limbs[l], w = this.wp, o = s.bone, R = [s.radii[1] * 1.15, s.radii[1], s.radii[2], s.radii[2]]; let d = 9; for (let k = 0; k < 3; k++) { const a = w[o + k], b = w[o + k + 1], x = b.clone().sub(a), h = clamp(p.clone().sub(a).dot(x) / x.lengthSq(), k ? 0 : 0.5, 1); d = Math.min(d, a.clone().addScaledVector(x, h).distanceTo(p) - mix(R[k], R[k + 1], h)); } return d; }
  /** no legs: the front lays a winding track on the ground and every part of the body passes along that same track */
  private slither(dt: number, vel: THREE.Vector3, real: number, fwd: THREE.Vector3, side: THREE.Vector3, mv: number, inh: number) {
    const an = this.an, J = this.J, T = this.trail, wp = this.wp, wq = this.wq, R = an.bellyR, ds = real * dt, wave = 5.2 / (0.55 + 0.45 * an.length / 2.4), amp = Math.min(mix(0.15, 0.11, this.run) * (0.7 + 0.3 * an.length / 2.4), 0.42 / (R * wave * wave)) * (1 - 0.75 * smooth(0.3, 1.6, Math.abs(this.yawRate))); // never coils tighter than its own thickness allows
    this.laid += ds * wave; /* phase, not distance: a new body length must not re-scale the whole journey */ this.amp += (amp - this.amp) * (1 - Math.exp(-ds * 3)); const w = this.amp * Math.sin(this.laid), tip = { x: this.pos.x + side.x * w, z: this.pos.z + side.z * w, s: 0 }, end = T[T.length - 1], prev = T[T.length - 2];
    if (prev && Math.hypot(end.x - prev.x, end.z - prev.z) < 0.015) T[T.length - 1] = tip; else T.push(tip); if (T.length > 1400) T.splice(0, 400); this.arc(T.length - 2);
    const total = T[T.length - 1].s; let k = T.length - 1; const at = (s: number, out: THREE.Vector3) => { while (k > 1 && T[k - 1].s > s) k--; const a = T[k - 1], b = T[k], u = clamp((s - a.s) / Math.max(1e-6, b.s - a.s), 0, 1); return out.set(mix(a.x, b.x, u), 0, mix(a.z, b.z, u)); };
    // front to back: joints are spaced along the track, never searched for across it (a search leaps when the track loops); links are held to length below
    const chain = [4, 3, 2, 1, 0, ...Array.from({ length: an.tails }, (_, i) => B.tail + i)], q = new V(); let s = total; this.raise = damp(this.raise, mix(1, 0.45, mv), 3, dt);
    const lift = [0.20, 0.10, 0.025, 0, 0].map(v => v * this.raise * (0.7 + 0.3 * an.length / 2.4)); const node: THREE.Vector3[] = [];
    chain.forEach((b, i) => { const len = i ? v3(J[b]).distanceTo(v3(J[chain[i - 1]])) : 0; s -= len; at(s, q); const c = q.clone(); node.push(c); });
    chain.forEach((b, i) => { let near = 9; for (let m = i + 4; m < node.length; m++) near = Math.min(near, Math.hypot(node[i].x - node[m].x, node[i].z - node[m].z)); this.over[b] = damp(this.over[b], 2.15 * R * smooth(3.4 * R, 1.7 * R, near), 10, dt); // climbs over its own coils
      node[i].y = height(node[i].x, node[i].z) + J[b][1] * 0.93 + (lift[i] ?? 0) + this.over[b] + (i < 4 ? inh * 0.004 : 0); if (i) { const len = v3(J[b]).distanceTo(v3(J[chain[i - 1]])), d = node[i].clone().sub(node[i - 1]); node[i].copy(node[i - 1]).addScaledVector(d, len / (d.length() || 1)); } }); // links keep their length over bumps
    let ref = rot(Y, this.yaw); chain.forEach((b, i) => { const last = chain.length - 1, f = b >= B.tail ? (i < last ? i : i - 1) : i - 1, g = b >= B.tail ? (i < last ? i + 1 : i) : b === 0 ? i + 1 : i; // each bone turns with the stretch of body its skin covers: ahead of it in the trunk, behind it in the tail
      const toward = i ? node[f].clone().sub(node[g]) : node[0].clone().sub(node[1]).normalize().lerp(fwd.clone().setY(0.25), 0.6), r = i ? v3(J[chain[f]]).sub(v3(J[chain[g]])).normalize() : v3(J[5]).sub(v3(J[4])).normalize(), y = Math.atan2(toward.x, toward.z); toward.normalize(); ref = rot(Y, y);
      wp[b].copy(node[i]); wq[b].copy(ref).multiply(new QT().setFromUnitVectors(r, toward.clone().applyQuaternion(ref.clone().invert()))); }); return ref.copy(rot(Y, this.yaw));
  }
  /** walks along an edge or round a trunk instead of being shoved sideways by it (a shove kinks the track a legless body follows, and drags planted feet) */
  private skirt(x: number, z: number, r: number) {
    const hx = Math.sin(this.yaw), hz = Math.cos(this.yaw); const along = (ox: number, oz: number, near: number) => { // o points into the thing
      const into = x * ox + z * oz; if (near <= 0 || into <= 0) return; const s = (Math.abs(hx * oz - hz * ox) > 0.05 ? hx * oz - hz * ox : x * oz - z * ox) < 0 ? -1 : 1, tx = oz * s, tz = -ox * s, w = near * smooth(0, 0.3, into); x = mix(x, tx, w); z = mix(z, tz, w); const l = Math.hypot(x, z) || 1; x /= l; z /= l; };
    for (const o of this.obstacles) { const dx = o.x - this.pos.x, dz = o.z - this.pos.z, d = Math.hypot(dx, dz) || 1; along(dx / d, dz / d, smooth(1.5, 0.5, d - o.r - r)); }
    const rr = Math.hypot(this.pos.x, this.pos.z) || 1; along(this.pos.x / rr, this.pos.z / rr, smooth(PLAY - 1.6 - this.speed, PLAY - 0.7 - this.speed * 0.5, rr)); return [x, z];
  }
  feet() { return this.legs; }
  /** where the body presses on the grass */
  press() { return this.legs.length ? this.legs.map(l => [l.foot.x + Math.sin(l.yaw) * 0.05, l.foot.y, l.foot.z + Math.cos(l.yaw) * 0.05]) : [0, 9, 12, 15, 18, 21, 24, 27].map(b => { const p = this.wp[b]; return [p.x, height(p.x, p.z), p.z, 2.4]; /* a whole body flattens a wider swath than a paw */ }); }
}
