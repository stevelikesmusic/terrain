// Body plan: slider values -> joints, volumes and attachment points, all in rest pose.
// +z forward, +y up, +x is the creature's left. Metres.
export type Params = { body: number; legs: number; heart: number };
export type V3 = [number, number, number];
export const B = { pelvis: 0, spine1: 1, spine2: 2, chest: 3, neck1: 4, neck2: 5, head: 6, jaw: 7, tail: 8, leg: 14, count: 30 };
export const PARENT = [1, -1, 1, 2, 3, 4, 5, 6, 0, 8, 9, 10, 11, 12, 3, 14, 15, 16, 3, 18, 19, 20, 0, 22, 23, 24, 0, 26, 27, 28];
export const JAW_OPEN = 0.34; // rest mesh is built with the mouth open; the pose closes it
export const PAW_Y = 0.05;

export type Prim = { t: 0 | 1; bone: number; k: number; a: V3; b: V3; ra: number; rb: number; wx: number; s: number };
export type Carve = { t: 0 | 1; k: number; c: V3; r: number };
export type Anatomy = {
  joints: V3[]; prims: Prim[]; carves: Carve[]; hs: number; head: V3; hinge: V3;
  eyes: { c: V3; r: number; dir: V3 }[]; ears: { p: V3; size: number; side: number }[];
  claws: { p: V3; dir: V3; size: number; bone: number }[]; nubs: { z: number; x: number; size: number; bone: number }[];
  heart: { p: V3; r: number }; legLen: number; chestR: number; bellyR: number;
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Lip line in the closed mouth, head space relative to the hinge. Rises at the corner: a slight smile. */
export const lip = (z: number, x: number) => { const u = 1 - Math.min(1, Math.max(0, z / 0.3)); return -0.052 + 0.075 * u * u + 0.012 * Math.cos(Math.min(1.6, Math.abs(x) * 16)) - 0.006; };

export function anatomy(p: Params): Anatomy {
  const b = p.body, L = p.legs, H = p.heart;
  const S = 0.42 + 0.30 * Math.pow(L, 0.9) * 2 * 0.72 + 0.32 * L * L + 0.17 * Math.pow(b, 1.3) * (1 - L);   // hip height; heavy bodies keep belly clearance
  const len = mix(1.12, 0.94, b), lm = mix(0.86, 1.42, b) * mix(1.06, 0.98, L);
  const chestR = mix(0.165, 0.315, b) + 0.055 * H, bellyR = mix(0.105, 0.37, Math.pow(b, 1.15)), hipR = mix(0.135, 0.285, b), neckR = mix(0.078, 0.165, b);
  const Y = S + mix(0.03, 0.115, b), hs = mix(1.12, 1.24, b), nk = 0.10 * L;
  const zc = 0.36 * len, zp = -0.40 * len;
  const j: V3[] = [];
  j[0] = [0, Y, zp]; j[1] = [0, Y + 0.035, -0.12 * len]; j[2] = [0, Y + 0.035, 0.14 * len]; j[3] = [0, Y + 0.01, zc];
  j[4] = [0, Y + 0.11 + 0.02 * b, zc + 0.17]; j[5] = [0, Y + 0.27 + nk, zc + 0.27]; j[6] = [0, Y + 0.41 + nk * 2, zc + 0.36];
  const head = j[6], hinge: V3 = [0, head[1] - 0.03 * hs, head[2] + 0.03 * hs]; j[7] = hinge;
  const tl = 0.19 * mix(1.15, 0.92, b);
  for (let i = 0; i < 6; i++) { const u = i / 5; j[8 + i] = [0, Y + 0.02 - 0.05 * Math.sin(u * 3.0) + 0.16 * u * u * u, zp - 0.13 - i * tl]; }
  const prims: Prim[] = [], carves: Carve[] = [];
  const cone = (bone: number, a: V3, c: V3, ra: number, rb: number, k: number, s = 0.03, wx = 1) => prims.push({ t: 0, bone, k, a, b: c, ra, rb, wx, s });
  const ell = (bone: number, c: V3, r: V3, k: number, s = 0.03) => prims.push({ t: 1, bone, k, a: c, b: r, ra: Math.max(...r), rb: Math.min(...r), wx: 1, s });

  // torso
  const T = 0.06;
  cone(B.chest, [0, Y - 0.015 - 0.05 * H, zc - 0.03], [0, Y + 0.05, zc + 0.12], chestR, neckR * 1.35, 0.01, T, 0.86);
  cone(B.spine2, j[2], [0, Y - 0.01 - 0.03 * H, zc - 0.05], mix(bellyR, chestR, 0.5), chestR * 0.98, 0.12, T, 0.88);
  cone(B.spine1, [0, j[1][1] - 0.02 * b, j[1][2]], [0, j[2][1] - 0.03 * b, j[2][2]], bellyR * 0.98, mix(bellyR, chestR, 0.5), 0.14, T, 0.94);
  cone(B.pelvis, [0, Y - 0.005, zp + 0.02], [0, j[1][1] - 0.01, j[1][2] - 0.06], hipR, bellyR * 0.93, 0.14, T, 0.92);
  ell(B.spine1, [0, Y - 0.055 - 0.05 * b, 0.0], [bellyR * 0.92, bellyR * 0.86, 0.30 * len], 0.12, T);
  ell(B.chest, [0, Y - chestR * 0.72 - 0.02 * H, zc + 0.03], [0.065 + 0.03 * H, 0.10 + 0.03 * H, 0.17], 0.12, T);         // keel over the heart
  cone(B.spine1, [0, Y + bellyR * 0.80, -0.22], [0, Y + chestR * 0.86, zc - 0.04], 0.045, 0.055, 0.12, T);                 // spine ridge
  // neck
  cone(B.neck1, j[4], j[5], neckR * 1.32, neckR * 1.05, 0.16, 0.05);
  cone(B.neck2, j[5], [0, head[1] - 0.03, head[2] - 0.03], neckR * 1.05, neckR * 1.12, 0.09, 0.05);
  // tail, ending in a soft paddle
  const tr = mix(0.075, 0.145, b);
  cone(B.pelvis, [0, Y, zp - 0.03], j[8], hipR * 0.72, tr * 1.05, 0.14, 0.05);
  for (let i = 0; i < 5; i++) cone(B.tail + i, j[8 + i], j[9 + i], mix(tr, 0.034, Math.pow(i / 5, 0.72)), mix(tr, 0.034, Math.pow((i + 1) / 5, 0.72)), 0.05, 0.035);
  ell(B.tail + 5, [0, j[13][1] + 0.02, j[13][2] - 0.09], [0.034 + 0.01 * b, 0.044 + 0.01 * b, 0.085], 0.06, 0.04);

  // head (h() maps head space to body space)
  const h = (x: number, y: number, z: number): V3 => [x * hs, head[1] + y * hs, head[2] + z * hs];
  const e = (c: V3, r: V3, k: number) => ell(B.head, c, [r[0] * hs, r[1] * hs, r[2] * hs], k * hs, 0.03);
  const c2 = (a: V3, d: V3, ra: number, rb: number, k: number, wx = 1) => cone(B.head, a, d, ra * hs, rb * hs, k * hs, 0.03, wx);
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
    prims.push({ t: 1, bone: B.head, k: 0.055 * hs, a: c, b: [er * 1.31, er * 1.31, er * 1.31], ra: er * 1.31, rb: er * 1.31, wx: 1, s: 0.03 });
    cone(B.head, h(s * 0.082, 0.138, 0.200), h(s * 0.142, 0.138, 0.080), 0.021 * hs, 0.030 * hs, 0.075 * hs);                 // brow
    ears.push({ p: h(s * 0.118, 0.118, -0.020), size: 0.37 * hs, side: s });
    cone(B.head, h(s * 0.090, 0.090, -0.01), h(s * 0.135, 0.142, -0.035), 0.050 * hs, 0.030 * hs, 0.05 * hs);                // ear root
  }
  carves.push({ t: 1, k: 0.012 * hs, c: hinge, r: hs });
  for (const q of eyes) { carves.push({ t: 0, k: 0.004 * hs, c: q.c, r: er * 1.17 }); carves.push({ t: 0, k: 0.013 * hs, c: [q.c[0] + q.dir[0] * er * 0.62, q.c[1] + q.dir[1] * er * 0.62, q.c[2] + q.dir[2] * er * 0.62], r: er * 1.17 }); } // hollow for ball and lids, then the opening
  for (const s of [1, -1]) carves.push({ t: 0, k: 0.012 * hs, c: h(s * 0.034, 0.030, 0.388), r: 0.0135 * hs });

  // legs: 0 FL, 1 FR, 2 HL, 3 HR
  const claws: Anatomy['claws'] = [];
  for (let l = 0; l < 4; l++) {
    const s = l % 2 ? -1 : 1, front = l < 2, o = B.leg + l * 4, r = lm;
    const x = s * (front ? chestR * 0.60 + 0.040 : hipR * 0.66 + 0.035), z = front ? zc + 0.015 : zp, fx = x + s * 0.012;
    const A: V3 = [x, S - 0.02, z];
    const E: V3 = front ? [x + s * 0.028, 0.57 * S, z - 0.13 * S - 0.015] : [x + s * 0.030, 0.60 * S, z + 0.17 * S];
    const W: V3 = front ? [fx, 0.215 * S + 0.012, z - 0.005] : [fx, 0.27 * S + 0.012, z - 0.17 * S];
    const P: V3 = [fx, PAW_Y, front ? z + 0.045 : z - 0.02];
    j[o] = A; j[o + 1] = E; j[o + 2] = W; j[o + 3] = P;
    if (front) {
      ell(B.chest, [x * 0.86, S + 0.01, z - 0.03], [0.080 * r, 0.165, 0.120 * r + 0.02], 0.07, 0.05);
      cone(o, A, E, 0.088 * r, 0.056 * r, 0.085, 0.035);
      cone(o + 1, E, W, 0.057 * r, 0.036 * r, 0.03, 0.028);
      ell(o + 1, [E[0], mix(E[1], W[1], 0.28), mix(E[2], W[2], 0.28) + 0.012], [0.050 * r, 0.10 * S + 0.02, 0.052 * r], 0.04, 0.028);
    } else {
      ell(o, [mix(A[0], E[0], 0.3), mix(A[1], E[1], 0.34), mix(A[2], E[2], 0.24) - 0.01], [0.094 * r, 0.215 * S + 0.04, 0.145 * Math.pow(r, 0.6)], 0.07, 0.045);
      cone(o, A, E, 0.105 * r, 0.060 * r, 0.085, 0.035);
      cone(o + 1, E, W, 0.060 * r, 0.031 * r, 0.03, 0.028);
      ell(o + 1, [E[0], mix(E[1], W[1], 0.30), mix(E[2], W[2], 0.36) - 0.016], [0.046 * r, 0.105 * S + 0.015, 0.054 * r], 0.04, 0.028);
    }
    cone(o + 2, W, P, 0.037 * r, 0.041 * r, 0.03, 0.022);
    const fr = 0.88 + 0.12 * r;
    ell(o + 3, [P[0], P[1] + 0.006, P[2] + 0.022], [0.062 * r, 0.042 * fr, 0.066 * r], 0.035, 0.02);
    for (let t = -1; t <= 1; t++) {
      const a = t * 0.44 + s * 0.06, tl2 = (t ? 0.098 : 0.120) * (0.5 + 0.5 * r), sx = Math.sin(a), cz = Math.cos(a);
      const q = (d: number, y: number): V3 => [P[0] + t * 0.022 * r + sx * d, y, P[2] + 0.018 + cz * d];
      cone(o + 3, q(0.02, 0.046), q(tl2 * 0.62, 0.043), 0.028 * r, 0.025 * r, 0.018, 0.02);
      cone(o + 3, q(tl2 * 0.62, 0.043), q(tl2, 0.027), 0.025 * r, 0.022 * r, 0.012, 0.02);
      claws.push({ p: q(tl2 + 0.010 * r, 0.031), dir: [sx, 0, cz], size: 0.066 * (0.6 + 0.4 * r), bone: o + 3 });
    }
  }
  const nubs: Anatomy['nubs'] = [];
  const zs = j[4][2] - 0.02, ze = j[11][2];
  for (let i = 0; i < 15; i++) {
    const u = i / 14, z = mix(zs, ze, u); let bone = B.chest, bd = 9;
    for (const c of [0, 1, 2, 3, 4, 8, 9, 10, 11]) { const d = Math.abs(j[c][2] - z); if (d < bd) { bd = d; bone = c; } }
    nubs.push({ z, x: 0, size: 0.045 + 0.060 * Math.sin(Math.PI * Math.min(1, u * 0.92 + 0.10)), bone });
  }
  return { joints: j, prims, carves, hs, head, hinge, eyes, ears, claws, nubs, legLen: S, chestR, bellyR,
    heart: { p: [0, Y - chestR * 0.30, zc + 0.03], r: mix(0.045, 0.135, H) } };
}
