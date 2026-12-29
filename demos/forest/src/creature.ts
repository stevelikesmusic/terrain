import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { anatomy, B, PARENT, JAW_OPEN, type Anatomy, type Params, type V3 } from './anatomy';
import type { BodyMesh } from './mesher';
import { U, skinMaterial, earMaterial, eyeMaterial, hornMaterial, wetMaterial } from './skin';
import { height, PLAY, smooth } from './terrain';
import { Q } from './quality';

const V = THREE.Vector3, QT = THREE.Quaternion, X = new V(1, 0, 0), Y = new V(0, 1, 0), Z = new V(0, 0, 1);
const mix = (a: number, b: number, t: number) => a + (b - a) * t, frac = (x: number) => x - Math.floor(x), clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const rot = (ax: THREE.Vector3, a: number) => new QT().setFromAxisAngle(ax, a), v3 = (p: V3) => new V(p[0], p[1], p[2]);
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const CAP = 140000;
type Leg = { foot: THREE.Vector3; from: THREE.Vector3; yaw: number; yaw0: number; swing: boolean; t: number; dur: number; roll: number; far: boolean };

export class Creature {
  params: Params = { body: 0.45, legs: 0.45, heart: 0.45 };
  group = new THREE.Group(); mesh!: THREE.SkinnedMesh; bones: THREE.Bone[] = []; an: Anatomy = anatomy(this.params); private goal = this.an; J: V3[] = this.an.joints.map(j => [...j] as V3); private ell = this.an.legLen; private hop = { y: 0, v: 0 }; private jig = { y: 0, v: 0 }; private lastY = 0; private lastVY = 0;
  obstacles: { x: number; z: number; r: number }[] = [];
  pos = new V(0, 0, 0); yaw = 0.5; speed = 0; yawRate = 0; stamina = 1; spent = false; bpm = 60; meshMs = 0; tris = 0; beat = 0; gait = 'idle';
  private worker = new Worker(new URL('./mesher.ts', import.meta.url), { type: 'module' });
  private busy = false; private queued: number | null = null; private pending: BodyMesh | null = null; private ready!: () => void; first = new Promise<void>(r => (this.ready = r));
  private legs: Leg[] = []; private cyc = 0; private hb = 0; private br = 0; private effort = 0; private bodyY = 0; private pitch = 0; private roll = 0; private bend = 0; private run = 0;
  private wq = Array.from({ length: B.count }, () => new QT()); private wp = Array.from({ length: B.count }, () => new V());
  private tailDir = Array.from({ length: 6 }, () => new V(0, 0, -1)); private look = { y: 0, p: 0, ty: 0, tp: 0, t: 0 }; private blink = { t: 2, v: 0 }; private earV = [0, 0]; private earA = [0, 0]; private time = 0; private lastSpeed = 0;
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
    this.attach(skin, tex); for (let l = 0; l < 4; l++) this.legs.push({ foot: new V(), from: new V(), yaw: this.yaw, yaw0: this.yaw, swing: false, t: 0, dur: 0.3, roll: 0, far: false });
    this.worker.onmessage = (e: MessageEvent<BodyMesh>) => { this.pending = e.data; this.busy = false; if (!this.tris) this.swap(e.data); // first body: nothing to wait for
      if (this.queued !== null) { const q = this.queued; this.queued = null; this.rebuild(q); } };
    this.worker.onerror = e => console.error('mesher', e.message);
    this.rebuild(Q.bodyQ); this.place(0, 0); return this.first;
  }
  place(x: number, z: number, yaw = this.yaw) { this.pos.set(x, 0, z); this.yaw = yaw; this.speed = 0; this.bodyY = height(x, z); this.legs.forEach((l, i) => { l.swing = false; l.yaw = yaw; this.neutral(i, l.foot); }); }
  /** the skeleton follows the sliders every frame; the skin catches up when its rebuild lands */
  private ease(dt: number) { const k = 1 - Math.exp(-dt * 13); this.J.forEach((j, i) => { for (let c = 0; c < 3; c++) j[c] += (this.goal.joints[i][c] - j[c]) * k; }); this.ell += (this.goal.legLen - this.ell) * k; }
  rebuild(q: number) { this.goal = anatomy(this.params); if (this.busy) { this.queued = q; return; } this.busy = true; this.worker.postMessage({ p: { ...this.params }, q, id: 0 }); }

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
    this.an.claws.forEach(c => { const o = M(P.claw, claw); a.claws.push(o); this.bones[c.bone].add(o); });
    this.an.nubs.forEach(() => { const o = M(P.horn, horn); a.nubs.push(o); this.bones[0].add(o); });
    for (let i = 0; i < 14; i++) { const u = M(P.tooth, tooth), l = M(P.tooth, tooth); u.castShadow = l.castShadow = false; a.tU.push(u); a.tL.push(l); H.add(u); this.bones[B.jaw].add(l); }
    a.fan.receiveShadow = false; this.bones[B.tail + 5].add(a.fan); a.tongue.castShadow = false; this.bones[B.jaw].add(a.tongue); this.at = a;
  }
  /** swap in a finished body: buffers, bind pose and attachments change in the same frame */
  private swap(m: BodyMesh) {
    this.pending = null; const g = this.mesh.geometry, an = (this.an = m.an), J = an.joints;
    if (m.n > CAP) { console.warn('body too dense', m.n); return; }
    for (const k of ['position', 'normal', 'tangent', 'canon', 'skinIndex', 'skinWeight', 'dataA', 'dataB'] as const) { const b = g.getAttribute(k) as THREE.BufferAttribute; (b.array as Float32Array).set(m[k] as Float32Array); b.clearUpdateRanges(); b.addUpdateRange(0, m[k].length); b.needsUpdate = true; }
    const ix = g.index!; (ix.array as Uint32Array).set(m.index); ix.clearUpdateRanges(); ix.addUpdateRange(0, m.index.length); ix.needsUpdate = true; g.setDrawRange(0, m.index.length); this.tris = m.index.length / 3; this.meshMs = m.ms;
    J.forEach((j, i) => this.mesh.skeleton.boneInverses[i].makeTranslation(-j[0], -j[1], -j[2]));
    const a = this.at!, set = (o: THREE.Object3D, bone: number, p: THREE.Vector3) => { if (o.parent !== this.bones[bone]) this.bones[bone].add(o); o.position.copy(p).sub(v3(J[bone])); }, basis = (z: THREE.Vector3, up: THREE.Vector3) => { const x = up.clone().cross(z).normalize(); return new QT().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z)); };
    an.eyes.forEach((e, i) => { set(a.eyes[i], B.head, v3(e.c)); a.eyes[i].quaternion.copy(basis(v3(e.dir).normalize(), Y)); a.eyes[i].scale.setScalar(e.r); });
    an.ears.forEach((e, i) => { set(a.ears[i], B.head, v3(e.p)); const up = new V(e.side * 0.80, 0.60, -0.42).normalize(), f = new V(e.side * 0.42, 0.05, 0.90); f.sub(up.clone().multiplyScalar(f.dot(up))).normalize(); const x = up.clone().cross(f); a.ears[i].userData.q = new QT().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, up, f)); a.ears[i].children[0].scale.set(e.size * e.side, e.size, e.size); });
    set(a.fan, B.tail + 5, v3(J[13]).add(new V(0, 0.012, -0.02))); a.fan.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V(0, 0.98, -0.2).normalize(), new V(0, 0.2, -0.98).normalize(), new V(-1, 0, 0))); a.fan.scale.set(0.34, 0.36, 0.20).multiplyScalar(mix(0.95, 1.2, this.params.body));
    an.claws.forEach((c, i) => { set(a.claws[i], c.bone, v3(c.p)); a.claws[i].quaternion.copy(basis(v3(c.dir), Y)).multiply(rot(X, -0.12)); a.claws[i].scale.set(c.size * 0.95, c.size, c.size); });
    m.nubs.forEach((n, i) => { const nn = v3(n.n as V3), d = nn.clone().add(new V(0, 0, -0.75)).normalize(); set(a.nubs[i], n.bone, v3(n.p as V3).addScaledVector(nn, -0.012)); a.nubs[i].quaternion.copy(basis(d, new V(0, 1, 0.3))); a.nubs[i].scale.set(n.size * 0.85, n.size, n.size); });
    const hs = an.hs, hg = v3(an.hinge), op = (x: number, y: number, z: number) => new V(x, y, z).applyAxisAngle(X, JAW_OPEN).multiplyScalar(hs).add(hg);
    for (let i = 0; i < 14; i++) { const u = (i / 13) * 2 - 1, th = u * 1.16, zz = 0.115 + 0.165 * Math.cos(th), xx = 0.058 * Math.sin(th) / Math.sin(1.35) * (1.1 - 0.15 * Math.cos(th)), sz = (0.021 + 0.007 * Math.abs(Math.sin(i * 2.3))) * hs;
      set(a.tU[i], B.head, new V(xx, -0.046, zz + 0.012).multiplyScalar(hs).add(hg)); a.tU[i].quaternion.copy(rot(X, Math.PI / 2)); a.tU[i].scale.setScalar(sz);
      set(a.tL[i], B.jaw, op(xx * 0.92, -0.066, zz)); a.tL[i].quaternion.copy(rot(X, -Math.PI / 2 + JAW_OPEN)); a.tL[i].scale.setScalar(sz * 0.9); }
    set(a.tongue, B.jaw, op(0, -0.086, 0.085)); a.tongue.quaternion.copy(rot(X, JAW_OPEN)); a.tongue.scale.setScalar(0.165 * hs);
    U.heartR.value = an.heart.r; U.heart.value = this.params.heart; U.chestR.value = an.chestR; this.ready();
  }

  private neutral(l: number, out: THREE.Vector3, yaw = this.yaw) { const p = this.J[B.leg + l * 4 + 3], s = Math.sin(yaw), c = Math.cos(yaw); out.set(this.pos.x + p[0] * c + p[2] * s, 0, this.pos.z - p[0] * s + p[2] * c); out.y = height(out.x, out.z); return out; }
  private seg(b: number, from: THREE.Vector3, to: THREE.Vector3, ref: THREE.Quaternion) { const J = this.J, r = v3(J[b + 1]).sub(v3(J[b])).normalize(), d = to.clone().sub(from).normalize().applyQuaternion(ref.clone().invert()); this.wq[b].copy(ref).multiply(new QT().setFromUnitVectors(r, d)); this.wp[b].copy(from); }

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
    const target = mag * (running ? 1.62 * vN * mix(0.72, 1, Math.min(1, this.stamina * 3)) : (this.spent ? 0.30 : 0.43) * vN); let dy = 0;
    if (mag > 0.05) { dy = Math.atan2(move.x, move.y) - this.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); }
    const maxTurn = mix(3.0, 2.0, this.run) * mix(1.15, 0.85, p.legs); this.yawRate = damp(this.yawRate, mag > 0.05 ? clamp(dy * 4, -maxTurn, maxTurn) : 0, 7, dt); this.yaw += this.yawRate * dt;
    this.speed = damp(this.speed, target * clamp(Math.cos(dy) * 1.15 + 0.1, 0.12, 1), target > this.speed ? 2.6 : 4.2, dt); if (this.speed < 0.02 && !mag) this.speed = 0;
    const fwd = new V(Math.sin(this.yaw), 0, Math.cos(this.yaw)), old = this.pos.clone(); this.pos.addScaledVector(fwd, this.speed * dt);
    for (const o of this.obstacles) for (const off of [0.45, -0.25]) { const dx = this.pos.x + fwd.x * off - o.x, dz = this.pos.z + fwd.z * off - o.z, d = Math.hypot(dx, dz), R = o.r + an.chestR + 0.12; if (d < R && d > 1e-3) { this.pos.x += (dx / d) * (R - d); this.pos.z += (dz / d) * (R - d); } }
    const rr = Math.hypot(this.pos.x, this.pos.z); if (rr > PLAY) { this.pos.x *= PLAY / rr; this.pos.z *= PLAY / rr; } const vel = this.pos.clone().sub(old).divideScalar(Math.max(dt, 1e-4)); vel.y = 0; const real = vel.length();
    const fr = real / vN; this.run = damp(this.run, smooth(0.62, 1.15, fr), 5, dt); const lope = this.run * smooth(0.25, 0.5, p.legs);
    this.gait = real < 0.05 ? 'idle' : this.run < 0.4 ? 'walk' : lope > 0.5 ? 'lope' : 'trot';
    const stride = Math.max(0.25 * ell, 2.15 * ell * Math.pow(Math.max(fr, 0.02), 0.68)), freq = Math.max(real / stride, Math.abs(this.yawRate) > 0.4 ? 1.0 : 0), duty = Math.min(mix(0.66, 0.38, this.run), (0.86 * ell) / stride), moving = freq > 0.12; this.cyc += freq * dt;
    // --- feet: planted feet are pinned in world space, swinging feet aim for where the hip will be
    const W = [0.25, 0.75, 0, 0.5], T = [0.5, 0, 0, 0.5], G = [0.44, 0.56, 0, 0.13], n = new V();
    this.legs.forEach((l, i) => {
      const off = mix(W[i], mix(T[i], G[i], lope), this.run), lp = frac(this.cyc + off); this.neutral(i, n); const err = Math.hypot(n.x - l.foot.x, n.z - l.foot.z);
      if (!l.swing) {
        const o = this.legs[i ^ 1], late = l.far || err > Math.max(0.10 * ell + 0.05, stride * duty * 0.72);
        if (moving ? (lp >= duty && lp < duty + (1 - duty) * 0.6) || late : (err > 0.045 * ell + 0.015 || Math.abs(Math.atan2(Math.sin(this.yaw - l.yaw), Math.cos(this.yaw - l.yaw))) > 0.25) && !o.swing && !this.legs[3 - i].swing) { l.swing = true; l.far = false; l.t = 0; l.from.copy(l.foot); l.yaw0 = l.yaw; l.dur = moving ? clamp((1 - duty) / freq, 0.10, 0.6) : 0.30; }
        l.roll = moving ? clamp(-((l.foot.x - n.x) * fwd.x + (l.foot.z - n.z) * fwd.z) / (stride * duty * 0.5 + 0.01), 0, 1.3) ** 3 * 0.55 : damp(l.roll, 0, 8, dt);
      }
      if (l.swing) {
        l.t = Math.min(1, l.t + dt / l.dur); const left = l.dur * (1 - l.t), ahead = left + (moving ? duty / freq / 2 : 0), ty = this.yaw + this.yawRate * Math.min(ahead, 0.35); this.neutral(i, n, ty); n.addScaledVector(vel, ahead);
        const s = smooth(0, 1, l.t); l.foot.x = mix(l.from.x, n.x, s); l.foot.z = mix(l.from.z, n.z, s); const lift = ell * mix(0.13, 0.24, this.run) * (moving ? 1 : 0.55); l.foot.y = mix(l.from.y, height(n.x, n.z), s) + lift * Math.sin(Math.PI * Math.pow(l.t, 0.85)); l.foot.y = Math.max(l.foot.y, height(l.foot.x, l.foot.z));
        let d = ty - l.yaw0; d = Math.atan2(Math.sin(d), Math.cos(d)); l.yaw = l.yaw0 + d * s; l.roll = mix(0.5, -0.22, l.t) * Math.sin(Math.PI * Math.min(1, l.t + 0.15)) * 1.3;
        if (l.t >= 1) { l.swing = false; this.hop.v -= vN * mix(0.035, 0.115, this.run); l.foot.y = height(l.foot.x, l.foot.z); l.roll = 0; }
      }
    });
    // --- trunk
    const fz = J[3][2], hz = J[0][2], gF = height(this.pos.x + fwd.x * fz, this.pos.z + fwd.z * fz), gH = height(this.pos.x + fwd.x * hz, this.pos.z + fwd.z * hz), c2 = this.cyc * Math.PI * 2, mv = smooth(0.02, 0.25, fr);
    const bob = ell * (0.014 * mv * (1 - this.run) * Math.cos(c2 * 2 + 0.6) + this.run * mix(0.035 * Math.cos(c2 * 2 + 0.9), 0.060 * Math.sin(c2 - 0.5), lope)) - ell * (0.035 * mv + 0.065 * this.run) - 0.012 * tired;
    const H = this.hop; H.v += (-H.y * 210 - H.v * 17) * dt; H.y = clamp(H.y + H.v * dt, -0.09 * ell, 0.05 * ell); // each landing compresses the legs
    this.bodyY = damp(this.bodyY, (gF + gH) / 2, 14, dt); this.pitch = damp(this.pitch, -Math.atan2(gF - gH, fz - hz) * 0.85, 9, dt); this.bend = damp(this.bend, clamp(this.yawRate * 0.16, -0.42, 0.42), 5, dt); this.roll = damp(this.roll, -this.yawRate * fr * 0.10, 5, dt);
    const sway = Math.sin(c2) * mv * (1 - this.run), flex = lope * 0.17 * Math.sin(c2 + 0.5), idle = Math.sin(t * 0.7) * 0.006 * (1 - mv);
    const wq = this.wq, wp = this.wp, body = rot(Y, this.yaw).multiply(rot(X, this.pitch + lope * 0.07 * Math.sin(c2 + 1.4))).multiply(rot(Z, this.roll + sway * 0.028));
    const off = v3(J[1]).applyQuaternion(rot(Y, this.yaw)); wp[1].set(this.pos.x + off.x, this.bodyY + J[1][1] + bob + H.y + inh * 0.004, this.pos.z + off.z).addScaledVector(new V(fwd.z, 0, -fwd.x), sway * 0.014 + idle); wq[1].copy(body);
    const vy = (wp[1].y - this.lastY) / Math.max(dt, 1e-3), ay = clamp((vy - this.lastVY) / Math.max(dt, 1e-3), -40, 40), G2 = this.jig; this.lastY = wp[1].y; this.lastVY = vy; G2.v += (-ay * 0.55 * mix(0.35, 1.3, p.body) - G2.y * 260 - G2.v * 13) * dt; G2.y = clamp(G2.y + G2.v * dt, -0.05, 0.05); U.jig.value = G2.y; // soft belly lags the bones
    const kid = (b: number, q: THREE.Quaternion) => { const a = PARENT[b]; wq[b].copy(wq[a]).multiply(q); wp[b].copy(v3(J[b]).sub(v3(J[a])).applyQuaternion(wq[a]).add(wp[a])); };
    kid(0, rot(Y, -this.bend * 0.55 + sway * 0.05).multiply(rot(X, -flex))); kid(2, rot(Y, this.bend * 0.4 - sway * 0.03).multiply(rot(X, flex * 0.5))); kid(3, rot(Y, this.bend * 0.45 - sway * 0.03).multiply(rot(X, flex * 0.7)));
    // --- head: looks around, steadies itself, droops when tired
    const L = this.look; L.t -= dt; if (L.t < 0) { L.t = 1.2 + Math.random() * 3; const k = mv > 0.3 ? 0.35 : 1; L.ty = (Math.random() * 2 - 1) * 0.75 * k; L.tp = (Math.random() - 0.6) * 0.30 * k; }
    let ly = L.ty + this.bend * 0.9, lpitch = L.tp; if (this.lookAt) { const d = this.lookAt.clone().sub(wp[6]); let a = Math.atan2(d.x, d.z) - this.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); ly = clamp(a, -0.95, 0.95); lpitch = clamp(-Math.atan2(d.y, Math.hypot(d.x, d.z)), -0.4, 0.4); }
    L.y = damp(L.y, ly, 5, dt); L.p = damp(L.p, lpitch, 5, dt); const droop = tired * 0.30 * (1 - 0.4 * mv) + this.run * 0.24 + (inh - 0.5) * 0.05 * this.effort, nod = Math.sin(c2 * 2 + 1) * 0.022 * mv;
    kid(4, rot(Y, L.y * 0.22).multiply(rot(X, droop * 0.75 - flex * 0.6))); kid(5, rot(Y, L.y * 0.30).multiply(rot(X, droop * 0.6 - nod + L.p * 0.3)));
    kid(6, new QT()); wq[6].copy(wq[5]).slerp(rot(Y, this.yaw + L.y).multiply(rot(X, L.p + 0.05 + tired * 0.12)).multiply(rot(Z, Math.sin(t * 0.43) * 0.05 * (1 - mv))), 0.85);
    const pant = smooth(0.35, 0.85, this.effort), jaw = JAW_OPEN * (0.03 + pant * (0.62 + 0.30 * inh)); kid(7, rot(X, jaw - JAW_OPEN));
    // --- tail: each joint chases its parent, so turns and stops travel down it
    for (let i = 0; i < 6; i++) { const b = B.tail + i, a = i ? b - 1 : 0, base = i ? wq[a] : wq[0]; wp[b].copy(v3(J[b]).sub(v3(J[a])).applyQuaternion(base).add(wp[a]));
      const r = i < 5 ? v3(J[b + 1]).sub(v3(J[b])).normalize() : new V(0, 0.12, -1).normalize(), sw = Math.sin(t * mix(1.5, 4.0, mv) - i * 0.75) * mix(0.10, 0.13, mv) + sway * 0.08, want = r.clone().applyQuaternion(rot(Y, sw).multiply(rot(X, -0.10 * this.run + 0.05 * tired))).applyQuaternion(i ? wq[a] : body);
      const d = this.tailDir[i]; d.lerp(want, 1 - Math.exp(-dt * mix(13, 6.5, i / 5))).normalize(); const low = height(wp[b].x, wp[b].z) + 0.12 - wp[b].y; if (low > -0.1) d.y = Math.max(d.y, low * 1.5), d.normalize(); wq[b].copy(body).multiply(new QT().setFromUnitVectors(r, d.clone().applyQuaternion(body.clone().invert()))); }
    // --- legs: paw is where the foot is pinned, solve back up to the hip
    this.legs.forEach((l, i) => {
      const o = B.leg + i * 4, a = i < 2 ? 3 : 0, hip = v3(J[o]).sub(v3(J[a])).applyQuaternion(wq[a]).add(wp[a]); this.neutral(i, n); const fa = ((l.foot.x - n.x) * fwd.x + (l.foot.z - n.z) * fwd.z) / ell; hip.addScaledVector(fwd, clamp(fa, -0.6, 0.6) * (i < 2 ? 0.075 : 0.035)); // shoulder blade slides
      const e = 0.12, gx = (height(l.foot.x + e, l.foot.z) - height(l.foot.x - e, l.foot.z)) / (2 * e), gz = (height(l.foot.x, l.foot.z + e) - height(l.foot.x, l.foot.z - e)) / (2 * e), up = new V(-gx, 1, -gz).normalize(), tilt = new QT().setFromUnitVectors(Y, up);
      const pq = tilt.clone().multiply(rot(Y, l.yaw)).multiply(rot(X, l.roll)), paw = l.foot.clone().addScaledVector(up, J[o + 3][1] + Math.max(0, l.roll) * 0.10 * 0.55); // roll lifts the heel over the toes
      const rest = v3(J[o + 2]).sub(v3(J[o + 3])), lf = rest.length(), l1 = v3(J[o + 1]).distanceTo(v3(J[o])), l2 = v3(J[o + 2]).distanceTo(v3(J[o + 1])); const span = paw.clone().sub(hip), full = (l1 + l2 + lf) * 0.985, sl = span.length(); l.far = !l.swing && sl > full; if (sl > full) paw.copy(hip).addScaledVector(span, full / sl); // out of reach: the toe leaves the ground instead of the leg stretching
      const yq = rot(Y, l.yaw), lean = clamp(-fa * 0.75, -0.5, 0.8) + l.roll * 0.8 + (l.swing ? (i < 2 ? 0.9 : 0.35) * Math.sin(Math.PI * l.t) : 0);
      const dir = rest.clone().normalize().applyAxisAngle(X, lean).applyQuaternion(yq), hock = new V(), toHip = hip.clone().sub(paw).normalize(), reach = (l1 + l2) * 0.997;
      for (let k = 0; k <= 10; k++) { hock.copy(dir).lerp(toHip, k / 10).normalize().multiplyScalar(lf).add(paw); if (hock.distanceTo(hip) <= reach) break; }
      const D = hock.clone().sub(hip), dist = clamp(D.length(), Math.abs(l1 - l2) + 0.005, reach); D.normalize(); const pole = fwd.clone().multiplyScalar(i < 2 ? -1 : 1); pole.addScaledVector(D, -pole.dot(D)).normalize();
      const ca = clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), -1, 1), knee = hip.clone().addScaledVector(D, ca * l1).addScaledVector(pole, Math.sqrt(1 - ca * ca) * l1);
      this.seg(o, hip, knee, body); this.seg(o + 1, knee, hock, body); this.seg(o + 2, hock, paw, body); wp[o + 3].copy(paw); wq[o + 3].copy(pq);
    });
    const one = new V(1, 1, 1); for (let i = 0; i < B.count; i++) this.bones[i].matrix.compose(wp[i], wq[i], one);
    U.heartP.value.copy(v3(an.heart.p).sub(v3(an.joints[3])).applyQuaternion(wq[3]).add(wp[3])); const RJ = REFJ; U.heartC.value.set(0, RJ[3][1] - 0.07, RJ[3][2] + 0.03);
    // --- face
    const bl = this.blink; bl.t -= this.stare ? 0 : dt; if (bl.t < 0) { bl.t = Math.random() < 0.2 ? 0.28 : 2 + Math.random() * 3.5; bl.v = 1; } bl.v = Math.max(0, bl.v - dt * 5.5); const shut = Math.sin(Math.PI * Math.min(1, bl.v)), at = this.at!;
    const acc = (this.speed - this.lastSpeed) / Math.max(dt, 1e-3); this.lastSpeed = this.speed;
    for (let i = 0; i < 2; i++) {
      const open = mix(0.90 - tired * 0.36 + this.run * 0.05, 0.0, shut); at.up[i].rotation.x = -open; at.dn[i].rotation.x = mix(0.80 - tired * 0.15, 0.03, shut); at.balls[i].rotation.set(clamp((L.tp - L.p) * 0.8, -0.2, 0.2) + 0.02, clamp((ly - L.y) * 0.6, -0.3, 0.3) + (i ? 0.17 : -0.17), 0);
      const s = i ? -1 : 1, tw = Math.exp(-(((t * 0.6 + i * 1.7) % 4.1) * 6)) * 0.35, want = -this.run * 0.75 - tired * 0.35 - mv * 0.12 + tw - acc * 0.02; this.earV[i] += ((want - this.earA[i]) * 90 - this.earV[i] * 9) * dt; this.earA[i] += this.earV[i] * dt; const q0 = at.ears[i].userData.q as THREE.Quaternion | undefined; if (q0) at.ears[i].quaternion.copy(rot(X, clamp(this.earA[i], -1.1, 0.5))).multiply(rot(Z, -s * tired * 0.35)).multiply(q0).multiply(rot(Z, nod * 1.5));
    }
  }
  feet() { return this.legs; }
}
const REFJ = anatomy({ body: 0.45, legs: 0.45, heart: 0.45 }).joints;
