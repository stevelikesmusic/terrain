// Ground shape and ground cover masks, shared by the mesh, the foliage and the feet.
import { Q } from './quality';
export const SIZE = 128, RES = Q.low ? 128 : 256, PLAY = 21;
const fr = (x: number) => x - Math.floor(x);
const hash = (x: number, y: number) => fr(Math.sin(x * 127.1 + y * 311.7) * 43758.5453);
export function noise(x: number, y: number) { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10); const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1); return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1; }
export const fbm = (x: number, y: number, o = 4) => { let s = 0, a = 1; for (let i = 0; i < o; i++) { s += a * noise(x, y); x = x * 2.03 + 11.3; y = y * 2.03 - 7.1; a *= 0.5; } return s; };
export const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const raw = (x: number, z: number) => { const r = Math.hypot(x, z); return fbm(x * 0.055 + 3, z * 0.055, 3) * 0.85 + fbm(x * 0.21, z * 0.21 + 9, 2) * 0.13 + smooth(17, 60, r) * (5 + 5.5 * (noise(x * 0.035 + 8, z * 0.035) * 0.5 + 0.5)); };
/** winding trail, 1 on the path */
export const trail = (x: number, z: number) => { const d = Math.abs(x - 3.2 * Math.sin(z * 0.17) - 1.2 * Math.sin(z * 0.41 + 1) + 0.6); return 1 - smooth(0.35, 1.15, d + 0.35 * noise(x * 1.3, z * 1.3)); };
const H = new Float32Array((RES + 1) ** 2);
for (let j = 0; j <= RES; j++) for (let i = 0; i <= RES; i++) { const x = (i / RES - 0.5) * SIZE, z = (j / RES - 0.5) * SIZE; H[i + j * (RES + 1)] = raw(x, z) - trail(x, z) * 0.05; }
export const grid = H;
/** Same triangles the ground mesh draws, so feet and stones touch what you see. */
export function height(x: number, z: number) {
  const u = Math.min(RES - 1e-4, Math.max(0, (x / SIZE + 0.5) * RES)), v = Math.min(RES - 1e-4, Math.max(0, (z / SIZE + 0.5) * RES)), i = u | 0, j = v | 0, a = u - i, b = v - j, o = i + j * (RES + 1);
  const h00 = H[o], h10 = H[o + 1], h01 = H[o + RES + 1], h11 = H[o + RES + 2];
  return a + b < 1 ? h00 + (h10 - h00) * a + (h01 - h00) * b : h11 + (h01 - h11) * (1 - a) + (h10 - h11) * (1 - b);
}
export const lush = (x: number, z: number) => smooth(-0.55, 0.65, fbm(x * 0.16 + 5, z * 0.16, 3));
