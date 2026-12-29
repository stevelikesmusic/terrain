// Body plans: kind + slider values -> bones, volumes and attachment points.
// The skin is built in a BIND pose (limbs relaxed and held clear of the body and of each other), not in the standing pose.
// Skin that is never near the wrong part cannot fuse with it or pick up its weights. +z forward, +y up, +x the creature's left. Metres.
export type Kind = 'biped' | 'quad' | 'hex' | 'serpent';
export const KINDS: Kind[] = ['biped', 'quad', 'hex', 'serpent'];
export type Params = { kind: Kind; body: number; legs: number; heart: number };
export type V3 = [number, number, number];
/** bones 0-13 are the same in every body; limbs (8 bones each) or extra tail bones follow */
export const B = { pelvis: 0, spine1: 1, spine2: 2, chest: 3, neck1: 4, neck2: 5, head: 6, jaw: 7, tail: 8, leg: 14, per: 8, count: 64 };
export const JAW_OPEN = 0.34; // rest mesh is built with the mouth open; the pose closes it
export const PAW_Y = 0.05;

export type Prim = { t: 0 | 1; bone: number; k: number; a: V3; b: V3; ra: number; rb: number; wx: number };
export type Carve = { t: 0 | 1; k: number; c: V3; r: number };
/** one bend in a chain: skin passes from bone a to bone b across a plane, w is half the width of the blend; h is a helper bone turned half way */
export type Bend = { a: number; b: number; h: number; c: V3; n: V3; w: number };
export type Limb = { root: number; bone: number; side: number; R: number; blend: number; dir: V3; bends: Bend[]; foot: V3; shin: V3; pole: V3; bindPole: V3; hinge: V3; hock: number; lean: number; fold: number; wide: number; hipZ: number; radii: V3 };
export type Anatomy = {
  kind: Kind; joints: V3[]; parent: number[]; limb: number[]; part: number[]; pawBone: number[]; tails: number; spine: Bend[]; limbs: Limb[];
  prims: Prim[]; carves: Carve[]; hs: number; head: V3; hinge: V3;
  eyes: { c: V3; r: number; dir: V3 }[]; ears: { p: V3; size: number; side: number }[]; fan: number;
  claws: { p: V3; dir: V3; size: number; bone: number }[]; nubs: { z: number; x: number; size: number; bone: number }[];
  heart: { p: V3; r: number }; legLen: number; length: number; chestR: number; bellyR: number;
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const dot3 = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a: V3, b: V3) => add(a, b, -1), len3 = (a: V3) => Math.hypot(...a), cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a: V3): V3 => { const l = len3(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Lip line in the closed mouth, head space relative to the hinge. Rises at the corner: a slight smile. */
export const lip = (z: number, x: number) => { const u = 1 - Math.min(1, Math.max(0, z / 0.3)); return -0.052 + 0.075 * u * u + 0.012 * Math.cos(Math.min(1.6, Math.abs(x) * 16)) - 0.006; };

type Seg = [bone: number, a: V3, b: V3, ra: number, rb: number, k: number, wx?: number];
type Foot = { root: number; A: V3; E: V3; W: V3; P: V3; r: number; thigh: number; muscle: number; splay: number; pole: V3; lean: number; fold: number; wide: number; soft: number };
/** everything that differs between bodies: a spine, volumes along it, and where limbs attach */
type Plan = { j: V3[]; tail: V3[]; tailR: (u: number) => number; blunt?: boolean; upright?: boolean; tailK: number; segs: Seg[]; lumps: [bone: number, c: V3, r: V3, k: number][]; feet: Foot[]; neckR: number; hs: number; bendR: number[]; ear: number; fan: number; nub: number; nubs: number; S: number; chestR: number; bellyR: number; hipR: number; heartZ: number };

function quad(b: number, L: number, H: number): Plan {
  const S = 0.42 + 0.30 * Math.pow(L, 0.9) * 2 * 0.72 + 0.32 * L * L + 0.17 * Math.pow(b, 1.3) * (1 - L);   // hip height; heavy bodies keep belly clearance
  const len = mix(1.12, 1.0, b) * (1 + 0.14 * L + 0.18 * L * b), lm = mix(0.86, 1.42, b) * mix(1.06, 0.98, L);
  const chestR = mix(0.165, 0.315, b) + 0.055 * H, bellyR = mix(0.105, 0.35, Math.pow(b, 1.15)), hipR = mix(0.135, 0.285, b), neckR = mix(0.078, 0.165, b);
  const Y = S + mix(0.03, 0.115, b), nk = 0.10 * L, zc = 0.36 * len, zp = -0.40 * len, y1 = Y + 0.035, tr = mix(0.075, 0.145, b), tl = 0.19 * mix(1.15, 0.92, b);
  const p: Plan = { S, chestR, bellyR, hipR, neckR, hs: mix(1.12, 1.24, b), ear: 0.37, fan: mix(0.95, 1.2, b), nub: 1, nubs: 15, heartZ: zc + 0.03, tailK: 0.05,
    j: [[0, Y + 0.02, zp + 0.17 * len], [0, y1, -0.08 * len], [0, y1, 0.08 * len], [0, Y + 0.01, zc - 0.10 * len], [0, Y + 0.11 + 0.02 * b, zc + 0.17], [0, Y + 0.27 + nk, zc + 0.27], [0, Y + 0.41 + nk * 2, zc + 0.36]],
    tail: Array.from({ length: 6 }, (_, i): V3 => { const u = i / 5; return [0, Y + 0.02 - 0.05 * Math.sin(u * 3.0) + 0.16 * u * u * u, zp - 0.13 - i * tl]; }), tailR: u => mix(tr, 0.034, Math.pow(u, 0.72)), bendR: [hipR, bellyR, bellyR, chestR, neckR * 1.3, neckR],
    segs: [
      [B.chest, [0, Y - 0.015 - 0.05 * H, zc - 0.03], [0, Y + 0.05, zc + 0.12], chestR, neckR * 1.35, 0.01, 0.86],
      [B.spine2, [0, y1, 0.14 * len], [0, Y - 0.01 - 0.03 * H, zc - 0.05], mix(bellyR, chestR, 0.5), chestR * 0.98, 0.12, 0.88],
      [B.spine1, [0, y1 - 0.02 * b, -0.12 * len], [0, y1 - 0.03 * b, 0.14 * len], bellyR * 0.98, mix(bellyR, chestR, 0.5), 0.14, 0.94],
      [B.pelvis, [0, Y - 0.005, zp + 0.02], [0, y1 - 0.01, -0.12 * len - 0.06], hipR, bellyR * 0.93, 0.14, 0.92],
      [B.spine1, [0, Y + bellyR * 0.80, -0.22], [0, Y + chestR * 0.86, zc - 0.04], 0.045, 0.055, 0.12],                                 // spine ridge
      [B.pelvis, [0, Y, zp - 0.03], [0, Y + 0.02, zp - 0.13], hipR * 0.72, tr * 1.05, 0.14]],
    lumps: [[B.spine1, [0, Y - 0.055 - 0.04 * b, 0], [bellyR * 0.92, bellyR * 0.86, 0.30 * len], 0.12], [B.chest, [0, Y - chestR * 0.72 - 0.02 * H, zc + 0.03], [0.065 + 0.03 * H, 0.10 + 0.03 * H, 0.17], 0.12]], feet: [] };
  for (let l = 0; l < 4; l++) { // 0 FL, 1 FR, 2 HL, 3 HR
    const s = l % 2 ? -1 : 1, front = l < 2, r = lm, x = s * (front ? chestR * 0.60 + 0.045 : hipR * 0.78 + 0.04), z = front ? zc + 0.015 : zp, fx = x + s * (front ? 0.012 - 0.035 * b : 0.02 + 0.10 * b);
    p.feet.push({ root: front ? B.chest : B.pelvis, r, thigh: front ? 0.088 : 0.105, muscle: front ? 0 : 1, splay: s * mix(0.26, 0.36, b), pole: [s * (front ? 0.10 + 0.25 * b : 0.22 + 0.35 * b), 0, front ? -1 : 1], lean: 1, fold: front ? 0.9 : 0.35, wide: front ? 0.02 : 0.05 + 0.08 * b, soft: front ? 1.9 : 1.5,
      A: [x, S - 0.02, z], E: front ? [x + s * 0.028, 0.57 * S, z - 0.13 * S - 0.015] : [x + s * 0.030, 0.60 * S, z + 0.17 * S], W: front ? [fx, 0.215 * S + 0.012, z - 0.005] : [fx, 0.27 * S + 0.012, z - 0.17 * S], P: [fx, PAW_Y, front ? z + 0.045 : z - 0.02] });
    if (front) p.lumps.push([B.chest, [x * 0.86, S + 0.01, z - 0.03], [0.080 * r, 0.165, 0.120 * r + 0.02], 0.07]);
  }
  return p;
}
/** where the weight of a plan sits, front to back: volume of its cones and lumps, plus neck, head and tail (limbs stand under it, so they are left out) */
function balance(p: Plan): number {
  let m = 0, mz = 0; const put = (w: number, z: number) => { m += w; mz += w * z; }, rod = (a: V3, c: V3, ra: number, rb: number) => put(Math.PI * ((ra * ra + ra * rb + rb * rb) / 3) * len3(sub(c, a)) + 0.6 * (ra ** 3 + rb ** 3), (a[2] * ra + c[2] * rb) / (ra + rb));
  for (const q of p.segs) rod(q[1], q[2], q[3], q[4]); for (const q of p.lumps) put(1.2 * q[2][0] * q[2][1] * q[2][2], q[1][2]); // lumps are mostly sunk in the trunk
  rod(p.j[4], p.j[5], p.neckR * 1.2, p.neckR); rod(p.j[5], p.j[6], p.neckR, p.neckR); put(0.019 * p.hs ** 3, p.j[6][2] + 0.11 * p.hs); p.tail.forEach((q, i) => i && rod(p.tail[i - 1], q, p.tailR((i - 1) / 5), p.tailR(i / 5))); return mz / m;
}
/** standing leg from hip to paw: bones share out the length, the shin leans back by `back`, and the knee falls where the two upper bones meet */
function stance(A: V3, P: V3, pole: V3, slack: number, share: V3, back: number): { E: V3; W: V3 } {
  const len = (A[1] - P[1]) * slack, l1 = len * share[0], l2 = len * share[1], l3 = len * share[2], W: V3 = [P[0], P[1] + l3 * Math.cos(back), P[2] - l3 * Math.sin(back)], D = sub(W, A), d = Math.min(len3(D), (l1 + l2) * 0.985), u = unit(D), q = unit(add(pole, u, -dot3(pole, u))), a = (l1 * l1 + d * d - l2 * l2) / (2 * d);
  return { E: add(add(A, u, a), q, Math.sqrt(Math.max(0, l1 * l1 - a * a))), W };
}
/** upright, like a flightless bird: deep chest, long neck, thick tail. The trunk is tipped up until its weight stands over the feet */
function biped(b: number, L: number, H: number): Plan {
  const S = mix(0.50, 1.0, L) + 0.09 * b * (1 - L), len = mix(0.60, 0.68, b) * (1 + 0.10 * L), chestR = mix(0.135, 0.265, b) + 0.05 * H, bellyR = mix(0.12, 0.285, b), hipR = mix(0.125, 0.235, b), neckR = mix(0.066, 0.125, b), tr = mix(0.105, 0.200, b), tl = mix(0.185, 0.175, b) * (1 + 0.20 * L), Y = S + mix(0.03, 0.07, b), nk = mix(0.17, 0.30, L) * mix(1.05, 0.95, b), toe = 0.12 * S; // a bird stands with its feet a little ahead of its hips
  const make = (tilt: number): Plan => { const c = Math.cos(tilt), n = Math.sin(tilt), at = (d: number, up = 0): V3 => [0, Y + d * len * n + up * c, 0.02 + d * len * c - up * n], nb = at(1.0, 0.02), hd: V3 = [0, nb[1] + nk * 1.9 + 0.10, nb[2] + 0.07];
    return { S, chestR, bellyR, hipR, neckR, hs: mix(0.98, 1.12, b), ear: 0.33, fan: mix(0.8, 1.05, b), nub: 0.85, nubs: 15, heartZ: at(0.74)[2] + 0.04, tailK: 0.07, upright: true,
      j: [at(0.02), at(0.24), at(0.46), at(0.68), nb, [0, nb[1] + nk, nb[2] + 0.01], hd],
      tail: Array.from({ length: 6 }, (_, i): V3 => { const u = i / 5; return [0, Y - 0.01 - 0.10 * Math.sin(u * 2.6) * S + 0.10 * u * u * u, -0.15 - 0.10 * b - i * tl]; }), tailR: u => mix(tr, 0.034, Math.pow(u, 0.95)), bendR: [hipR, bellyR, bellyR, chestR, neckR * 1.4, neckR],
      segs: [[B.pelvis, [0, Y, -0.05], at(0.24), hipR, bellyR * 0.95, 0.10, 0.95], [B.spine1, at(0.24), at(0.46), bellyR * 0.95, bellyR, 0.10, 0.95], [B.spine2, at(0.46), at(0.70), bellyR, chestR * 0.98, 0.10, 0.92], [B.chest, at(0.70, -0.02), at(0.98, 0.01), chestR, neckR * 1.55, 0.06, 0.88], [B.pelvis, [0, Y, -0.05], [0, Y - 0.01, -0.17 - 0.10 * b], hipR * 0.80, tr * 1.06, 0.12]],
      lumps: [[B.chest, at(0.74, -chestR * 0.62), [0.075 + 0.04 * b, 0.13 + 0.03 * H, 0.10 + 0.03 * H], 0.12]], feet: [] }; };
  let lo = 0.30, hi = 1.12; for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (balance(make(m)) > toe) lo = m; else hi = m; } // tip the trunk up until it balances
  const p = make((lo + hi) / 2), z = Math.min(0.17 * S, Math.max(-0.02, balance(p))), r = mix(0.98, 1.50, b); // whatever tipping cannot balance, the feet make up by standing further forward
  for (const s of [1, -1]) { const x = s * (hipR * 0.72 + 0.045), A: V3 = [x, S - 0.02, 0], P: V3 = [x * mix(0.98, 1.05, b), PAW_Y, z], pole: V3 = [s * (0.20 + 0.30 * b), 0, 1];
    p.feet.push({ root: B.pelvis, r, thigh: 0.112, muscle: 1, splay: s * mix(0.20, 0.28, b), pole, lean: 1, fold: 0.45, wide: 0.02 + 0.04 * b, soft: 1.5, A, ...stance(A, P, pole, 1.20, [0.31, 0.40, 0.29], 0.50), P }); }
  return p;
}
/** low and wide: arched legs on a short thorax, a narrow waist and a heavy abdomen */
function hex(b: number, L: number, H: number): Plan {
  const S = 0.30 + 0.24 * L + 0.07 * b, len = 1, chestR = mix(0.125, 0.215, b) + 0.045 * H, bellyR = mix(0.10, 0.20, b), hipR = mix(0.105, 0.19, b), neckR = mix(0.085, 0.14, b), Y = S + 0.05, R = mix(0.15, 0.33, b), zc = 0.34, zp = -0.36, tl = mix(0.17, 0.20, b);
  const p: Plan = { S, chestR, bellyR, hipR, neckR, hs: mix(0.98, 1.10, b), ear: 0.22, fan: 0, nub: 1.2, nubs: 13, heartZ: zc, tailK: 0.10, blunt: true,
    j: [[0, Y, -0.22], [0, Y, -0.08], [0, Y, 0.06], [0, Y, 0.18], [0, Y + 0.03, zc + 0.14], [0, Y + 0.09, zc + 0.25], [0, Y + 0.17, zc + 0.37]],
    tail: Array.from({ length: 6 }, (_, i): V3 => [0, Y + 0.02 + 0.05 * i * (1 - i / 14) + 0.10 * b, zp - 0.23 - i * tl]), tailR: u => mix(0.075, 0.09, b) * (1 - u) + R * Math.pow(Math.sin(Math.PI * Math.min(1, 0.06 + u * 0.80)), 0.8) + 0.02, bendR: [hipR, bellyR, bellyR, chestR, neckR * 1.3, neckR],
    segs: [[B.chest, [0, Y - 0.02 * H, zc - 0.10], [0, Y + 0.02, zc + 0.10], chestR, neckR * 1.35, 0.08, 1.12], [B.spine2, [0, Y, 0.04], [0, Y - 0.01, zc - 0.10], bellyR, chestR, 0.10, 1.15], [B.spine1, [0, Y, -0.14], [0, Y, 0.06], bellyR * 0.96, bellyR, 0.10, 1.15], [B.pelvis, [0, Y, zp + 0.02], [0, Y, -0.14], hipR, bellyR * 0.96, 0.10, 1.12], [B.pelvis, [0, Y, zp], [0, Y + 0.02 + 0.07 * b, zp - 0.23], hipR * 0.8, mix(0.075, 0.09, b), 0.08]], lumps: [], feet: [] };
  const rl = mix(0.72, 1.12, b), out = 0.17 + 0.20 * L, up = 0.10 + 0.22 * L;
  for (let l = 0; l < 6; l++) { const s = l % 2 ? -1 : 1, row = l >> 1, a = [0.72, 0.04, -0.58][row], c = Math.cos(a), n = Math.sin(a), R0 = [chestR, bellyR, hipR][row]; const at = (d: number, y: number): V3 => [s * (R0 * 0.75 + d * c), y, [0.27, -0.02, -0.31][row] + d * n];
    p.feet.push({ root: [B.chest, B.spine1, B.pelvis][row], r: rl, thigh: 0.078, muscle: 0.35, splay: 0, pole: [s * 0.55 * c, 1, 0.55 * n], lean: 0.25, fold: 0.15, wide: 0, soft: 2.4, A: at(0, S + 0.02), E: at(out, S + up), W: at(out * 1.75, 0.17 + 0.05 * L), P: at(out * 1.95 + 0.02, PAW_Y) }); }
  return p;
}
/** no limbs: a long chain that follows its own track; the leg slider is body length */
function serpent(b: number, L: number, H: number): Plan {
  const R = mix(0.095, 0.185, b), chestR = R * 1.12 + 0.035 * H, Y = R * 1.0, neckR = R * 0.82, N = 22, tl = mix(0.075, 0.175, L), z0 = 0.10, st = mix(0.10, 0.15, L), y = (i: number) => Y + 0.02 * i;
  return { S: 0.55, chestR, bellyR: R, hipR: R, neckR, hs: mix(0.98, 1.08, b), ear: 0.30, fan: mix(0.7, 1, b), nub: 0.8, nubs: 24, heartZ: z0 + st * 2.6, tailK: 0.04,
    j: [[0, Y, z0 - st], [0, Y, z0], [0, y(1), z0 + st], [0, y(2), z0 + st * 2], [0, y(3) + 0.02, z0 + st * 3.1], [0, y(4) + 0.06, z0 + st * 4.1], [0, y(5) + 0.12, z0 + st * 5]],
    tail: Array.from({ length: N }, (_, i): V3 => [0, Y, z0 - st - (i + 1) * tl]), tailR: u => R * mix(1, 0.17, Math.pow(u, 1.9)), bendR: [R, R, R, chestR, neckR, neckR],
    segs: [[B.pelvis, [0, Y, z0 - st - tl], [0, Y, z0], R, R * 1.02, 0.04], [B.spine1, [0, Y, z0], [0, y(1), z0 + st], R * 1.02, R * 1.06, 0.04], [B.spine2, [0, y(1), z0 + st], [0, y(2), z0 + st * 2], R * 1.06, chestR, 0.04], [B.chest, [0, y(2), z0 + st * 2], [0, y(3) + 0.02, z0 + st * 3.1], chestR, neckR * 1.15, 0.04]], lumps: [], feet: [] };
}

export function anatomy(p: Params): Anatomy {
  const b = p.body, L = p.legs, H = p.heart, g = { biped, quad, hex, serpent }[p.kind](b, L, H), { hs, neckR, S } = g, T = g.tail.length;
  const j: V3[] = Array.from({ length: B.count }, (): V3 => [0, 0, 0]), parent = Array(B.count).fill(-1), limb = Array(B.count).fill(-1), part = Array(B.count).fill(-1);
  g.j.forEach((q, i) => (j[i] = q)); g.tail.forEach((q, i) => (j[B.tail + i] = q)); const head = j[6], hinge: V3 = [0, head[1] - 0.03 * hs, head[2] + 0.03 * hs]; j[7] = hinge;
  parent[0] = 1; for (let i = 2; i < 8; i++) parent[i] = i - 1; for (let i = 0; i < T; i++) parent[B.tail + i] = i ? B.tail + i - 1 : 0;
  const prims: Prim[] = [], carves: Carve[] = [];
  const cone = (bone: number, a: V3, c: V3, ra: number, rb: number, k: number, wx = 1) => prims.push({ t: 0, bone, k, a, b: c, ra, rb, wx });
  const ell = (bone: number, c: V3, r: V3, k: number) => prims.push({ t: 1, bone, k, a: c, b: r, ra: Math.max(...r), rb: Math.min(...r), wx: 1 });
  for (const s of g.segs) cone(s[0], s[1], s[2], s[3], s[4], s[5], s[6] ?? 1); for (const l of g.lumps) ell(...l);
  cone(B.neck1, j[4], j[5], neckR * 1.32, neckR * 1.05, 0.16 * Math.min(1, neckR / 0.09)); cone(B.neck2, j[5], [0, head[1] - 0.03, head[2] - 0.03], neckR * 1.05, neckR * 1.12, 0.09);
  for (let i = 0; i < T - 1; i++) cone(B.tail + i, j[8 + i], j[9 + i], g.tailR(i / (T - 1)), g.tailR((i + 1) / (T - 1)), g.tailK);
  const tip = j[7 + T], tr = g.tailR(1); if (g.blunt) ell(B.tail + T - 1, [0, tip[1], tip[2] - tr * 0.35], [tr * 0.92, tr * 0.92, tr * 1.25], 0.08); else ell(B.tail + T - 1, [0, tip[1] + 0.02 * tr / 0.034, tip[2] - tr * 1.9], [tr, tr * 1.25, tr * 2.4], 0.05);
  // where the trunk bends, from tail tip to throat
  const chain = [...Array.from({ length: T }, (_, i) => B.tail + T - 1 - i), 0, 1, 2, 3, 4, 5], spine: Bend[] = [];
  for (let i = 1; i < chain.length; i++) { const a = chain[i - 1], c = chain[i], at = a >= B.tail ? a : a === 0 ? 0 : c, bk = i > 1 ? chain[i - 2] : a, P0 = a >= B.tail ? (a === B.tail + T - 1 ? add(j[a], [0, 0, -0.1]) : j[bk]) : at === 0 ? j[8] : j[at - 1], P1 = a >= B.tail ? (a === B.tail ? j[0] : j[a - 1]) : at === 0 ? j[1] : j[at + 1];
    const R = a >= B.tail ? g.tailR((a - B.tail) / (T - 1)) : g.bendR[at === 0 ? 0 : at], gap = Math.min(len3(sub(P1, j[at])), len3(sub(P0, j[at]))); spine.push({ a, b: c, h: -1, c: j[at], n: (at < 4 && !g.upright) || a >= B.tail ? unit([0, 0, 1]) : unit(sub(P1, P0)), w: Math.max(0.02, gap * 0.5, Math.min(R * 1.1, gap * 0.95)) }); }

  // head (h() maps head space to body space)
  const h = (x: number, y: number, z: number): V3 => [x * hs, head[1] + y * hs, head[2] + z * hs];
  const e = (c: V3, r: V3, k: number) => ell(B.head, c, [r[0] * hs, r[1] * hs, r[2] * hs], k * hs);
  const c2 = (a: V3, d: V3, ra: number, rb: number, k: number, wx = 1) => cone(B.head, a, d, ra * hs, rb * hs, k * hs, wx);
  e(h(0, 0.050, 0.060), [0.158, 0.138, 0.178], 0.09);
  c2(h(0, 0.004, 0.14), h(0, -0.020, 0.300), 0.112, 0.080, 0.08, 1.12);
  e(h(0, 0.012, 0.338), [0.074, 0.050, 0.052], 0.05);                                                                     // nose pad
  c2(h(0, 0.085, 0.10), h(0, 0.038, 0.31), 0.040, 0.026, 0.06);                                                           // bridge
  // lower jaw, authored closed then rotated open
  const op = (x: number, y: number, z: number): V3 => { const c = Math.cos(JAW_OPEN), s = Math.sin(JAW_OPEN); return [x * hs, hinge[1] + (y * c - z * s) * hs, hinge[2] + (z * c + y * s) * hs]; };
  for (const s of [1, -1]) c2(op(s * 0.085, -0.045, 0.03), op(s * 0.030, -0.082, 0.245), 0.056, 0.044, 0.05);
  e(op(0, -0.086, 0.262), [0.066, 0.040, 0.050], 0.05);
  for (const s of [1, -1]) e(h(s * 0.112, -0.030, 0.085), [0.055, 0.062, 0.080], 0.06);                                    // cheeks
  const er = 0.060 * hs, eyes: Anatomy['eyes'] = [], ears: Anatomy['ears'] = [];
  for (const s of [1, -1]) {
    const c = h(s * 0.112, 0.082, 0.168), dir: V3 = [s * 0.66, 0.13, 0.74]; const dl = Math.hypot(...dir); dir.forEach((v, i) => (dir[i] = v / dl));
    eyes.push({ c, r: er, dir });
    prims.push({ t: 1, bone: B.head, k: 0.055 * hs, a: c, b: [er * 1.36, er * 1.36, er * 1.36], ra: er * 1.36, rb: er * 1.36, wx: 1 });
    cone(B.head, h(s * 0.082, 0.138, 0.200), h(s * 0.142, 0.138, 0.080), 0.021 * hs, 0.030 * hs, 0.075 * hs);                 // brow
    ears.push({ p: h(s * 0.118, 0.118, -0.020), size: g.ear * hs, side: s });
    cone(B.head, h(s * 0.090, 0.090, -0.01), h(s * 0.135, 0.142, -0.035), 0.050 * hs, 0.030 * hs, 0.05 * hs);                // ear root
  }
  carves.push({ t: 1, k: 0.012 * hs, c: hinge, r: hs });
  for (const q of eyes) { carves.push({ t: 0, k: 0.004 * hs, c: q.c, r: er * 1.12 }); carves.push({ t: 0, k: 0.013 * hs, c: [q.c[0] + q.dir[0] * er * 0.62, q.c[1] + q.dir[1] * er * 0.62, q.c[2] + q.dir[2] * er * 0.62], r: er * 1.17 }); } // hollow for ball and lids, then the opening
  for (const s of [1, -1]) carves.push({ t: 0, k: 0.012 * hs, c: h(s * 0.034, 0.030, 0.388), r: 0.0135 * hs });

  // limbs: standing joints come from the plan; volumes are built around the relaxed, splayed bind joints
  const claws: Anatomy['claws'] = [], limbs: Limb[] = [], pawBone: number[] = [];
  g.feet.forEach((f, l) => {
    const o = B.leg + l * B.per, s = l % 2 ? -1 : 1, r = f.r, st = [f.A, f.E, f.W, f.P], mean = unit(sub(f.W, f.A)), J: V3[] = [f.A], cs = Math.cos(f.splay), sn = Math.sin(f.splay);
    for (let i = 0; i < 3; i++) { const v = sub(st[i + 1], st[i]), d = unit(add(unit(v), mean, i === 2 ? 0.2 : 0.55)), q: V3 = [d[0] * cs - d[1] * sn, d[1] * cs + d[0] * sn, d[2]]; J.push(add(J[i], q, len3(v))); }
    const [A, E, W, P] = J; J.forEach((q, i) => { j[o + i] = q; limb[o + i] = l; part[o + i] = i; parent[o + i] = i ? o + i - 1 : f.root; });
    [A, E, W, P].forEach((q, i) => { j[o + 4 + i] = q; limb[o + 4 + i] = l; part[o + 4 + i] = i; parent[o + 4 + i] = i ? o + i - 1 : f.root; });
    const R = f.thigh * r, d1 = unit(sub(E, A)), d2 = unit(sub(W, E)), d3 = unit(sub(P, W)), ab = (a: V3, c: V3, t: number, z = 0): V3 => [mix(a[0], c[0], t), mix(a[1], c[1], t), mix(a[2], c[2], t) + z], back = f.pole[2] < 0 ? 0.012 : -0.014;
    cone(o, A, E, R, 0.058 * r, 0.075);
    if (f.muscle) cone(o, ab(A, E, 0.10, -0.012), ab(A, E, 0.58, -0.006), R * (1 + 0.30 * f.muscle), 0.074 * r, 0.06, 0.80);
    cone(o + 1, E, W, 0.057 * r, 0.034 * r, 0.03);
    cone(o + 1, ab(E, W, 0.18, back * 0.6), ab(E, W, 0.50, back), 0.050 * r, 0.036 * r, 0.04);                                       // calf / forearm
    cone(o + 2, W, P, 0.037 * r, 0.041 * r, 0.03);
    const fr = 0.88 + 0.12 * r;
    ell(o + 3, [P[0], P[1] + 0.006, P[2] + 0.022], [0.062 * r, 0.042 * fr, 0.066 * r], 0.035);
    for (let t = -1; t <= 1; t++) {
      const a = t * 0.50 + s * 0.06, tl2 = (t ? 0.098 : 0.120) * (0.5 + 0.5 * r), sx = Math.sin(a), cz = Math.cos(a), y0 = P[1] - PAW_Y;
      const q = (d: number, y: number): V3 => [P[0] + t * 0.022 * r + sx * d, y0 + y, P[2] + 0.018 + cz * d];
      cone(o + 3, q(0.02, 0.046), q(tl2 * 0.62, 0.043), 0.028 * r, 0.025 * r, 0.024);
      cone(o + 3, q(tl2 * 0.62, 0.043), q(tl2, 0.027), 0.025 * r, 0.022 * r, 0.016);
      claws.push({ p: q(tl2 + 0.010 * r, 0.031), dir: [sx, 0, cz], size: 0.066 * (0.6 + 0.4 * r), bone: o + 3 });
    }
    const l1 = len3(sub(E, A)), l2 = len3(sub(W, E)), l3 = len3(sub(P, W)), lim = (w: number, ...ls: number[]) => Math.min(w, ...ls.map(q => q * 0.62));
    const bends: Bend[] = [{ a: o, b: o + 1, h: o + 5, c: E, n: unit(add(d1, d2)), w: lim(0.095 * r, l1, l2) }, { a: o + 1, b: o + 2, h: o + 6, c: W, n: unit(add(d2, d3)), w: lim(0.055 * r, l2, l3) }, { a: o + 2, b: o + 3, h: o + 7, c: add(P, d3, -0.050 * fr), n: unit([d3[0] * 0.3, d3[1], d3[2] * 0.3]), w: lim(0.046 * r, l3) }]; // the ankle bends across the foot, not across a slanting shin, or toes would follow the shin;
    limbs.push({ root: f.root, bone: o, side: s, R, blend: R * f.soft, dir: d1, bends, foot: f.P, shin: sub(f.W, f.P), pole: f.pole, bindPole: [f.pole[0] * cs - f.pole[1] * sn, f.pole[1] * cs + f.pole[0] * sn, f.pole[2]], hinge: unit(cross(sub(f.W, f.A), f.pole)), hock: Math.sign(dot3(cross(sub(f.A, f.P), sub(f.W, f.P)), cross(sub(f.W, f.A), f.pole))) || 1, lean: f.lean, fold: f.fold, wide: f.wide, hipZ: f.A[2], radii: [R, 0.058 * r, 0.040 * r] }); pawBone.push(o + 3);
  });
  const nubs: Anatomy['nubs'] = [], back = [4, 3, 2, 1, 0, ...Array.from({ length: T }, (_, i) => 8 + i)], zs = j[4][2] - 0.02, ze = j[T > 6 ? 8 + Math.floor(T * 0.7) : 11][2];
  for (let i = 0; i < g.nubs; i++) {
    const u = i / (g.nubs - 1), z = mix(zs, ze, u); let bone = 4; for (const q of back) if (q === 4 ? z > j[4][2] : q >= 8 ? z < j[q][2] : q < 2 ? z < j[q === 1 ? 2 : 0][2] : z < j[q + 1][2]) bone = q;
    nubs.push({ z, x: 0, size: (0.045 + 0.060 * Math.sin(Math.PI * Math.min(1, u * 0.92 + 0.10))) * g.nub, bone });
  }
  return { kind: p.kind, joints: j, parent, limb, part, pawBone, tails: T, spine, limbs, prims, carves, hs, head, hinge, eyes, ears, fan: g.fan, claws, nubs, legLen: S, length: head[2] - tip[2], chestR: g.chestR, bellyR: g.bellyR,
    heart: { p: [0, j[3][1] - g.chestR * 0.30, g.heartZ], r: mix(0.045, 0.135, H) * (p.kind === 'quad' ? 1 : 0.8) } };
}
/** a middling body of each kind, moved so its head sits where the quadruped's does: skin patterns are painted in this space and never swim */
const refs: Partial<Record<Kind, V3[]>> = {};
export const refJoints = (k: Kind): V3[] => (refs[k] ??= (() => { const at = (q: Kind) => anatomy({ kind: q, body: 0.45, legs: 0.45, heart: 0.45 }).joints, J = at(k), h = at('quad')[6]; const d = h.map((v, c) => v - J[6][c]); return J.map(j => j.map((v, c) => v + d[c]) as V3); })());
