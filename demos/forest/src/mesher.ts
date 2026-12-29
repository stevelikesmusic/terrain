// Worker: turns the anatomy into one continuous skinned mesh. Sparse blocks -> surface nets -> project
// vertices onto the true surface -> per-vertex weights, occlusion, thickness and masks.
import { anatomy, lip, B, JAW_OPEN, type Anatomy, type Params } from './anatomy';

const AH = [0.02, 0.06, 0.13], AW = [0.35, 0.4, 0.42];
const REF = anatomy({ body: 0.45, legs: 0.45, heart: 0.45 });
const ST = 20; let P = new Float64Array(0), N = 0, A: Anatomy;
const cj = Math.cos(JAW_OPEN), sj = Math.sin(JAW_OPEN), dist = new Float64Array(128);
const hyp = (a: number, b: number, c: number) => Math.sqrt(a * a + b * b + c * c);
const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const ss = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

function pack(an: Anatomy) {
  A = an; N = an.prims.length; P = new Float64Array(N * ST);
  an.prims.forEach((p, i) => {
    const o = i * ST, w = p.wx; P[o] = p.t; P[o + 1] = p.k; P[o + 2] = p.a[0] / w; P[o + 3] = p.a[1]; P[o + 4] = p.a[2]; P[o + 5] = p.t ? p.b[0] : p.b[0] / w - P[o + 2];
    P[o + 6] = p.t ? p.b[1] : p.b[1] - p.a[1]; P[o + 7] = p.t ? p.b[2] : p.b[2] - p.a[2]; P[o + 8] = p.ra; P[o + 9] = p.rb; P[o + 10] = 1 / w;
    const l2 = P[o + 5] ** 2 + P[o + 6] ** 2 + P[o + 7] ** 2, rr = p.ra - p.rb; P[o + 11] = l2; P[o + 12] = rr; P[o + 13] = l2 - rr * rr; P[o + 14] = 1 / l2; P[o + 15] = p.bone; P[o + 16] = p.s;
  });
}
function prim(i: number, x: number, y: number, z: number) {
  const o = i * ST;
  if (P[o] === 1) {
    const X = x - P[o + 2], Y = y - P[o + 3], Z = z - P[o + 4], a = X / P[o + 5], b = Y / P[o + 6], c = Z / P[o + 7];
    const k0 = Math.sqrt(a * a + b * b + c * c), d = a / P[o + 5], e = b / P[o + 6], f = c / P[o + 7], k1 = Math.sqrt(d * d + e * e + f * f);
    return k1 < 1e-6 ? -P[o + 9] : (k0 * (k0 - 1)) / k1;
  }
  const px = x * P[o + 10] - P[o + 2], py = y - P[o + 3], pz = z - P[o + 4], bx = P[o + 5], by = P[o + 6], bz = P[o + 7];
  const l2 = P[o + 11], rr = P[o + 12], a2 = P[o + 13], il = P[o + 14], Y = px * bx + py * by + pz * bz, Z = Y - l2;
  const ux = px * l2 - bx * Y, uy = py * l2 - by * Y, uz = pz * l2 - bz * Y, x2 = ux * ux + uy * uy + uz * uz, y2 = Y * Y * l2, z2 = Z * Z * l2, k = Math.sign(rr) * rr * rr * x2;
  if (Math.sign(Z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il - P[o + 9];
  if (Math.sign(Y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il - P[o + 8];
  return (Math.sqrt(x2 * a2 * il) + Y * rr) * il - P[o + 8];
}
let mU = 0, mL = 0, mZ = 0; // mouth wedge: signed height over upper lip, over lower lip, depth past the corner
function mouth(x: number, y: number, z: number) {
  const s = A.hs, X = x / s, qy = (y - A.hinge[1]) / s, qz = (z - A.hinge[2]) / s;
  mU = qy - lip(qz, X); const y2 = qy * cj + qz * sj, z2 = qz * cj - qy * sj; mL = y2 - lip(z2, X); mZ = qz - 0.085;
  const pinch = 0.0135 * (1 - ss(0, 0.05, mZ)), wedge = Math.max(mU + pinch, -mL + pinch, -mZ); // lips meet at the corner, so nothing folds there when the jaw shuts
  const oral = (hyp(X / 0.052, (qy + 0.075) / 0.040, (qz - 0.19) / 0.115) - 1) * 0.040; // hollow for tongue and teeth
  return Math.min(wedge, oral) * s;
}
let raw = 0; // distance before carving, tells how deep inside the mouth we are
function field(L: ArrayLike<number>, n: number, x: number, y: number, z: number, store = false) {
  let d = 10;
  for (let q = 0; q < n; q++) {
    const i = L[q], v = prim(i, x, y, z), k = P[i * ST + 1]; if (store) dist[q] = v;
    const h = k - Math.abs(d - v); d = Math.min(d, v); if (h > 0) d -= (h * h) / (4 * k);
  }
  raw = d;
  if (z < A.hinge[2] || y < A.hinge[1] - 0.35) return d;
  for (let ci = 0; ci < A.carves.length; ci++) {
    const c = A.carves[ci];
    const v = -(c.t ? mouth(x, y, z) : hyp(x - c.c[0], y - c.c[1], z - c.c[2]) - c.r);
    if (v < d - c.k) continue; const h = c.k - Math.abs(d - v); d = Math.max(d, v); if (h > 0) d += (h * h) / (4 * c.k);
  }
  return d;
}

function axis(lo: number, hi: number, cell: (v: number) => number) { const a = [lo]; while (a[a.length - 1] < hi) a.push(a[a.length - 1] + cell(a[a.length - 1])); while ((a.length - 1) % 8) a.push(a[a.length - 1] + cell(hi)); return Float32Array.from(a); }

function build(p: Params, q: number) {
  const an = anatomy(p); pack(an);
  let lo = [9, 9, 9], hi = [-9, -9, -9];
  for (const r of an.prims) for (let c = 0; c < 3; c++) {
    if (r.t) { lo[c] = Math.min(lo[c], r.a[c] - r.b[c]); hi[c] = Math.max(hi[c], r.a[c] + r.b[c]); }
    else { lo[c] = Math.min(lo[c], r.a[c] - r.ra, r.b[c] - r.rb); hi[c] = Math.max(hi[c], r.a[c] + r.ra, r.b[c] + r.rb); }
  }
  const pad = 0.045, hz = an.head[2] - 0.05, hb = an.head[1] - 0.26;
  const eq = Math.min(q, 1.25), ey = an.eyes[0].c; // the face keeps its resolution when the rest is coarsened
  const X = axis(0, hi[0] + pad, x => (x < 0.24 ? 0.0078 * eq : 0.0105 * q));
  const Yg = axis(lo[1] - pad, hi[1] + pad, y => (y > ey[1] - 0.11 && y < ey[1] + 0.11 ? 0.0058 * eq : (y < 0.10 ? 0.0075 : y > hb ? 0.0078 : 0.0125) * q));
  const Z = axis(lo[2] - pad, hi[2] + pad, z => (z > ey[2] - 0.10 && z < ey[2] + 0.12 ? 0.0060 * eq : (z > hz ? 0.0078 : 0.0125) * q));
  const nx = X.length, ny = Yg.length, nz = Z.length, sy = nx, sz = nx * ny, F = new Float32Array(nx * ny * nz).fill(1);
  const bxn = Math.ceil(nx / 8), byn = Math.ceil(ny / 8), bzn = Math.ceil(nz / 8);
  const lists: (Uint8Array | null)[] = new Array(bxn * byn * bzn).fill(null), wide: (Uint8Array | null)[] = new Array(lists.length).fill(null), act: number[] = [], tmp: number[] = [], tw: number[] = [];
  for (let c = 0; c < bzn; c++) for (let b = 0; b < byn; b++) for (let a = 0; a < bxn; a++) {
    const x0 = X[a * 8], x1 = X[Math.min(nx - 1, a * 8 + 8)], y0 = Yg[b * 8], y1 = Yg[Math.min(ny - 1, b * 8 + 8)], z0 = Z[c * 8], z1 = Z[Math.min(nz - 1, c * 8 + 8)];
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2, R = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2;
    tmp.length = tw.length = 0; for (let i = 0; i < N; i++) { const d = prim(i, cx, cy, cz), k = P[i * ST + 1]; if (d < R * 1.25 + k + 0.02) tmp.push(i); if (d < R * 1.25 + k + 0.26) tw.push(i); }
    if (!tmp.length) continue; const id = a + bxn * (b + byn * c), d = field(tmp, tmp.length, cx, cy, cz);
    const i1 = Math.min(nx, a * 8 + 8), j1 = Math.min(ny, b * 8 + 8), k1 = Math.min(nz, c * 8 + 8);
    if (d < -(R * 1.5 + 0.03)) { for (let k = c * 8; k < k1; k++) for (let j = b * 8; j < j1; j++) F.fill(-1, a * 8 + j * sy + k * sz, i1 + j * sy + k * sz); continue; }
    if (d > R * 1.6 + 0.09) continue;
    const l = (lists[id] = Uint8Array.from(tmp)); wide[id] = Uint8Array.from(tw); act.push(id);
    for (let k = c * 8; k < k1; k++) for (let j = b * 8; j < j1; j++) for (let i = a * 8; i < i1; i++) F[i + j * sy + k * sz] = field(l, l.length, X[i], Yg[j], Z[k]);
  }
  // surface nets
  const vid = new Int32Array(F.length), pos: number[] = [], vb: number[] = [], idx: number[] = [];
  const each = (fn: (i: number, j: number, k: number, o: number, id: number) => void) => { for (const id of act) { const a = id % bxn, b = ((id / bxn) | 0) % byn, c = (id / (bxn * byn)) | 0; for (let k = c * 8; k < Math.min(nz - 1, c * 8 + 8); k++) for (let j = b * 8; j < Math.min(ny - 1, b * 8 + 8); j++) for (let i = a * 8; i < Math.min(nx - 1, a * 8 + 8); i++) fn(i, j, k, i + j * sy + k * sz, id); } };
  const CO = [0, 1, sy, sy + 1, sz, sz + 1, sz + sy, sz + sy + 1], ED = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7];
  each((i, j, k, o, id) => {
    let m = 0; for (let c = 0; c < 8; c++) if (F[o + CO[c]] < 0) m |= 1 << c; if (m === 0 || m === 255) return;
    let x = 0, y = 0, z = 0, n = 0;
    for (let e = 0; e < 24; e += 2) { const a = ED[e], b = ED[e + 1]; if (((m >> a) & 1) === ((m >> b) & 1)) continue; const fa = F[o + CO[a]], fb = F[o + CO[b]], t = fa / (fa - fb); x += (a & 1) + ((b & 1) - (a & 1)) * t; y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++; }
    x /= n; y /= n; z /= n; vid[o] = vb.length + 1; vb.push(id); pos.push(X[i] + (X[i + 1] - X[i]) * x, Yg[j] + (Yg[j + 1] - Yg[j]) * y, Z[k] + (Z[k + 1] - Z[k]) * z);
  });
  const n = vb.length, m2 = (a: number) => (a ? a + n : 0); // mirrored twin
  const quad = (a: number, b: number, c: number, d: number, f: boolean) => { if (!a || !b || !c || !d) return; f ? idx.push(a - 1, b - 1, c - 1, a - 1, c - 1, d - 1) : idx.push(a - 1, c - 1, b - 1, a - 1, d - 1, c - 1); };
  each((i, j, k, o) => {
    const s = F[o] < 0;
    if (j && k && s !== F[o + 1] < 0) { const a = vid[o - sy - sz], b = vid[o - sz], c = vid[o], d = vid[o - sy]; quad(a, b, c, d, s); quad(m2(a), m2(b), m2(c), m2(d), !s); }
    if (k && s !== F[o + sy] < 0) { const a = i ? vid[o - 1 - sz] : m2(vid[o - sz]), b = i ? vid[o - 1] : m2(vid[o]), c = vid[o], d = vid[o - sz]; quad(a, b, c, d, s); if (i) quad(m2(a), m2(b), m2(c), m2(d), !s); }
    if (j && s !== F[o + sz] < 0) { const a = i ? vid[o - 1 - sy] : m2(vid[o - sy]), b = vid[o - sy], c = vid[o], d = i ? vid[o - 1] : m2(vid[o]); quad(a, b, c, d, s); if (i) quad(m2(a), m2(b), m2(c), m2(d), !s); }
  });

  const t2 = n * 2, position = new Float32Array(t2 * 3), normal = new Float32Array(t2 * 3), tangent = new Float32Array(t2 * 4), canon = new Float32Array(t2 * 3), skinIndex = new Uint16Array(t2 * 4), skinWeight = new Float32Array(t2 * 4), dataA = new Float32Array(t2 * 4), dataB = new Float32Array(t2 * 4);
  position.set(pos);
  const W = new Float64Array(B.count), J = an.joints, RJ = REF.joints; let gx = 0, gy = 0, gz = 0;
  const grad = (l: Uint8Array, x: number, y: number, z: number, e: number) => {
    const m = l.length, a = field(l, m, x + e, y - e, z - e), b = field(l, m, x - e, y - e, z + e), c = field(l, m, x - e, y + e, z - e), d = field(l, m, x + e, y + e, z + e);
    gx = a - b - c + d; gy = -a - b + c + d; gz = -a + b - c + d; const s = 1 / (hyp(gx, gy, gz) || 1), g = 1 / (s * 4 * e); gx *= s; gy *= s; gz *= s; return g;
  };
  for (let v = 0; v < n; v++) {
    const l = lists[vb[v]]!, wl = wide[vb[v]]!; let x = position[v * 3], y = position[v * 3 + 1], z = position[v * 3 + 2];
    const g0 = Math.max(0.4, grad(l, x, y, z, 0.002)); for (let it = 0; it < 2; it++) { const d = clamp(field(l, l.length, x, y, z) / g0, -0.006 * q, 0.006 * q); x -= gx * d; y -= gy * d; z -= gz * d; }
    position[v * 3] = x; position[v * 3 + 1] = y; position[v * 3 + 2] = z;
    grad(l, x, y, z, 0.0035); const Nx = gx, Ny = gy, Nz = gz; normal[v * 3] = Nx; normal[v * 3 + 1] = Ny; normal[v * 3 + 2] = Nz;
    // tangent: any stable frame, only used to carry rest-space detail through skinning
    let tx = Nz, ty = 0, tz = -Nx; const tl = Math.sqrt(tx * tx + tz * tz); if (tl < 0.05) { tx = 1; tz = 0; ty = -Nx / (Ny || 1); const q2 = Math.sqrt(tx * tx + ty * ty); tx /= q2; ty /= q2; } else { tx /= tl; tz /= tl; }
    tangent.set([tx, ty, tz, 1], v * 4);
    // skin weights: softmin over the volumes that made this bit of surface
    field(l, l.length, x, y, z, true); let inner = clamp(-raw / (0.016 * an.hs)); if (inner > 0) inner *= ss(0.022, 0.004, Math.abs(mouth(x, y, z))); // mouth lining only, not eye sockets or nostrils
    let mn = 9; for (let i = 0; i < l.length; i++) mn = Math.min(mn, dist[i]);
    W.fill(0); let sum = 0; for (let i = 0; i < l.length; i++) { const o = l[i] * ST, w = Math.exp((mn - dist[i]) / P[o + 16]); if (w > 0.004) { W[P[o + 15]] += w; sum += w; } }
    mouth(x, y, z); const f = (-mU) / Math.max(1e-4, -mU + mL), wedge = mU >= 0 ? 0 : mL <= 0 ? 1 : ss(0.3, 0.7, f), qz = mZ + 0.085;
    const soft = ss(0.02, -0.10, mU), jaw = (qz > 0.085 ? wedge : wedge * 0.0 + soft * ss(-0.01, 0.085, qz) + (wedge - soft) * ss(0.06, 0.085, qz)) * ss(-0.02, 0.05, qz);
    const hw = W[B.head]; W[B.jaw] = hw * jaw; W[B.head] = hw * (1 - jaw);
    // keep only the strongest four, so a paw is never dragged by the opposite leg
    let cx = 0, cy = 0, cz = 0, tot = 0; const bi = [0, 0, 0, 0], bw = [0, 0, 0, 0];
    for (let b = 0; b < B.count; b++) { const w = W[b]; if (w <= bw[3]) continue; let s = 3; while (s > 0 && w > bw[s - 1]) { bw[s] = bw[s - 1]; bi[s] = bi[s - 1]; s--; } bw[s] = w; bi[s] = b; }
    tot = bw[0] + bw[1] + bw[2] + bw[3]; let leg = 0, head = 0, trunk = 0, paw = 0;
    for (let s = 0; s < 4; s++) { const w = bw[s] / tot, b = bi[s]; skinIndex[v * 4 + s] = b; skinWeight[v * 4 + s] = w; cx += w * (x + RJ[b][0] - J[b][0]); cy += w * (y + RJ[b][1] - J[b][1]); cz += w * (z + RJ[b][2] - J[b][2]); if (b >= B.leg) { leg += w * [0.25, 0.7, 1, 1][(b - B.leg) % 4]; if ((b - B.leg) % 4 === 3) paw += w; } else if (b === 6 || b === 7) head += w; else if (b < 5) trunk += w; }
    canon[v * 3] = cx; canon[v * 3 + 1] = cy; canon[v * 3 + 2] = cz;
    const t1 = -field(wl, wl.length, x - Nx * 0.05, y - Ny * 0.05, z - Nz * 0.05), thick = clamp(t1 / 0.05);
    let ao = 1; for (let h3 = 0; h3 < 3; h3++) { const hh = AH[h3], w = AW[h3]; ao -= w * clamp((hh - field(wl, wl.length, x + Nx * hh, y + Ny * hh, z + Nz * hh)) / hh, 0, 1); }
    const e0 = an.eyes[0], sock = 1 - ss(1.36, 1.80, hyp(x - e0.c[0], y - e0.c[1], z - e0.c[2]) / e0.r); // the socket is one plain colour, whatever way it faces
    dataA.set([clamp(-Ny * 0.5 + 0.5) * (1 - sock) + 0.36 * sock, inner, thick, clamp(ao, 0.08, 1)], v * 4);
    const hp = an.heart.p, dz = (z - hp[2]) / 0.24, dh = hyp((x - hp[0]) * 0.8, y - hp[1], z - hp[2]), bz = (z - (J[2][2] + 0.03)) / 0.30;
    dataB.set([trunk * Math.exp(-bz * bz) * (0.55 + 0.45 * clamp(0.5 - Ny)), trunk * Math.exp(-((dh / (an.chestR * 1.15)) ** 4)) * Math.exp(-dz * dz), leg + paw * 0.0, head], v * 4);
  }
  // mirror to the creature's right side: x flips, and leg bones swap left for right
  const MB = Array.from({ length: B.count }, (_, b) => (b < B.leg ? b : B.leg + (((b - B.leg) >> 2) ^ 1) * 4 + ((b - B.leg) & 3)));
  position.copyWithin(n * 3, 0, n * 3); normal.copyWithin(n * 3, 0, n * 3); canon.copyWithin(n * 3, 0, n * 3); tangent.copyWithin(n * 4, 0, n * 4); skinWeight.copyWithin(n * 4, 0, n * 4); dataA.copyWithin(n * 4, 0, n * 4); dataB.copyWithin(n * 4, 0, n * 4);
  for (let v = n; v < t2; v++) { position[v * 3] *= -1; normal[v * 3] *= -1; canon[v * 3] *= -1; tangent[v * 4 + 1] *= -1; tangent[v * 4 + 2] *= -1; for (let s = 0; s < 4; s++) skinIndex[v * 4 + s] = MB[skinIndex[(v - n) * 4 + s]]; }
  // attachments that must sit on the living surface
  const all = Uint8Array.from({ length: N }, (_, i) => i);
  const nubs = an.nubs.map(u => { let y = an.head[1] + 0.35; if (u.z > an.joints[4][2] - 0.1) y = an.joints[4][1] + 0.35; for (let i = 0; i < 60; i++) { const d = field(all, N, u.x, y, u.z); y -= d * 0.8; if (d < 0.0005) break; } grad(all, u.x, y, u.z, 0.01); return { p: [u.x, y, u.z], n: [gx, gy, gz], size: u.size, bone: u.bone }; });
  return { an, nubs, n: t2, index: Uint32Array.from(idx), position, normal, tangent, canon, skinIndex, skinWeight, dataA, dataB };
}
export type BodyMesh = ReturnType<typeof build> & { ms: number; id: number };

self.onmessage = (e: MessageEvent<{ p: Params; q: number; id: number }>) => {
  const t = performance.now(), r = build(e.data.p, e.data.q);
  (self as any).postMessage({ ...r, ms: performance.now() - t, id: e.data.id }, [r.index, r.position, r.normal, r.tangent, r.canon, r.skinIndex, r.skinWeight, r.dataA, r.dataB].map(a => a.buffer));
};
